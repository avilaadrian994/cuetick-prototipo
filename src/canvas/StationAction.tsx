import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Check, Loader2, Minus, Plus, TriangleAlert } from 'lucide-react';
import { useApp } from '../store/app';
import { uid } from '../store/logic';
import { broker, entryError, expiryText, lots, orderRows, parseNum, price, sideError } from '../store/station';
import type { Outcome, Row } from '../store/station';
import { wallNow } from '../store/rules';
import { market } from '../data/seed';
import type { Automation, Config } from '../data/types';
import { Sec, clock } from './parts';
import { Modal } from '../ui/Modal';
import { OpenTrades } from './OpenTrades';
import { Expiry } from './Expiry';

type Side = 'Buy' | 'Sell';
const TYPES = ['Market', 'Limit', 'Stop', 'Stop Limit'] as const;
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
export const Skipped = ({ why }: { why: string }) => <span className="skip">Skipped · {why}</span>;

/** A Trade Station in Action: New order and Open trades (R109 to R112). */
export function StationAction({ a, cfg, enabled }: { a: Automation; cfg: Config; enabled: boolean }) {
  const s = useApp();
  const [tab, setTab] = useState<'new' | 'open'>('new');
  const [inst, setInst] = useState('XAU/USD');
  const [vol, setVol] = useState('1.00');
  const [refId, setRefId] = useState('');
  const [type, setType] = useState<(typeof TYPES)[number]>('Market');
  const [f, setF] = useState({ entry: '', limit: '', sl: '', tp: '' });
  const [exp, setExp] = useState('GTC');
  const [err, setErr] = useState<string | null>(null);
  const [review, setReview] = useState<Side | null>(null);
  const [sent, setSent] = useState<{ rows: Row[]; out: Record<string, Outcome>; head: string; fill: string } | null>(null);
  const base = parseNum(vol) ?? 0;
  const now = wallNow(s.settings.tz);
  const rows = orderRows(a, cfg, s.runtime, inst, base, now);
  const go = rows.filter((r) => !r.skip);
  // The reference only shows prices: a connected account that trades the instrument
  const refs = [...new Map(rows.filter((r) => r.symbol && s.runtime.accounts[r.acc.id] === 'connected').map((r) => [r.acc.id, r.acc])).values()];
  const ref = refs.find((x) => x.id === refId) ?? refs[0];
  const quote = ref && market[inst];
  const pending = type !== 'Market';
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setErr(null); };
  const symbol = ref?.linkedSymbols.find((x) => x.instrument === inst)?.symbol ?? inst;
  const p = (v: string) => { const n = parseNum(v); return n === undefined ? '' : price(n, inst); };

  const check = (side: Side): string | null => {
    if (!(base >= 0.01)) return 'Enter a volume of 0.01 lots or more.';
    const m = market[inst]; const n = { entry: parseNum(f.entry), limit: parseNum(f.limit), sl: parseNum(f.sl), tp: parseNum(f.tp) };
    for (const [k, l] of [['entry', 'Entry price'], ['limit', 'Limit price'], ['sl', 'Stop loss'], ['tp', 'Take profit']] as const) if (f[k].trim() && !((n[k] ?? 0) > 0) && (k === 'sl' || k === 'tp' || pending)) return `${l} must be a number.`;
    if (pending && n.entry === undefined) return 'Enter an entry price.';
    if (type === 'Stop Limit' && n.limit === undefined) return 'Enter a limit price.';
    if (pending && exp !== 'GTC' && exp !== 'Today' && !(+new Date(exp) > +now)) return 'Choose an expiration in the future.';
    const e = (pending && entryError(side, type, n.entry!, inst)) || sideError(side, pending ? n.entry! : side === 'Buy' ? m.bid : m.ask, n.sl, n.tp);
    return e ? `${e}.` : null;
  };
  const press = (side: Side) => { const e = check(side); setErr(e); if (e) return; if (a.confirmBeforeSubmit) setReview(side); else send(side); };
  const send = async (side: Side) => {
    setReview(null);
    const m = market[inst]; const op = uid('op'); const at = pending ? parseNum(f.entry)! : side === 'Buy' ? m.ask : m.bid;
    const batch = rows; const ids = batch.filter((r) => !r.skip).map((r) => r.acc.id); const mode = s.broker; s.setBroker('ok');
    setSent({ rows: batch, out: Object.fromEntries(ids.map((id) => [id, 'sending'])), head: `${side} ${lots(base)} ${symbol} · ${type} · ${clock(Date.now())}`, fill: `${pending ? 'Placed' : 'Filled'} · ${price(at, inst)}` });
    await broker(ids, mode, (id, o) => {
      const r = batch.find((x) => x.acc.id === id)!;
      if (o === 'done') useApp.getState().addTickets([{
        op, accountId: id, instrument: inst, symbol: r.symbol!, side, volume: r.vol, entry: at, sl: parseNum(f.sl), tp: parseNum(f.tp), origin: 'station', originName: a.name,
        ...(type === 'Market' ? {} : { pending: { type, limit: type === 'Stop Limit' ? parseNum(f.limit) : undefined, expiry: exp } }),
      }]);
      setSent((x) => x && { ...x, out: { ...x.out, [id]: o } });
    });
  };
  const price$ = (k: keyof typeof f, label: string, ph: string) => <div className="field"><label htmlFor={`o-${k}`}>{label}</label><input id={`o-${k}`} className="input filled" inputMode="decimal" autoComplete="off" placeholder={ph} value={f[k]} onChange={set(k)} onBlur={() => parseNum(f[k]) !== undefined && setF({ ...f, [k]: p(f[k]) })} /></div>;
  const step = (d: number) => { setErr(null); setVol(Math.max(0.01, Math.round((base + d) * 100) / 100).toFixed(2)); };

  return (
    <>
      <div className="sec ts-tabs"><div className="seg full" role="tablist">
        <button role="tab" aria-selected={tab === 'new'} className={tab === 'new' ? 'on' : ''} onClick={() => setTab('new')}>New order</button>
        <button role="tab" aria-selected={tab === 'open'} className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>Open trades</button>
      </div></div>
      {tab === 'open' ? <OpenTrades a={a} cfg={cfg} /> : sent ? <Sent sent={sent} onOpen={() => { setSent(null); setTab('open'); }} onNew={() => setSent(null)} /> : (
        <fieldset className="ord" disabled={!enabled}>
          <div className="sec-title">Order</div>
          <div className="two">
            <div className="field"><label htmlFor="o-i">Instrument</label><select id="o-i" className="input filled" value={inst} onChange={(e) => { setInst(e.target.value); setF({ entry: '', limit: '', sl: '', tp: '' }); setErr(null); }}>{cfg.instruments.filter((x) => market[x]).map((x) => <option key={x}>{x}</option>)}</select></div>
            <div className="field"><label htmlFor="o-v">Volume (lots)</label><div className="stepv"><button type="button" aria-label="Less volume" onClick={() => step(-0.01)}><Minus size={14} strokeWidth={1.25} /></button><input id="o-v" inputMode="decimal" autoComplete="off" value={vol} onChange={(e) => { setVol(e.target.value); setErr(null); }} onBlur={() => base > 0 && setVol((Math.round(base * 100) / 100).toFixed(2))} /><button type="button" aria-label="More volume" onClick={() => step(0.01)}><Plus size={14} strokeWidth={1.25} /></button></div></div>
          </div>
          <div className="field"><label htmlFor="o-r">Reference</label><select id="o-r" className="input filled" value={ref?.id ?? ''} disabled={!ref} onChange={(e) => setRefId(e.target.value)}>{refs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}{!ref && <option value="">No account available</option>}</select>
            <div className="quote"><span>Bid</span><b>{quote ? price(quote.bid, inst) : '-'}</b><span>Ask</span><b>{quote ? price(quote.ask, inst) : '-'}</b></div></div>
          <div className="field"><label id="o-t">Order type</label><div className="seg full tight" role="group" aria-labelledby="o-t">{TYPES.map((t) => <button type="button" key={t} className={type === t ? 'on' : ''} aria-pressed={type === t} onClick={() => { setType(t); setErr(null); }}>{t}</button>)}</div></div>
          {type === 'Stop Limit' && <div className="two">{price$('entry', 'Entry price', 'Price')}{price$('limit', 'Limit price', 'Price')}</div>}
          {pending && type !== 'Stop Limit' && price$('entry', 'Entry price', 'Price')}
          <div className="two">{price$('sl', 'Stop loss', 'Optional')}{price$('tp', 'Take profit', 'Optional')}</div>
          {pending && <Expiry id="o-e" v={exp} onChange={(v) => { setExp(v); setErr(null); }} />}
          {enabled && <Sec title="Targets">
            {rows.map((r) => <div key={r.acc.id} className={`tg${r.skip ? ' off' : ''}`}><span>{r.acc.name} · {r.symbol ?? inst}<small>{r.via}</small></span>{r.skip ? <Skipped why={r.skip} /> : <b>{lots(r.vol)}</b>}</div>)}
            {!rows.length && <p className="none">No targets yet</p>}
          </Sec>}
          <div className="ts-foot">
            {err && <p className="err" role="alert">{err}</p>}
            <div className="two">
              <button type="button" className="btn h36 buy" disabled={!go.length} onClick={() => press('Buy')}><ArrowUpRight size={16} strokeWidth={1.25} />Buy</button>
              <button type="button" className="btn h36 sell" disabled={!go.length} onClick={() => press('Sell')}><ArrowDownRight size={16} strokeWidth={1.25} />Sell</button>
            </div>
          </div>
        </fieldset>
      )}
      {review && (
        <Modal onClose={() => setReview(null)} width={480} className="rv">
          <h3>Review order</h3>
          <div className="sec-title">Instructions</div>
          {([['Station', a.name], ['Order', `${review} · ${type} · ${symbol}`], ...(pending ? [['Entry price', p(f.entry)], ...(type === 'Stop Limit' ? [['Limit price', p(f.limit)]] : []), ['Expiration', expiryText(exp)]] : []), ['Stop loss · Take profit', `${p(f.sl) || 'None'} · ${p(f.tp) || 'None'}`], ['Reference', quote ? `${review === 'Buy' ? 'Ask' : 'Bid'} ${price(review === 'Buy' ? quote.ask : quote.bid, inst)}` : '-']] as [string, string][]).map(([k, v]) => <div key={k} className="kv"><span>{k}</span><span>{v}</span></div>)}
          <div className="sec-title">Accounts · {go.length} of {rows.length}</div>
          {rows.map((r) => <div key={r.acc.id} className="kv"><span className="row"><span className={`dot ${r.skip ? 'gray' : 'green'}`} />{r.acc.name}</span>{r.skip ? <Skipped why={r.skip} /> : <span>{lots(r.vol)}</span>}</div>)}
          <div className="two"><button className="btn h36" onClick={() => setReview(null)}>Back</button><button className={`btn h36 ${review.toLowerCase()}`} disabled={!go.length} onClick={() => send(review)}>Confirm and {review.toLowerCase()}</button></div>
        </Modal>
      )}
    </>
  );
}

/** What each account did with the order (4702 E3). A skipped account never stops the others. */
function Sent({ sent, onOpen, onNew }: { sent: { rows: Row[]; out: Record<string, Outcome>; head: string; fill: string }; onOpen: () => void; onNew: () => void }) {
  const st = Object.values(sent.out); const done = st.filter((x) => x === 'done').length; const busy = st.some((x) => x === 'sending' || x === 'checking');
  const all = done === sent.rows.length; const skipped = sent.rows.some((r) => r.skip); const failed = st.includes('failed');
  return (
    <div className="ord">
      <div className={`box ts-res ${busy ? '' : done ? 'ok' : 'red'}`} role="status">{busy ? <Loader2 size={16} className="spin" /> : done ? <Check size={16} strokeWidth={1.25} /> : <TriangleAlert size={16} strokeWidth={1.25} />}<div><b>{busy ? 'Sending the order...' : done ? `Sent to ${all ? '' : `${done} of `}${sent.rows.length} account${sent.rows.length === 1 ? '' : 's'}` : 'The order was not sent'}</b><p>{sent.head}</p></div></div>
      <Sec title="Result per account">
        {sent.rows.map((r) => { const o = sent.out[r.acc.id]; return <div key={r.acc.id} className="kv"><span className="row"><span className={`dot ${o === 'done' ? 'green' : o === 'failed' ? 'red' : 'gray'}`} />{r.acc.name}</span>
          {r.skip ? <Skipped why={r.skip} /> : <span className={o === 'failed' ? 'neg' : ''}>{o === 'done' ? sent.fill : o === 'failed' ? 'Failed · rejected by the broker' : `${cap(o)}...`}</span>}</div>; })}
        {st.includes('checking') && <p className="none">No response from the broker. Checking what happened before you can send it again.</p>}
        {!busy && (skipped || failed) && <p className="none">{skipped && 'Skipped accounts did not receive the order. '}{failed && 'The broker rejected the failed ones. '}{done > 0 && 'The other accounts went ahead.'}</p>}
      </Sec>
      <div className="ts-foot"><div className="two"><button className="btn h36" onClick={onOpen}>View open trades</button><button className="btn dark h36" disabled={busy} onClick={onNew}>New order</button></div></div>
    </div>
  );
}
