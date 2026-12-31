import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Minus, Plus, TriangleAlert, X } from 'lucide-react';
import { useApp } from '../store/app';
import { floating, signedMoney } from '../store/logic';
import { blockedBy, broker, entryError, expiryText, lots, parseNum, price, sideError } from '../store/station';
import type { Outcome } from '../store/station';
import { wallNow } from '../store/rules';
import { market } from '../data/seed';
import type { Config, Ticket } from '../data/types';
import { Modal } from '../ui/Modal';
import { Expiry } from './Expiry';
import { count, tradeText } from './OpenTrades';

type Act = 'sltp' | 'be' | 'part' | 'close' | 'order' | 'cancel';
const n$ = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** Texts of each action: button, confirmation, window while it sends, what was done to the noun, result of a ticket and what a failure leaves. */
const T: Record<Act, { name: string; yes: string; doing: string; done: string; one: string; left: [string, string] }> = {
  sltp: { name: 'Modify SL/TP', yes: 'Confirm and modify', doing: 'Modifying positions', done: 'modified', one: 'Modified', left: ['That position did not change.', 'positions did not change.'] },
  be: { name: 'Break even', yes: 'Confirm and move', doing: 'Moving to break even', done: 'at break even', one: 'Moved', left: ['That stop loss did not change.', 'stop losses did not change.'] },
  part: { name: 'Partial close', yes: 'Confirm and close', doing: 'Closing part of the positions', done: 'partly closed', one: 'Closed', left: ['That position did not change.', 'positions did not change.'] },
  close: { name: 'Close position', yes: 'Confirm and close', doing: 'Closing positions', done: 'closed', one: 'Closed', left: ['That position is still open.', 'positions are still open.'] },
  order: { name: 'Modify order', yes: 'Confirm and modify', doing: 'Modifying orders', done: 'modified', one: 'Modified', left: ['That order did not change.', 'orders did not change.'] },
  cancel: { name: 'Cancel order', yes: 'Confirm and cancel', doing: 'Cancelling orders', done: 'cancelled', one: 'Cancelled', left: ['That order is still pending.', 'orders are still pending.'] },
};
interface Plan { t: Ticket; skip?: string; patch?: Partial<Ticket>; close?: number; pnl?: number }
type Fields = { entry: string; limit: string; sl: string; tp: string };

/** Manage positions or orders: the action, its review when the station asks for it, and the result of every ticket, all in one window (R115, R119 to R121). */
export function Manage({ tickets: chosen, confirm, cfg, onClose }: { tickets: Ticket[]; confirm: boolean; cfg: Config; onClose: (clear: boolean) => void }) {
  const s = useApp();
  const [tickets] = useState(chosen);
  const orders = !!tickets[0].pending; const noun = orders ? 'order' : 'position';
  const insts = [...new Set(tickets.map((t) => t.instrument))]; const inst = insts[0]; const mixed = insts.length > 1;
  const stopLimit = tickets.every((t) => t.pending?.type === 'Stop Limit');
  const common = (f: (t: Ticket) => number | undefined) => { const v = [...new Set(tickets.map(f))]; return v.length > 1 ? { v: '', varies: true } : { v: v[0] === undefined ? '' : price(v[0], inst), varies: false }; };
  const was = { entry: common((t) => t.entry), limit: common((t) => t.pending?.limit), sl: common((t) => t.sl), tp: common((t) => t.tp) };
  const exps = [...new Set(tickets.map((t) => t.pending?.expiry ?? ''))]; const exp0 = exps.length > 1 ? '' : exps[0];

  const [act, setAct] = useState<Act>(orders ? 'order' : 'sltp');
  const [f, setF] = useState<Fields>({ entry: was.entry.v, limit: was.limit.v, sl: was.sl.v, tp: was.tp.v });
  const [exp, setExp] = useState(exp0);
  const [by, setBy] = useState<'Percentage' | 'Lots'>('Percentage');
  const [amount, setAmount] = useState('50');
  const [step, setStep] = useState<'form' | 'review' | 'result'>('form');
  const [err, setErr] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan[]>([]);
  const [out, setOut] = useState<Record<string, Outcome>>({});
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const x = T[act]; const red = act === 'close' || act === 'cancel';
  const nameOf = (t: Ticket) => cfg.accounts.find((a) => a.id === t.accountId)?.name ?? t.accountId;
  const sym = (t: Ticket) => t.symbol.split('.')[0];

  /** New price of a field for one ticket: untouched or empty over different values keeps its own; empty over a shared one removes it. */
  const next = (k: keyof Fields, own?: number) => (f[k] === was[k].v ? own : parseNum(f[k]));
  const make = (): Plan[] => tickets.map((t): Plan => {
    const live = s.tickets.find((y) => y.id === t.id);
    if (!live) return { t, skip: orders ? 'No longer pending' : 'Already closed' };
    if (useApp.getState().runtime.accounts[t.accountId] !== 'connected') return { t, skip: 'Account disconnected' };
    const m = market[t.instrument]; const ref = t.side === 'Buy' ? m.bid : m.ask;
    if (act === 'close' || act === 'part') {
      const cal = blockedBy(cfg, s.runtime, t.accountId, t.instrument, wallNow(s.settings.tz), true);
      if (cal) return { t, skip: `Blocked by ${cal}` };
      if (act === 'close') return { t, close: t.volume, pnl: floating(t) };
      const v = Math.round((by === 'Lots' ? parseNum(amount)! : (t.volume * parseNum(amount)!) / 100) * 100) / 100;
      if (v < 0.01) return { t, skip: 'Below 0.01 lots' };
      if (v >= t.volume) return { t, skip: `Only ${lots(t.volume)} open` };
      return { t, close: v, pnl: Math.round(floating({ ...t, volume: v }) * 100) / 100 };
    }
    if (act === 'cancel') return { t, close: t.volume };
    if (act === 'be') {
      const up = t.side === 'Buy';
      if (t.sl !== undefined && (up ? t.sl >= t.entry : t.sl <= t.entry)) return { t, skip: 'The stop is already better' };
      if (up ? ref <= t.entry : ref >= t.entry) return { t, skip: 'Not in profit yet' };
      return { t, patch: { sl: t.entry } };
    }
    if (act === 'sltp') {
      const sl = next('sl', t.sl), tp = next('tp', t.tp);
      if (sl === t.sl && tp === t.tp) return { t, skip: 'No changes' };
      const e = sideError(t.side, ref, sl === t.sl ? undefined : sl, tp === t.tp ? undefined : tp);
      return e ? { t, skip: e } : { t, patch: { sl, tp } };
    }
    const p = t.pending!; const expiry = exp || p.expiry;
    if (mixed) return expiry === p.expiry ? { t, skip: 'No changes' } : { t, patch: { pending: { ...p, expiry } } };
    const entry = next('entry', t.entry) ?? t.entry, limit = stopLimit ? next('limit', p.limit) ?? p.limit : p.limit, sl = next('sl', t.sl), tp = next('tp', t.tp);
    if (entry === t.entry && limit === p.limit && sl === t.sl && tp === t.tp && expiry === p.expiry) return { t, skip: 'No changes' };
    const e = (entry !== t.entry && entryError(t.side, p.type, entry, t.instrument)) || sideError(t.side, entry, sl, tp);
    return e ? { t, skip: e } : { t, patch: { entry, sl, tp, pending: { ...p, limit, expiry } } };
  });
  const check = (): string | null => {
    if (act === 'part') {
      const v = parseNum(amount);
      if (by === 'Percentage' ? !(v && v >= 1 && v <= 99) : !(v && v >= 0.01)) return by === 'Percentage' ? 'Enter a percentage from 1 to 99.' : 'Enter 0.01 lots or more.';
    }
    if (act === 'sltp' || (act === 'order' && !mixed)) {
      for (const [k, l] of [['entry', 'Entry price'], ['limit', 'Limit price'], ['sl', 'Stop loss'], ['tp', 'Take profit']] as const) if (f[k].trim() && !((parseNum(f[k]) ?? 0) > 0)) return `${l} must be a number.`;
      if (act === 'order' && ((!f.entry.trim() && was.entry.v) || (stopLimit && !f.limit.trim() && was.limit.v))) return 'An order needs its price.';
    }
    if (act === 'order' && exp && exp !== 'GTC' && exp !== 'Today' && !(+new Date(exp) > +wallNow(s.settings.tz))) return 'Choose an expiration in the future.';
    return null;
  };
  const go = () => {
    const e = check(); if (e) { setErr(e); return; }
    const p = make();
    if (p.every((y) => y.skip)) { setErr(`${p[0].skip}.`); return; }
    setErr(null); setPlan(p);
    if (confirm) setStep('review'); else run(p, p.filter((y) => !y.skip));
  };
  const run = async (all: Plan[], batch: Plan[]) => {
    setPlan(all); setStep('result');
    const res: Record<string, Outcome> = { ...out, ...Object.fromEntries(batch.map((p) => [p.t.id, 'sending' as const])) }; setOut({ ...res });
    const mode = useApp.getState().broker; useApp.getState().setBroker('ok');
    await broker(batch.map((p) => p.t.id), mode, (id, o) => {
      const p = batch.find((y) => y.t.id === id)!; const st = useApp.getState();
      if (o === 'done') { if (p.close) st.closeTickets([id], p.close / p.t.volume); else st.editTicket(id, p.patch!); }
      res[id] = o; if (alive.current) setOut({ ...res });
    });
    const ok = all.filter((p) => res[p.t.id] === 'done'); const bad = all.length - ok.length;
    if (alive.current && bad) return; // the window stays open with what failed
    const money = ok.some((p) => p.pnl !== undefined) ? ` · ${signedMoney(Math.round(ok.reduce((n, p) => n + (p.pnl ?? 0), 0) * 100) / 100)} USD` : '';
    s.toast({
      tone: bad ? 'warning' : 'success', title: bad ? `${ok.length} of ${n$(all.length, noun)} ${x.done}` : `${n$(ok.length, noun)} ${x.done}`,
      detail: ok.length ? `${mixed ? '' : `${sym(ok[0].t)} · `}${n$(new Set(ok.map((p) => p.t.accountId)).size, 'account')}${money}` : undefined,
      lines: all.filter((p) => res[p.t.id] !== 'done').map((p) => ({ text: `${nameOf(p.t)} · ${p.skip ? `skipped · ${p.skip}` : 'rejected by the broker'}`, tone: p.skip ? undefined : 'error' as const })),
    });
    if (alive.current) onClose(true);
  };

  const field = (k: keyof Fields, label: string, lock = false) => <div className="field"><label htmlFor={`m-${k}`}>{label}</label><input id={`m-${k}`} className="input filled" inputMode="decimal" autoComplete="off" disabled={lock} placeholder={lock || was[k].varies ? 'Varies' : 'None'} value={lock ? '' : f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setErr(null); }} onBlur={() => { const n = parseNum(f[k]); if (n !== undefined) setF({ ...f, [k]: price(n, inst) }); }} /></div>;
  const bump = (d: number) => { const v = (parseNum(amount) ?? 0) + d; setErr(null); setAmount(by === 'Lots' ? Math.max(0.01, v).toFixed(2) : String(Math.min(99, Math.max(1, Math.round(v))))); };
  const go2 = plan.filter((p) => !p.skip); const skipped = plan.length - go2.length;

  if (step === 'result') {
    const st = (p: Plan) => (p.skip ? 'skipped' : out[p.t.id]); const n = (k: string) => plan.filter((p) => st(p) === k).length;
    const ok = n('done'), failed = n('failed'), checking = n('checking'), sending = n('sending'); const left = failed + skipped;
    const rank = ['failed', 'checking', 'sending', 'skipped', 'done']; const sorted = [...plan].sort((a, b) => rank.indexOf(st(a)) - rank.indexOf(st(b)));
    const lock = act === 'close' || act === 'cancel' || act === 'part';
    return (
      <Win title={sending ? x.doing : `${ok} of ${n$(plan.length, noun)} ${x.done}`} onClose={() => onClose(false)}>
        {sending ? <p className="mg-n">{ok + failed} of {go2.length} done</p> : checking ? <p className="mg-n">Checking {n$(checking, 'ticket')}</p>
          : <div className="box amber ts-res" role="status"><TriangleAlert size={18} strokeWidth={1.25} /><div><b>{[failed && `${failed} failed`, skipped && `${skipped} skipped`].filter(Boolean).join(' · ')}</b><p>{left === 1 ? x.left[0] : `Those ${left} ${x.left[1]}`}</p></div></div>}
        <Table heads={['Result']}>{sorted.map((p) => { const o = st(p); return <Line key={p.t.id} t={p.t} name={nameOf(p.t)} vol cells={[
          o === 'skipped' ? <><b className="amb">Skipped</b><small>{p.skip}</small></> : o === 'failed' ? <><b className="neg">Failed</b><small>Rejected by the broker</small></>
            : o === 'checking' ? <><b>Checking...</b><small>No response from the broker</small></> : o === 'sending' ? <b>Sending...</b>
              : <><b className="pos">{x.one}{act === 'part' && ` ${lots(p.close!)}`}</b>{lock && p.pnl !== undefined && <small>{signedMoney(p.pnl)} USD</small>}</>]} />; })}</Table>
        {sending > 0 ? <p className="mg-p">You can close this window. The requests already sent will continue.</p>
          : <div className="actions"><button className="btn" onClick={() => onClose(false)}>Done</button>{failed > 0 && !checking && <button className="btn dark" onClick={() => run(plan, plan.filter((p) => out[p.t.id] === 'failed'))}>Retry {n$(failed, 'ticket')}</button>}</div>}
      </Win>
    );
  }
  if (step === 'review') {
    const heads = act === 'sltp' ? ['Stop loss', 'Take profit'] : act === 'be' ? ['Stop loss'] : act === 'close' ? ['Open PnL'] : act === 'part' ? ['Closes', 'Remains'] : act === 'order' ? ['Changes'] : ['Volume', 'Entry'];
    const val = (t: Ticket, now?: number, old?: number) => <><b className={now === old ? 'same' : ''}>{now === undefined ? 'None' : price(now, t.instrument)}</b><small>{now === old ? 'no change' : `was ${old === undefined ? 'none' : price(old, t.instrument)}`}</small></>;
    const cells = (p: Plan): ReactNode[] => {
      const { t, patch: q } = p;
      if (p.skip) return [...heads.slice(1).map(() => null), <><b className="amb">Skipped</b><small>{p.skip}</small></>];
      if (act === 'sltp') return [val(t, q!.sl, t.sl), val(t, q!.tp, t.tp)];
      if (act === 'be') return [val(t, q!.sl, t.sl)];
      if (act === 'close') return [<b className={p.pnl! > 0 ? 'pos' : p.pnl! < 0 ? 'neg' : ''}>{signedMoney(p.pnl!)} USD</b>];
      if (act === 'part') return [<><b>{lots(p.close!)}</b><small>{signedMoney(p.pnl!)} USD</small></>, <><b className="same">{lots(t.volume - p.close!)}</b><small>was {lots(t.volume)}</small></>];
      if (act === 'cancel') return [lots(t.volume), price(t.entry, t.instrument)];
      const o = t.pending!, w = q!.pending!; const pr = (v?: number) => (v === undefined ? 'none' : price(v, t.instrument));
      const ch: [string, string, string][] = [];
      if (q!.entry !== undefined && q!.entry !== t.entry) ch.push(['Entry', pr(q!.entry), pr(t.entry)]);
      if (w.limit !== o.limit) ch.push(['Limit', pr(w.limit), pr(o.limit)]);
      if ('sl' in q! && q!.sl !== t.sl) ch.push(['SL', pr(q!.sl), pr(t.sl)]);
      if ('tp' in q! && q!.tp !== t.tp) ch.push(['TP', pr(q!.tp), pr(t.tp)]);
      if (w.expiry !== o.expiry) ch.push(['Expiration', expiryText(w.expiry), expiryText(o.expiry)]);
      return [<>{ch.map(([k, v, b]) => <span key={k} className="ch1"><b>{k} {v}</b><small>was {b}</small></span>)}</>];
    };
    return (
      <Win title="Review changes" onClose={() => onClose(false)}>
        <p className="mg-n">{x.name} · {skipped ? `${go2.length} of ${n$(plan.length, 'ticket')}` : count(tickets)}</p>
        <Table heads={heads}>{plan.map((p) => <Line key={p.t.id} t={p.t} name={nameOf(p.t)} vol={act === 'close'} cells={cells(p)} />)}</Table>
        {(act === 'close' || act === 'part') && <p className="mg-p">Positions close at the current market price.</p>}
        {act === 'cancel' && <p className="mg-p">Open positions do not change.</p>}
        <div className="actions"><button className="btn" onClick={() => setStep('form')}>Back</button><button className={`btn ${red ? 'danger' : 'dark'}`} autoFocus onClick={() => run(plan, go2)}>{x.yes}</button></div>
      </Win>
    );
  }
  const noPrices = mixed && act === 'sltp'; const N = tickets.length;
  return (
    <Win title={`Manage ${noun}s`} onClose={() => onClose(false)}>
      <p className="mg-n">{count(tickets)}</p>
      <Table heads={['Volume', 'Entry']}>{tickets.map((t) => <Line key={t.id} t={t} name={nameOf(t)} cells={[lots(t.volume), price(t.entry, t.instrument)]} />)}</Table>
      <form onSubmit={(e) => { e.preventDefault(); go(); }}>
        <div className="field"><label htmlFor="m-a">Action</label><select id="m-a" className="input filled" value={act} onChange={(e) => { setAct(e.target.value as Act); setErr(null); }}>{(orders ? ['order', 'cancel'] as const : ['sltp', 'be', 'part', 'close'] as const).map((k) => <option key={k} value={k}>{T[k].name}</option>)}</select></div>
        {act === 'sltp' && <>{noPrices && <p className="mg-p">Choose positions of one instrument to change their stop loss and take profit.</p>}<div className="two">{field('sl', 'Stop loss', noPrices)}{field('tp', 'Take profit', noPrices)}</div></>}
        {act === 'be' && <p className="mg-p">Each stop loss moves to the entry price of its own position, unless the current stop is already better. Take profit does not change.</p>}
        {act === 'part' && <div className="two">
          <div className="field"><label htmlFor="m-by">Close by</label><select id="m-by" className="input filled" value={by} onChange={(e) => { setBy(e.target.value as typeof by); setAmount(e.target.value === 'Lots' ? '0.10' : '50'); setErr(null); }}><option>Percentage</option><option>Lots</option></select></div>
          <div className="field"><label htmlFor="m-n">{by === 'Lots' ? 'Volume (lots)' : 'Percentage (%)'}</label><div className="stepv"><button type="button" aria-label="Less" onClick={() => bump(by === 'Lots' ? -0.01 : -5)}><Minus size={14} strokeWidth={1.25} /></button><input id="m-n" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(null); }} /><button type="button" aria-label="More" onClick={() => bump(by === 'Lots' ? 0.01 : 5)}><Plus size={14} strokeWidth={1.25} /></button></div></div>
        </div>}
        {act === 'close' && <p className="mg-p">{N === 1 ? 'The selected position closes' : `The ${N} selected positions close`} at the current market price.</p>}
        {act === 'cancel' && <p className="mg-p">{N === 1 ? 'The selected order is cancelled' : `The ${N} selected orders are cancelled`}. Open positions do not change.</p>}
        {act === 'order' && <>
          {mixed && <p className="mg-p">Only Expiration can be changed for orders on different instruments.</p>}
          <div className="two">{field('entry', 'Entry price', mixed)}{stopLimit && !mixed ? field('limit', 'Limit price') : <Expiry id="m-e" v={exp} varies={!exp0} onChange={(v) => { setExp(v); setErr(null); }} />}</div>
          <div className="two">{field('sl', 'Stop loss', mixed)}{field('tp', 'Take profit', mixed)}</div>
          {stopLimit && !mixed && <Expiry id="m-e" v={exp} varies={!exp0} onChange={(v) => { setExp(v); setErr(null); }} />}
        </>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="actions"><button type="button" className="btn" onClick={() => onClose(false)}>{act === 'cancel' ? 'Back' : 'Cancel'}</button><button className={`btn ${red ? 'danger' : 'dark'}`} disabled={noPrices}>{x.name}</button></div>
      </form>
    </Win>
  );
}

const Win = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => (
  <Modal onClose={onClose} width={560} className="pk mg"><div className="ls-hd"><h3>{title}</h3><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={16} strokeWidth={1.25} /></button></div>{children}</Modal>
);
const Table = ({ heads, children }: { heads: string[]; children: ReactNode }) => <div className="mg-t"><table><thead><tr><th>Account</th><th>Trade</th>{heads.map((h) => <th key={h} className="r">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
const Line = ({ t, name, cells, vol }: { t: Ticket; name: string; cells: ReactNode[]; vol?: boolean }) => (
  <tr><td><b>{name}</b><small>#{t.number}</small></td><td><b>{t.symbol.split('.')[0]}</b><small>{tradeText(t)}{vol && ` · ${lots(t.volume)}`}</small></td>{cells.map((c, i) => <td key={i} className="r">{c}</td>)}</tr>
);
