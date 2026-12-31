import { useMemo, useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, ChevronLeft, ChevronRight, CalendarDays, Wallet, Check, Tag, ListFilter, Search, Layers, Bot, Radio, Monitor, Copy, ArrowUp, Unplug, X, RefreshCwOff, SquareArrowOutUpRight } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Topbar } from '../shell/Topbar';
import { Toasts } from '../ui/Toasts';
import { Tip } from '../ui/Tip';
import { useApp } from '../store/app';
import { floating, money } from '../store/logic';

// deterministic pseudo-random
const rng = (seed: number) => () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
const seedOf = (s: string) => [...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100000;
/** The sample history always ends now, like the rest of the prototype. */
const END = new Date();
const TODAY = new Date(END.getFullYear(), END.getMonth(), END.getDate());
const DAY = 86400000;
const PAGE = 10;
const fmtD = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const n2 = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v: number, d = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
const pctS = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(v !== 0 && Math.abs(v) < 0.01 ? 3 : 2)} %`;

type OriginType = 'Bot' | 'Signal' | 'Trade Station';
/** External: opened outside Cuetick, so it has no name (R116) */
type Origin = OriginType | 'External';
type Exec = 'Success' | 'Pending' | 'Blocked' | 'Failed' | 'Skipped';
type Trade = {
  id: string; at: Date; sym: string; dir: 'Buy' | 'Sell' | null; order: string; otype: Origin; oname: string; exec: Exec;
  pnl: number | null; vol: number; entry?: { t: string; p: number }; exit?: { t: string; p: number }; tp?: number; sl?: number; ticket?: number; note?: string;
};

const ORIGINS: Record<OriginType, string[]> = {
  Bot: ['Swing Bot', 'US Open', 'USDJPY Trend', 'Volatility Rider', 'XAU Replicator', 'XAU Trend'],
  Signal: ['London Open', 'Tokyo Range', 'TradingView alerts'],
  'Trade Station': ['FX Desk', 'Metals Desk'],
};
const SYMS: [string, number][] = [['EURUSD', 1.08], ['GBPUSD', 1.27], ['NAS100', 21140], ['US30', 44120], ['USDJPY', 151.2], ['XAUUSD', 2640]];
const ORDERS = ['Market', 'Market', 'Market', 'Limit', 'Stop', 'Stop Limit'];
const NOTES: Record<string, string> = {
  Blocked: 'A calendar rule was blocking new orders on this account at that time.',
  Failed: 'The broker rejected the order: not enough free margin.',
  Skipped: 'The account was offline when Cuetick received the partial close request.',
};
const hm = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtPx = (p: number) => p.toLocaleString('en-US', { minimumFractionDigits: p < 10 ? 4 : 2, maximumFractionDigits: p < 10 ? 4 : 2 });

function makeTrade(r: () => number, at: Date, id: string, pnl: number | null, exec: Exec): Trade {
  const [sym, px] = SYMS[Math.floor(r() * SYMS.length)];
  const otype = (['Signal', exec === 'Success' ? 'External' : 'Bot', 'Bot', 'Trade Station', 'Bot'] as Origin[])[Math.floor(r() * 5)];
  const names = otype === 'External' ? ['External'] : ORIGINS[otype];
  const partial = exec === 'Skipped';
  const dir = partial ? null : r() > 0.5 ? 'Buy' : 'Sell';
  const order = partial ? 'Partial close' : `${dir} ${ORDERS[Math.floor(r() * ORDERS.length)]}`;
  const vol = Math.round((0.2 + r() * 1.8) * 100) / 100;
  const mv = px * (0.001 + r() * 0.004);
  const t: Trade = { id, at, sym, dir, order, otype, oname: names[Math.floor(r() * names.length)], exec, pnl, vol, note: NOTES[exec] };
  if (exec === 'Success' || exec === 'Pending') {
    t.entry = { t: hm(at), p: px }; t.ticket = 30000 + Math.floor(r() * 9000);
    t.tp = px + (dir === 'Buy' ? mv * 1.5 : -mv * 1.5); t.sl = r() > 0.4 ? px + (dir === 'Buy' ? -mv : mv) : undefined;
    if (pnl !== null) t.exit = { t: hm(new Date(Math.min(at.getTime() + (0.5 + r() * 4) * 3600000, END.getTime() - 60000))), p: px + (dir === 'Buy' ? 1 : -1) * Math.sign(pnl) * mv };
  }
  return t;
}

function genAccount(id: string, start: number) {
  const r = rng(seedOf(id));
  const days: { d: Date; pnl: number; bal: number }[] = [];
  let bal = start;
  for (let i = 365; i >= 0; i--) {
    const d = new Date(END.getFullYear(), END.getMonth(), END.getDate() - i);
    const wd = d.getDay();
    const pnl = wd === 0 || wd === 6 ? 0 : Math.round((r() - 0.42) * start * 0.006 * 100) / 100;
    bal += pnl;
    days.push({ d, pnl, bal: Math.round(bal * 100) / 100 });
  }
  const trades: Trade[] = [];
  days.filter((x) => x.pnl !== 0).forEach((x, di) => {
    const n = 1 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) {
      const f = r(); const at = new Date(sameDay(x.d, END) ? TODAY.getTime() + f * (END.getTime() - 30 * 60000 - TODAY.getTime()) : x.d.getTime() + (8 + f * 8) * 3600000);
      trades.push(makeTrade(r, at, `${id}-${di}-${k}`, Math.round((x.pnl / n) * 100) / 100, 'Success'));
    }
    if (r() < 0.12) { const ex = (['Blocked', 'Failed', 'Skipped'] as Exec[])[Math.floor(r() * 3)]; const at = new Date(x.d.getTime() + (9 + r() * 6) * 3600000); if (at < END) trades.push(makeTrade(r, at, `${id}-${di}-x`, null, ex)); }
  });
  // today: a few still open or pending
  trades.push(makeTrade(r, new Date(END.getTime() - 20 * 60000), `${id}-open1`, null, 'Success'));
  trades.push(makeTrade(r, new Date(END.getTime() - 19 * 60000), `${id}-pend1`, null, 'Pending'));
  return { days, trades: trades.sort((a, b) => b.at.getTime() - a.at.getTime()) };
}

const isoWeek = (d: Date) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t.getTime() - y0.getTime()) / DAY + 1) / 7); };
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

type DateF = { kind: 'all' } | { kind: 'last'; days: number; label: string } | { kind: 'day'; day: string };
type OriginF = { kind: 'all' } | { kind: 'type'; t: Origin } | { kind: 'one'; t: OriginType; name: string };

function useOutside(ref: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => { const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close(); window.addEventListener('mousedown', h); return () => window.removeEventListener('mousedown', h); }, [ref, close]);
}

export default function Dashboard() {
  const s = useApp();
  const nav = useNavigate();
  const accounts = s.applied.accounts;
  const groups = s.applied.groups;
  const [sel, setSel] = useState<string>(accounts.find((a) => a.id === 'live-main')?.id ?? accounts[0]?.id);
  const [pickOpen, setPickOpen] = useState(false);
  const [month, setMonth] = useState(new Date(END.getFullYear(), END.getMonth(), 1));
  const [dateF, setDateF] = useState<DateF>({ kind: 'all' });
  const [symF, setSymF] = useState<string | null>(null);
  const [originF, setOriginF] = useState<OriginF>({ kind: 'all' });
  const [page, setPage] = useState(0);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [live, setLive] = useState<Trade[]>([]);
  const [seen, setSeen] = useState(0); // live trades already merged into the table
  const [hover, setHover] = useState(false);
  const pickRef = useRef<HTMLDivElement>(null);
  useOutside(pickRef, () => setPickOpen(false));

  const acc = accounts.find((a) => a.id === sel)!;
  const cur = acc?.currency ?? 'USD';
  const connected = s.runtime.accounts[sel] === 'connected';
  const gen = useMemo(() => genAccount(sel, (acc?.balance ?? 100000) - 4000), [sel, acc?.balance]);

  // reset on account change
  useEffect(() => { setPage(0); setOpenRow(null); setLive([]); setSeen(0); setDateF({ kind: 'all' }); setSymF(null); setOriginF({ kind: 'all' }); }, [sel]);
  // simulated live feed: a new instruction every 25 s; pending ones resolve after 12 s
  // simulated sync failure: 40 s after opening (and every 3 min) sync fails for 20 s; data stays as of the last sync
  const [syncFail, setSyncFail] = useState<Date | null>(null);
  const failRef = useRef(false);
  useEffect(() => {
    setSyncFail(null); failRef.current = false;
    let off: ReturnType<typeof setTimeout>;
    const fail = () => { failRef.current = true; setSyncFail(new Date()); off = setTimeout(() => { failRef.current = false; setSyncFail(null); }, 20000); };
    const first = setTimeout(fail, 40000);
    const every = setInterval(fail, 180000);
    return () => { clearTimeout(first); clearTimeout(off); clearInterval(every); };
  }, [sel]);
  useEffect(() => {
    const r = rng(seedOf(sel) + 17); let i = 0;
    const add = setInterval(() => { if (failRef.current) return; i++; setLive((l) => [makeTrade(r, new Date(), `${sel}-live${i}`, null, r() > 0.7 ? 'Pending' : 'Success'), ...l]); }, 25000);
    const resolve = setInterval(() => setLive((l) => l.map((t) => (t.exec === 'Pending' && Date.now() - t.at.getTime() > 12000 ? { ...t, exec: 'Success' } : t))), 4000);
    return () => { clearInterval(add); clearInterval(resolve); };
  }, [sel]);

  const filtersKey = JSON.stringify([dateF, symF, originF]);
  useEffect(() => { setPage(0); setOpenRow(null); }, [filtersKey]);

  const matches = (t: Trade) => {
    if (symF && t.sym !== symF) return false;
    if (originF.kind === 'type' && t.otype !== originF.t) return false;
    if (originF.kind === 'one' && (t.otype !== originF.t || t.oname !== originF.name)) return false;
    if (dateF.kind === 'day' && t.at.toDateString() !== dateF.day) return false;
    if (dateF.kind === 'last' && t.at.getTime() < END.getTime() - dateF.days * DAY) return false;
    return true;
  };
  const interacting = page > 0 || openRow !== null || hover;
  // on page 1 and idle, new matching trades join on their own
  useEffect(() => { if (!interacting && seen < live.length) setSeen(live.length); }, [interacting, live.length, seen]);
  const merged = [...live.slice(live.length - seen), ...gen.trades];
  const rows = merged.filter(matches);
  const fresh = live.slice(0, live.length - seen).filter(matches).length;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);

  // KPIs over the account history
  const days = gen.days;
  const bal = days.at(-1)!.bal;
  const open = s.tickets.filter((t) => t.accountId === sel && !t.pending);
  const openPnl = open.reduce((n, t) => n + floating(t), 0);
  const pnlTone = openPnl > 0 ? 'pos' as const : openPnl < 0 ? 'neg' as const : undefined;
  const eq = bal + openPnl;
  const closed = gen.trades.filter((t) => t.exec === 'Success' && t.pnl !== null);
  const wins = closed.filter((t) => (t.pnl ?? 0) > 0);
  const gp = wins.reduce((a, t) => a + (t.pnl ?? 0), 0); const gl = Math.abs(closed.filter((t) => (t.pnl ?? 0) < 0).reduce((a, t) => a + (t.pnl ?? 0), 0));
  let peak = -Infinity, mdd = 0, mddPct = 0;
  days.forEach((p) => { peak = Math.max(peak, p.bal); if (peak - p.bal > mdd) { mdd = peak - p.bal; mddPct = (mdd / peak) * 100; } });
  const series = days.slice(-90).map((p) => ({ d: fmtD(p.d), bal: p.bal }));

  // calendar: % over the balance at the start of each day, week or month
  const byDay = new Map(days.map((x, i) => [x.d.toDateString(), { pnl: x.pnl, start: i ? days[i - 1].bal : x.bal - x.pnl }]));
  const startOf = (d: Date) => byDay.get(d.toDateString())?.start ?? bal;
  const first = new Date(month); const offset = (first.getDay() + 6) % 7;
  const gridStart = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + w * 7 + i)));
  const inMonth = days.filter((x) => x.d.getMonth() === month.getMonth() && x.d.getFullYear() === month.getFullYear());
  const monthPnl = inMonth.reduce((a, x) => a + x.pnl, 0);
  const monthPct = inMonth.length ? (monthPnl / startOf(inMonth[0].d)) * 100 : 0;
  const dayPicked = dateF.kind === 'day' ? dateF.day : null;

  const grouped = [...groups.map((g) => ({ name: g.name, items: accounts.filter((a) => a.groupId === g.id) })), { name: 'Ungrouped', items: accounts.filter((a) => !a.groupId) }].filter((g) => g.items.length);

  return (
    <>
      <Topbar crumb="Dashboard" />
      <div className="content">
        <div className="page" style={{ maxWidth: 1856, marginInline: "auto" }}>
          <div ref={pickRef} style={{ position: 'relative', display: 'inline-block', marginBottom: 20 }}>
            <button className="card row" style={{ padding: '10px 14px', gap: 12, minWidth: 300, cursor: 'pointer', textAlign: 'left' }} onClick={() => setPickOpen(!pickOpen)}>
              <Wallet size={18} strokeWidth={1} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>{acc.name}</div>
                <div className="help" style={{ fontSize: 11.5 }}>{groups.find((g) => g.id === acc.groupId)?.name ?? 'Ungrouped'} · {acc.platform}</div>
              </div>
              <span className={`pill-tag ${connected ? 'green' : 'red'}`}>{connected ? 'Connected' : 'Disconnected'}</span>
              <ChevronDown size={16} strokeWidth={1} />
            </button>
            {pickOpen && (
              <div className="menu" style={{ top: 64, left: 0, width: 380, maxHeight: 420, overflow: 'auto' }}>
                <div style={{ padding: '6px 10px 8px', fontWeight: 500, fontSize: 13.5 }}>Accounts</div>
                {grouped.map((g) => (
                  <div key={g.name}>
                    <div className="sec-title" style={{ margin: '10px 10px 4px' }}>{g.name}</div>
                    {g.items.map((a) => (
                      <button key={a.id} style={{ background: a.id === sel ? 'var(--soft2)' : undefined }} onClick={() => { setSel(a.id); setPickOpen(false); }}>
                        <span style={{ flex: 1, fontWeight: a.id === sel ? 500 : 400 }}>{a.name}</span>
                        <span className="help">{s.runtime.accounts[a.id] === 'connected' ? money(a.balance, a.currency, 2) : 'Disconnected'}</span>
                        {a.id === sel && <Check size={15} strokeWidth={1.5} />}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {!connected ? (
            <div className="card" style={{ padding: '80px 24px', textAlign: 'center' }}>
              <span style={{ width: 40, height: 40, borderRadius: 20, background: 'var(--red-bg)', display: 'inline-grid', placeItems: 'center', color: 'var(--red-d)' }}><Unplug size={18} strokeWidth={1} /></span>
              <div style={{ fontWeight: 700, fontSize: 16, marginTop: 12 }}>{acc.name} is disconnected</div>
              <p className="help" style={{ maxWidth: 440, margin: '8px auto 16px', fontSize: 13 }}>Statistics, the Realized PnL calendar and trades need the account connected and its data reachable. The last data is not shown to avoid outdated figures.</p>
              <button className="btn dark" onClick={() => nav('/canvas')}>Reconnect in Canvas</button>
            </div>
          ) : (
            <>
              <div className="kpis" style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 16, marginBottom: 16 }}>
                <Kpi l="Balance" v={n2(bal)} u={cur} />
                <Kpi l="Equity" v={n2(eq)} u={cur} s={pctS((openPnl / bal) * 100)} tone={pnlTone} />
                <Kpi l="Open PnL" v={signed(openPnl)} u={cur} s={open.length ? `${open.length} open position${open.length === 1 ? '' : 's'}` : 'No open positions'} vt={pnlTone} />
                <Kpi l="Win Rate" v={(closed.length ? (wins.length / closed.length) * 100 : 0).toFixed(1)} u="%" s={`${wins.length} of ${closed.length} closed trades`} tip={<><b>How it is calculated</b>Winning trades divided by all closed trades.</>} tipRight />
                <Kpi l="Profit Factor" v={gl > 0 ? (gp / gl).toFixed(2) : '-'} tip={<><b>How it is calculated</b>Gross profit divided by gross loss of closed trades.</>} tipRight />
                <Kpi l="Max Drawdown" v={`−${n2(mdd)}`} u={cur} s={`−${mddPct.toFixed(2)} %`} vt="neg" tone="neg" tip={<><b>How it is calculated</b>Largest fall of the balance from a previous peak, in money and as a % of that peak.</>} tipRight />
              </div>
              <div className="dash-2" style={{ display: 'grid', gridTemplateColumns: '1.45fr 1fr', gap: 16, marginBottom: 16 }}>
                <div className="card" style={{ padding: '22px 20px 12px' }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>Balance Curve</div>
                  <div className="help" style={{ marginBottom: 12 }}>Deposits and withdrawals are included.</div>
                  <ResponsiveContainer width="100%" height={360}>
                    <AreaChart data={series} margin={{ left: 0, right: 10, top: 10 }}>
                      <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--c-1c6e80)" stopOpacity={0.16} /><stop offset="100%" stopColor="var(--c-1c6e80)" stopOpacity={0.01} /></linearGradient></defs>
                      <CartesianGrid vertical={false} stroke="var(--c-edf0f1)" />
                      <XAxis dataKey="d" tick={{ fontSize: 11, fill: 'var(--c-5e686d)' }} tickLine={false} axisLine={false} minTickGap={40} />
                      <YAxis tick={{ fontSize: 11, fill: 'var(--c-5e686d)' }} tickLine={false} axisLine={false} domain={['auto', 'auto']} tickFormatter={(v) => `${(v / 1000).toFixed(1)}k`} width={48} />
                      <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid var(--c-e6eaeb)', boxShadow: '0 8px 24px rgba(55,73,79,.08)', fontSize: 12 }} formatter={(v) => [money(Number(v), cur, 2), 'Balance']} />
                      <Area type="linear" dataKey="bal" stroke="var(--c-1c6e80)" strokeWidth={1.6} fill="url(#g1)" animationDuration={500} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="card" style={{ padding: '22px 20px 18px' }}>
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>Realized PnL</div>
                      <div className={monthPnl >= 0 ? 'pos' : 'neg'} style={{ fontSize: 12.5, fontWeight: 500, marginTop: 3 }}>{signed(monthPnl)} {cur}<span style={{ color: 'var(--line2)', margin: '0 8px' }}>|</span>{pctS(monthPct)}</div>
                    </div>
                    <div className="row">
                      <button className="btn sm" style={{ width: 28, padding: 0 }} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={14} /></button>
                      <span style={{ fontSize: 13, fontWeight: 500, minWidth: 110, textAlign: 'center' }}>{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span>
                      <button className="btn sm" style={{ width: 28, padding: 0 }} disabled={month.getMonth() === END.getMonth() && month.getFullYear() === END.getFullYear()} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={14} /></button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr) 1.1fr', gap: 5, marginTop: 16, fontSize: 11 }}>
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Week'].map((d) => <div key={d} className="help" style={{ padding: '0 4px 4px' }}>{d}</div>)}
                    {weeks.map((w, wi) => {
                      const wDays = w.filter((d) => d <= END && d.getMonth() === month.getMonth());
                      const wk = wDays.reduce((a, d) => a + (byDay.get(d.toDateString())?.pnl ?? 0), 0);
                      const wkPct = wDays.length ? (wk / startOf(wDays[0])) * 100 : 0;
                      return [
                        ...w.map((d) => {
                          const inM = d.getMonth() === month.getMonth();
                          const v = d <= END && inM ? byDay.get(d.toDateString())?.pnl ?? 0 : 0;
                          const pct = (v / startOf(d)) * 100;
                          const k = d.toDateString();
                          const isToday = sameDay(d, END);
                          return (
                            <button key={k} onClick={() => v && setDateF(dayPicked === k ? { kind: 'all' } : { kind: 'day', day: k })} style={{ height: 62, borderRadius: 6, border: dayPicked === k ? '1.5px solid var(--text)' : '1px solid var(--line)', boxShadow: dayPicked === k ? '0 4px 10px rgba(55,73,79,.05), 0 18px 18px rgba(55,73,79,.04), 0 40px 24px rgba(55,73,79,.03)' : 'none', position: 'relative', zIndex: dayPicked === k ? 1 : 0, background: !inM ? 'var(--c-ffffff)' : v > 0 ? 'var(--c-eaf6ef)' : v < 0 ? 'var(--c-fbeded)' : 'var(--soft)', textAlign: 'left', padding: '4px 5px', opacity: inM ? 1 : 0.45, cursor: v ? 'pointer' : 'default' }}>
                              {isToday ? <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--c-ffffff)', background: v > 0 ? 'var(--c-1f7a45)' : v < 0 ? 'var(--c-b42318)' : 'var(--c-0f1214)', width: 18, height: 18, borderRadius: 9, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', margin: '-1px 0 -1px -3px' }} title="Today">{d.getDate()}</div> : <div style={{ fontSize: 10.5, color: 'var(--text2)' }}>{d.getDate()}</div>}
                              {v !== 0 && <><div className={v > 0 ? 'pos' : 'neg'} style={{ fontWeight: 500, fontSize: 11 }}>{signed(v, 0)}</div><div className={v > 0 ? 'pos' : 'neg'} style={{ fontSize: 9.5 }}>{pctS(pct)}</div></>}
                            </button>
                          );
                        }),
                        <div key={`w${wi}`} style={{ height: 62, borderRadius: 6, background: 'var(--soft2)', padding: '4px 6px' }}>
                          <div style={{ fontSize: 10.5, color: 'var(--text2)' }}>W{isoWeek(w[0])}</div>
                          {wk !== 0 && <><div className={wk > 0 ? 'pos' : 'neg'} style={{ fontWeight: 500, fontSize: 11 }}>{signed(wk, 0)}</div><div className={wk > 0 ? 'pos' : 'neg'} style={{ fontSize: 9.5 }}>{pctS(wkPct)}</div></>}
                        </div>,
                      ];
                    })}
                  </div>
                </div>
              </div>

              <div className="card" style={{ padding: '22px 16px 16px' }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
                <div className="row" style={{ justifyContent: 'space-between', padding: '0 8px 16px', alignItems: 'flex-start' }}>
                  <div className="row" style={{ gap: 12, minHeight: 40 }}>
                    <div style={{ fontWeight: 700, fontSize: 17 }}>Trades</div>
                    {fresh > 0 && <button className="new-pill" onClick={() => { setSeen(live.length); setPage(0); setOpenRow(null); }}><ArrowUp size={14} strokeWidth={1.5} />Show {fresh} new</button>}
                  </div>
                  <div className="row trade-filters" style={{ gap: 10 }}>
                    <DateFilter v={dateF} set={setDateF} />
                    <SymbolFilter v={symF} set={setSymF} />
                    <OriginFilter v={originF} set={setOriginF} />
                  </div>
                </div>
                <table className="tbl trades">
                  <thead><tr><th style={{ width: '13%' }}>TIME</th><th style={{ width: '13%' }}>SYMBOL</th><th style={{ width: '17%' }}>TRADE</th><th style={{ width: '13%' }}>ORIGIN</th><th>EXECUTION</th><th style={{ textAlign: 'right' }}>NET PNL</th></tr></thead>
                  <tbody>
                    {shown.map((t) => {
                      const isOpen = openRow === t.id;
                      return [
                        <tr key={t.id} className={`row-click${isOpen ? ' open' : ''}`} tabIndex={0} aria-expanded={isOpen}
                          onClick={(e) => { if ((e.target as HTMLElement).closest('a, input, select')) return; setOpenRow(isOpen ? null : t.id); }}
                          onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpenRow(isOpen ? null : t.id); } }}>
                          <td className="td-date">{t.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{!sameDay(t.at, new Date()) && <small>{fmtD(t.at)}</small>}</td>
                          <td style={{ fontWeight: 500 }}>{t.sym}</td>
                          <td><span className={`trade-tag ${t.dir === 'Buy' ? 'buy' : t.dir === 'Sell' ? 'sell' : 'other'}`}>{t.order}</span></td>
                          <td><OriginIcon t={t} /></td>
                          <td><button className={`exec ${t.exec.toLowerCase()}${isOpen ? ' on' : ''}`} tabIndex={-1} aria-hidden><span className="d" />{t.exec}{isOpen ? <ChevronUp size={13} strokeWidth={1.5} /> : <ChevronDown size={13} strokeWidth={1.5} />}</button></td>
                          <td style={{ textAlign: 'right', fontWeight: t.pnl === null ? 400 : 500 }} className={t.pnl === null ? '' : t.pnl > 0 ? 'pos' : t.pnl < 0 ? 'neg' : ''}><span className="pnl-cell">{t.pnl === null ? <span style={{ color: 'var(--hint)' }}>-</span> : `${signed(t.pnl)} ${cur}`}<span className="only-compact row-chev">{isOpen ? <ChevronUp size={16} strokeWidth={1} /> : <ChevronDown size={16} strokeWidth={1} />}</span></span></td>
                        </tr>,
                        isOpen && <tr key={`${t.id}-d`} className="detail"><td colSpan={6}><Detail t={t} close={() => setOpenRow(null)} /></td></tr>,
                      ];
                    })}
                    {!shown.length && <tr><td colSpan={6} className="help" style={{ textAlign: 'center', padding: 30 }}>No trades match these filters.</td></tr>}
                  </tbody>
                </table>
                <div className="row" style={{ justifyContent: 'space-between', padding: '14px 8px 0' }}>
                  <span className="help" style={{ fontSize: 13 }}>{rows.length ? `${page * PAGE + 1}-${Math.min(rows.length, page * PAGE + PAGE)} of ${rows.length}` : '0 of 0'}</span>
                  <div className="row" style={{ gap: 12 }}>
                    <button className="btn" disabled={page === 0} onClick={() => { setPage(page - 1); setOpenRow(null); }}><ChevronLeft size={14} />Previous</button>
                    <span style={{ fontSize: 13, fontWeight: 500 }}>Page {page + 1}</span>
                    <button className="btn" disabled={page >= pages - 1} onClick={() => { setPage(page + 1); setOpenRow(null); }}>Next<ChevronRight size={14} /></button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
        <Toasts />
        {syncFail && acc && (
          <div className="toasts" style={{ top: 24 }}>
            <div className="toast warning" role="status">
              <RefreshCwOff size={18} strokeWidth={1.5} style={{ color: 'var(--amber)', flexShrink: 0, marginTop: 1 }} />
              <div style={{ flex: 1 }}>
                <div className="t">Couldn't sync {acc.name}</div>
                <div className="d">Showing data from {syncFail.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}. Cuetick keeps retrying on its own.</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/** Only the icon: the name shows on hover, except for External, which has none */
function OriginIcon({ t }: { t: Trade }) {
  const I = TYPE_ICON[t.otype];
  return <span className="or-ic" role="img" aria-label={t.otype === 'External' ? 'External' : `${t.otype}: ${t.oname}`} data-tip={t.otype === 'External' ? undefined : t.oname}><I size={18} strokeWidth={1} /></span>;
}

function Detail({ t, close }: { t: Trade; close: () => void }) {
  const s = useApp(); const I = TYPE_ICON[t.otype];
  const fields: [string, string][] = [];
  if (t.entry) {
    fields.push(['Volume', `${t.vol.toFixed(2)} lots`], [`Entry · ${t.entry.t}`, fmtPx(t.entry.p)]);
    fields.push([t.exit ? `Exit · ${t.exit.t}` : 'Exit', t.exit ? fmtPx(t.exit.p) : '-'], ['TP', t.tp ? fmtPx(t.tp) : '-'], ['SL', t.sl ? fmtPx(t.sl) : '-']);
  }
  // Wraps instead of overflowing: fields share the width in a grid, the note and the ticket go on their own line when
  // there is no room. Trade, Origin and Execution show here when the table hides their columns (tablet and phone).
  return (
    <div className="trade-detail">
      <div className={`td-fields${fields.length ? '' : ' mx'}`}>
        <div className="mx ph"><div className="help">Trade</div><span className={`trade-tag ${t.dir === 'Buy' ? 'buy' : t.dir === 'Sell' ? 'sell' : 'other'}`}>{t.order}</span></div>
        <div className="mx"><div className="help">Origin</div><span className="or-nm"><I size={16} strokeWidth={1} />{t.oname}</span></div>
        <div className="mx"><div className="help">Execution</div><button className={`exec on ${t.exec.toLowerCase()}`} onClick={close}><span className="d" />{t.exec}<ChevronUp size={13} strokeWidth={1.5} /></button></div>
        {fields.map(([l, v]) => <div key={l}><div className="help" style={{ fontSize: 12 }}>{l}</div><div style={{ fontSize: 14, fontWeight: 500, color: v === '-' ? 'var(--hint)' : undefined, marginTop: 4 }}>{v}</div></div>)}
      </div>
      {(t.note || t.exec === 'Pending' || t.ticket) && (
        <div className="td-foot">
          {t.note && <div style={{ fontSize: 14, color: 'var(--text)' }}>{t.note}</div>}
          {t.exec === 'Pending' && <div className="help" style={{ fontSize: 13 }}>Waiting for the broker to confirm.</div>}
          <div className="sp" />
          {t.ticket && <button className="btn" style={{ fontWeight: 400 }} onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(String(t.ticket)); s.toast({ tone: 'success', title: 'Ticket copied', detail: String(t.ticket) }); }}><span className="help" style={{ fontSize: 13 }}>Ticket</span>{t.ticket}<Copy size={14} strokeWidth={1} /></button>}
        </div>
      )}
    </div>
  );
}

function FilterBtn({ icon: I, label, active, open, onClick, width }: { icon: typeof Tag; label: string; active: boolean; open: boolean; onClick: () => void; width: number }) {
  return <button className="btn" style={{ width, height: 40, justifyContent: 'flex-start', fontWeight: 400, fontSize: 14, borderColor: active || open ? 'var(--text)' : undefined }} onClick={onClick}><I size={16} strokeWidth={1} /><span style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span><ChevronDown size={16} strokeWidth={1} /></button>;
}

function DateFilter({ v, set }: { v: DateF; set: (x: DateF) => void }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null); useOutside(ref, () => setOpen(false));
  const label = v.kind === 'all' ? 'All dates' : v.kind === 'last' ? v.label : new Date(v.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const opts: DateF[] = [{ kind: 'all' }, { kind: 'last', days: 1, label: 'Last 24 hours' }, { kind: 'last', days: 7, label: 'Last 7 days' }, { kind: 'last', days: 30, label: 'Last 30 days' }, { kind: 'last', days: 90, label: 'Last 90 days' }];
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <FilterBtn icon={CalendarDays} label={label} active={v.kind !== 'all'} open={open} onClick={() => setOpen(!open)} width={170} />
      {open && <div className="menu" style={{ top: 46, right: 0, width: 240 }}>
        {opts.map((o) => { const l = o.kind === 'all' ? 'All dates' : o.kind === 'last' ? o.label : ''; const on = label === l; return <button key={l} style={{ background: on ? 'var(--soft2)' : undefined, fontWeight: on ? 500 : 400 }} onClick={() => { set(o); setOpen(false); }}><span style={{ flex: 1 }}>{l}</span>{on && <Check size={15} strokeWidth={1.5} />}</button>; })}
        {v.kind === 'day' && <button onClick={() => { set({ kind: 'all' }); setOpen(false); }}><X size={14} strokeWidth={1} />Clear {label}</button>}
        <div className="help" style={{ padding: '6px 10px' }}>Tip: pick a day in the Realized PnL calendar.</div>
      </div>}
    </div>
  );
}

function SymbolFilter({ v, set }: { v: string | null; set: (x: string | null) => void }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const ref = useRef<HTMLDivElement>(null); useOutside(ref, () => setOpen(false));
  const list = SYMS.map(([x]) => x).filter((x) => x.toLowerCase().includes(q.toLowerCase()));
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <FilterBtn icon={Tag} label={v ?? 'All symbols'} active={!!v} open={open} onClick={() => setOpen(!open)} width={170} />
      {open && <div className="menu" style={{ top: 46, right: 0, width: 280 }}>
        <div className="row" style={{ border: '1px solid var(--line2)', borderRadius: 8, padding: '0 10px', margin: '2px 2px 6px' }}><Search size={15} strokeWidth={1} /><input className="input" style={{ border: 0, height: 36, padding: '0 4px' }} placeholder="Search symbols" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
        {!q && <button style={{ background: !v ? 'var(--soft2)' : undefined, fontWeight: !v ? 500 : 400 }} onClick={() => { set(null); setOpen(false); }}><Tag size={15} strokeWidth={!v ? 1.5 : 1} /><span style={{ flex: 1 }}>All symbols</span>{!v && <Check size={15} strokeWidth={1.5} />}</button>}
        {list.map((x) => <button key={x} style={{ background: v === x ? 'var(--soft2)' : undefined, fontWeight: v === x ? 500 : 400 }} onClick={() => { set(x); setOpen(false); setQ(''); }}><span style={{ flex: 1 }}>{x}</span>{v === x && <Check size={15} strokeWidth={1.5} />}</button>)}
        {!list.length && <div className="help" style={{ padding: '8px 10px' }}>No symbols match.</div>}
      </div>}
    </div>
  );
}

const TYPE_ICON: Record<Origin, typeof Bot> = { Bot, Signal: Radio, 'Trade Station': Monitor, External: SquareArrowOutUpRight };
const TYPE_ALL: Record<Origin, string> = { Bot: 'Bots', Signal: 'Signals', 'Trade Station': 'Trade Stations', External: 'External' };

function OriginFilter({ v, set }: { v: OriginF; set: (x: OriginF) => void }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [exp, setExp] = useState<OriginType | null>(null);
  const ref = useRef<HTMLDivElement>(null); useOutside(ref, () => setOpen(false));
  const label = v.kind === 'all' ? 'All origins' : v.kind === 'type' ? TYPE_ALL[v.t] : `${v.t} · ${v.name}`;
  const pick = (x: OriginF) => { set(x); setOpen(false); setQ(''); };
  const hits = q ? (Object.keys(ORIGINS) as OriginType[]).flatMap((t) => ORIGINS[t].filter((n) => n.toLowerCase().includes(q.toLowerCase())).map((n) => ({ t, n }))) : []; const extHit = !!q && 'external'.includes(q.toLowerCase());
  const extOn = v.kind === 'type' && v.t === 'External';
  const external = <button style={{ background: extOn ? 'var(--soft2)' : undefined, fontWeight: 500 }} onClick={() => pick({ kind: 'type', t: 'External' })}><SquareArrowOutUpRight size={15} strokeWidth={extOn ? 1.5 : 1} /><span style={{ flex: 1 }}>External</span>{extOn && <Check size={15} strokeWidth={1.5} />}</button>;
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <FilterBtn icon={ListFilter} label={label} active={v.kind !== 'all'} open={open} onClick={() => setOpen(!open)} width={230} />
      {open && <div className="menu" style={{ top: 46, right: 0, width: 300 }}>
        <div className="row" style={{ border: '1px solid var(--line2)', borderRadius: 8, padding: '0 10px', margin: '2px 2px 6px' }}><Search size={15} strokeWidth={1} /><input className="input" style={{ border: 0, height: 36, padding: '0 4px' }} placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
        {q ? (hits.length || extHit ? <>{hits.map(({ t, n }) => { const I = TYPE_ICON[t]; return <button key={t + n} onClick={() => pick({ kind: 'one', t, name: n })}><I size={15} strokeWidth={1} /><span style={{ flex: 1 }}>{n}</span><span className="help">{t}</span></button>; })}{extHit && external}</> : <div className="help" style={{ padding: '8px 10px' }}>No origins match.</div>) : (
          <>
            <button style={{ background: v.kind === 'all' ? 'var(--soft2)' : undefined, fontWeight: v.kind === 'all' ? 500 : 400 }} onClick={() => pick({ kind: 'all' })}><Layers size={15} strokeWidth={v.kind === 'all' ? 1.5 : 1} /><span style={{ flex: 1 }}>All origins</span>{v.kind === 'all' && <Check size={15} strokeWidth={1.5} />}</button>
            {(Object.keys(ORIGINS) as OriginType[]).map((t) => {
              const I = TYPE_ICON[t]; const on = v.kind === 'type' && v.t === t;
              return (
                <div key={t}>
                  <div className="mi" style={{ background: on ? 'var(--soft2)' : undefined }}>
                    <button style={{ padding: 0, flex: 1, fontWeight: 500 }} onClick={() => pick({ kind: 'type', t })}><I size={15} strokeWidth={1} />{TYPE_ALL[t]}</button>
                    {on && <Check size={15} strokeWidth={1.5} />}
                    <span className="help">{ORIGINS[t].length}</span>
                    <button style={{ width: 24, padding: 0, justifyContent: 'center' }} onClick={() => setExp(exp === t ? null : t)} aria-label="Show names">{exp === t ? <ChevronUp size={15} strokeWidth={1} /> : <ChevronDown size={15} strokeWidth={1} />}</button>
                  </div>
                  {exp === t && <div style={{ maxHeight: 5 * 34, overflow: 'auto', marginLeft: 18, borderLeft: '1px solid var(--line)', paddingLeft: 6 }}>
                    {ORIGINS[t].map((n) => { const sel = v.kind === 'one' && v.t === t && v.name === n; return <button key={n} style={{ height: 34, background: sel ? 'var(--soft2)' : undefined, fontWeight: sel ? 500 : 400 }} onClick={() => pick({ kind: 'one', t, name: n })}><span style={{ flex: 1 }}>{n}</span>{sel && <Check size={15} strokeWidth={1.5} />}</button>; })}
                  </div>}
                </div>
              );
            })}
            {external}
          </>
        )}
      </div>}
    </div>
  );
}

function Kpi({ l, v, u, s, tone, vt, tip, tipRight }: { l: string; v: string; u?: string; s?: string; tone?: 'pos' | 'neg'; vt?: 'pos' | 'neg'; tip?: React.ReactNode; tipRight?: boolean }) {
  return (
    <div className="card" style={{ padding: '18px 18px 16px', minHeight: 116 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><span style={{ fontSize: 13, color: 'var(--text2)' }}>{l}</span>{tip && <Tip align={tipRight ? 'right' : 'left'}>{tip}</Tip>}</div>
      <div className={vt} style={{ fontSize: 24, fontWeight: 500, margin: '8px 0 6px', letterSpacing: '-0.01em' }}>{v} {u && <span style={{ fontSize: 12, color: 'var(--text2)' }}>{u}</span>}</div>
      {s && <div className={tone} style={{ fontSize: 11.5, color: tone ? undefined : 'var(--muted)' }}>{s}</div>}
    </div>
  );
}
