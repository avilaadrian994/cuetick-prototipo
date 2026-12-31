import { useEffect, useRef, useState } from 'react';
import { AppWindow, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Minus, SquareArrowOutUpRight, Wallet, X } from 'lucide-react';
import { useApp } from '../store/app';
import { floating, kindLabel, reachedAccounts, signedMoney } from '../store/logic';
import { expiryText, lots, price } from '../store/station';
import type { Automation, Config, Ticket } from '../data/types';
import { KindIcon } from './icons';
import { Manage } from './Manage';

const PAGE = 10;
const n$ = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const count = (ts: Ticket[]) => `${n$(ts.length, 'ticket')} · ${n$(new Set(ts.map((t) => t.accountId)).size, 'account')}`;
export const tradeText = (t: Ticket) => (t.pending ? `${t.side} ${t.pending.type}` : t.side);

export function Box({ on, some, label, onClick }: { on: boolean; some?: boolean; label: string; onClick: () => void }) {
  return <button type="button" className={`cbx${on || some ? ' on' : ''}`} role="checkbox" aria-checked={on ? true : some ? 'mixed' : false} aria-label={label} onClick={onClick}>{on ? <Check size={12} strokeWidth={2} /> : some && <Minus size={12} strokeWidth={2} />}</button>;
}

/** Positions and pending orders of the linked accounts that are connected, whatever opened them (R112 to R114). */
export function OpenTrades({ a, cfg }: { a: Automation; cfg: Config }) {
  const s = useApp();
  const [kind, setKind] = useState<'pos' | 'pen'>('pos');
  /** null: every account, also the ones that connect later */
  const [only, setOnly] = useState<string[] | null>(null);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string[]>([]);
  const [sel, setSel] = useState<string[]>([]);
  const [managing, setManaging] = useState<Ticket[] | null>(null);
  const accs = reachedAccounts(cfg, a.id).filter((x) => s.runtime.accounts[x.id] === 'connected');
  const seen = s.tickets.filter((t) => accs.some((x) => x.id === t.accountId) && (!only || only.includes(t.accountId)));
  const ops = (pen: boolean) => {
    const m = new Map<string, Ticket[]>();
    seen.filter((t) => !!t.pending === pen).forEach((t) => m.set(t.op, [...(m.get(t.op) ?? []), t]));
    return [...m.values()].sort((x, y) => y[0].at - x[0].at);
  };
  const pos = ops(false), pen = ops(true); const list = kind === 'pos' ? pos : pen;
  const pages = Math.max(1, Math.ceil(list.length / PAGE)); const pg = Math.min(page, pages - 1); const rows = list.slice(pg * PAGE, pg * PAGE + PAGE);
  const picked = list.flat().filter((t) => sel.includes(t.id));
  const nameOf = (id: string) => accs.find((x) => x.id === id)?.name ?? id;
  const flip = (ids: string[], on: boolean) => setSel(on ? [...new Set([...sel, ...ids])] : sel.filter((x) => !ids.includes(x)));
  const filter = (v: string[] | null) => { setOnly(v && v.length === accs.length ? null : v); setSel([]); setPage(0); };
  const tab = (k: 'pos' | 'pen') => { setKind(k); setPage(0); setSel([]); setOpen([]); };

  return (
    <div className="ot">
      <div className="ot-top">
        <div className="ot-tabs" role="tablist">{([['pos', 'Positions', pos], ['pen', 'Pending', pen]] as const).map(([k, l, x]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => tab(k)}>{l}<i>{x.length}</i></button>)}</div>
        <Filter accs={accs.map((x) => ({ id: x.id, name: x.name }))} v={only} onChange={filter} />
      </div>
      <div className="ot-stick">
        {picked.length > 0 && <div className="ot-bar"><b>{count(picked)}</b><button className="btn dark" onClick={() => setManaging(picked)}>Manage<AppWindow size={16} strokeWidth={1.25} /></button><button className="icon-btn" aria-label="Clear selection" title="Clear selection" onClick={() => setSel([])}><X size={16} strokeWidth={1.25} /></button></div>}
        {list.length > 0 && <div className="ot-r ot-h"><span /><span>Time</span><span className="i">Instrument</span><span className="t">Trade</span><span className="o">Origin</span><span className="k">Tickets</span></div>}
      </div>
      {rows.map((ts) => {
        const t = ts[0]; const ids = ts.map((x) => x.id); const n = ids.filter((x) => sel.includes(x)).length; const isOpen = open.includes(t.op);
        const d = new Date(t.at); const today = d.toDateString() === new Date().toDateString(); const sym = t.symbol.split('.')[0];
        const from = t.origin === 'external' ? 'External' : t.originName ?? kindLabel[t.origin];
        const prices = [...new Set(ts.map((x) => x.entry))];
        return (
          <div key={t.op} className={`ot-op${n ? ' sel' : ''}`}>
            <div className="ot-r">
              <Box on={n === ids.length} some={n > 0} label={`Select ${tradeText(t)} ${sym}`} onClick={() => flip(ids, n !== ids.length)} />
              <span className="tm">{d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{!today && <small>{d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small>}</span>
              <b className="i">{sym}</b>
              <span className="t"><span className={t.side === 'Buy' ? 'tag-buy' : 'tag-sell'}>{tradeText(t)}</span>{t.pending && <small>{prices.length > 1 ? 'Varies' : price(t.entry, t.instrument)}</small>}</span>
              <span className="o" role="img" title={from} aria-label={`Origin: ${from}`}>{t.origin === 'external' ? <SquareArrowOutUpRight size={16} strokeWidth={1} /> : <KindIcon kind={t.origin} size={16} />}</span>
              <button className={`k${isOpen ? ' on' : ''}`} aria-expanded={isOpen} aria-label={`${n$(ts.length, 'ticket')} of ${tradeText(t)} ${sym}`} onClick={() => setOpen(isOpen ? open.filter((x) => x !== t.op) : [...open, t.op])}>{ts.length}{isOpen ? <ChevronUp size={14} strokeWidth={1.25} /> : <ChevronDown size={14} strokeWidth={1.25} />}</button>
            </div>
            {isOpen && <div className="ot-tks">
              <div className="ot-from">Origin <b>{from}</b></div>
              {ts.map((x) => { const pnl = floating(x); const on = sel.includes(x.id); return (
                <div key={x.id} className="ot-tk">
                  <Box on={on} label={`Select ticket ${x.number} of ${nameOf(x.accountId)}`} onClick={() => flip([x.id], !on)} />
                  <div className="l1"><b>{nameOf(x.accountId)}</b><span>{x.symbol}</span><span>#{x.number}</span><span className="end">{x.pending ? <>Expiry <b>{expiryText(x.pending.expiry)}</b></> : <>Open PnL <b className={pnl > 0 ? 'pos' : pnl < 0 ? 'neg' : ''}>{signedMoney(pnl)} USD</b></>}</span></div>
                  <div className="l2"><span>Volume <b>{lots(x.volume)}</b></span><span>Entry <b>{price(x.entry, x.instrument)}</b></span><span>SL <b>{x.sl === undefined ? '-' : price(x.sl, x.instrument)}</b></span><span>TP <b>{x.tp === undefined ? '-' : price(x.tp, x.instrument)}</b></span>{x.pending?.limit !== undefined && <span className="lim">Limit price <b>{price(x.pending.limit, x.instrument)}</b></span>}</div>
                </div>); })}
            </div>}
          </div>
        );
      })}
      {!list.length && <p className="ot-none">{!accs.length ? 'No linked account is connected.' : only && !only.length ? 'Choose at least one account.' : kind === 'pos' ? 'No open positions.' : 'No pending orders.'}</p>}
      {list.length > 0 && <div className="ts-foot ot-pg"><span>{pg * PAGE + 1}-{pg * PAGE + rows.length} of {list.length}</span><button className="btn" disabled={!pg} onClick={() => setPage(pg - 1)}><ChevronLeft size={16} strokeWidth={1.25} />Previous</button><b>Page {pg + 1}</b><button className="btn" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>Next<ChevronRight size={16} strokeWidth={1.25} /></button></div>}
      {managing && <Manage tickets={managing} confirm={!!a.confirmBeforeSubmit} cfg={cfg} onClose={(clear) => { setManaging(null); if (clear) setSel([]); }} />}
    </div>
  );
}

function Filter({ accs, v, onChange }: { accs: { id: string; name: string }[]; v: string[] | null; onChange: (v: string[] | null) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus(); } };
    window.addEventListener('pointerdown', out, true); window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('keydown', k, true); };
  }, [open]);
  const on = accs.filter((x) => !v || v.includes(x.id)); const all = on.length === accs.length;
  const row = (key: string, name: string, checked: boolean, some: boolean, go: () => void) => <button key={key} role="menuitemcheckbox" aria-checked={checked ? true : some ? 'mixed' : false} onClick={go}><span className={`cbx${checked || some ? ' on' : ''}`}>{checked ? <Check size={12} strokeWidth={2} /> : some && <Minus size={12} strokeWidth={2} />}</span>{name}</button>;
  return (
    <div className="ot-f" ref={box}>
      <button className={`btn${open ? ' open' : ''}`} aria-haspopup="menu" aria-expanded={open} disabled={!accs.length} onClick={() => setOpen(!open)}><Wallet size={16} strokeWidth={1} />{all ? 'All accounts' : on.length === 1 ? on[0].name : `${on.length} accounts`}{open ? <ChevronUp size={16} strokeWidth={1.25} /> : <ChevronDown size={16} strokeWidth={1.25} />}</button>
      {open && <div className="menu" role="menu">
        {row('*', 'All accounts', all, on.length > 0, () => onChange(all ? [] : null))}<hr />
        {accs.map((x) => { const c = on.includes(x); return row(x.id, x.name, c, false, () => onChange(c ? on.filter((y) => y !== x).map((y) => y.id) : [...on.map((y) => y.id), x.id])); })}
      </div>}
    </div>
  );
}
