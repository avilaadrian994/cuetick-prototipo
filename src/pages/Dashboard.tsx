import { useMemo, useState, useRef, useEffect } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, CalendarDays, Wallet, Check } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Topbar } from '../shell/Topbar';
import { Toasts } from '../ui/Toasts';
import { useApp } from '../store/app';
import { money } from '../store/logic';

// deterministic pseudo-random
const rng = (seed: number) => () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
const seedOf = (s: string) => [...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100000;
const END = new Date(2026, 11, 11);
const DAY = 86400000;
const fmtD = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

type Trade = { sym: string; side: 'Buy' | 'Sell'; vol: number; opened: Date; closed: Date; op: number; cp: number; origin: string; pnl: number; acc: string };

function genAccount(id: string, start: number) {
  const r = rng(seedOf(id));
  const days: { d: Date; pnl: number; bal: number }[] = [];
  let bal = start;
  for (let i = 365; i >= 0; i--) {
    const d = new Date(END.getTime() - i * DAY);
    const wd = d.getDay();
    const pnl = wd === 0 || wd === 6 ? 0 : Math.round((r() - 0.42) * start * 0.012 * 100) / 100;
    bal += pnl;
    days.push({ d, pnl, bal: Math.round(bal * 100) / 100 });
  }
  const origins = ['Bot · XAU Replicator', 'Signal · TradingView alerts', 'Trade Station · Buy at NY open', 'Manual', 'Bot · Swing Bot'];
  const syms = [['XAUUSD', 2640], ['EURUSD', 1.08], ['NAS100', 21140], ['GBPUSD', 1.27], ['US30', 44120]] as const;
  const trades: Trade[] = [];
  days.filter((x) => x.pnl !== 0).forEach((x) => {
    const n = 1 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) {
      const [sym, px] = syms[Math.floor(r() * syms.length)];
      const side = r() > 0.5 ? 'Buy' : 'Sell';
      const opened = new Date(x.d.getTime() + (8 + r() * 6) * 3600000);
      const pnl = Math.round((x.pnl / n) * 100) / 100;
      const mv = (pnl / 1000) * (px as number) * 0.002;
      trades.push({ sym, side, vol: Math.round((0.3 + r() * 1.7) * 10) / 10, opened, closed: new Date(opened.getTime() + (0.5 + r() * 5) * 3600000), op: px as number, cp: (px as number) + (side === 'Buy' ? mv : -mv), origin: origins[Math.floor(r() * origins.length)], pnl, acc: id });
    }
  });
  return { days, trades: trades.reverse() };
}

const isoWeek = (d: Date) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t.getTime() - y0.getTime()) / DAY + 1) / 7); };

const PERIODS = { '7D': 7, '30D': 30, '90D': 90, YTD: 345, All: 366 } as const;

export default function Dashboard() {
  const s = useApp();
  const accounts = s.applied.accounts;
  const [sel, setSel] = useState<string[]>(['live-main']);
  const [period, setPeriod] = useState<keyof typeof PERIODS>('30D');
  const [pickOpen, setPickOpen] = useState(false);
  const [month, setMonth] = useState(new Date(2026, 11, 1));
  const [day, setDay] = useState<string | null>(null);
  const [origin, setOrigin] = useState('All origins');
  const [shown, setShown] = useState(8);
  const pickRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => pickRef.current && !pickRef.current.contains(e.target as Node) && setPickOpen(false); window.addEventListener('mousedown', h); return () => window.removeEventListener('mousedown', h); }, []);

  const data = useMemo(() => sel.map((id) => { const a = accounts.find((x) => x.id === id)!; return { a, ...genAccount(id, a.balance - 4000) }; }), [sel, accounts]);
  const n = PERIODS[period];
  const from = new Date(END.getTime() - (n - 1) * DAY);
  const series = useMemo(() => {
    const out: { d: string; t: number; bal: number }[] = [];
    for (let i = 0; i < n; i++) {
      const dt = new Date(from.getTime() + i * DAY);
      const bal = data.reduce((acc, x) => acc + (x.days[x.days.length - n + i]?.bal ?? 0), 0);
      out.push({ d: fmtD(dt), t: dt.getTime(), bal: Math.round(bal * 100) / 100 });
    }
    return out;
  }, [data, n]);
  const allTrades = data.flatMap((x) => x.trades).filter((t) => t.closed >= from).sort((a, b) => b.closed.getTime() - a.closed.getTime());
  const trades = allTrades.filter((t) => (origin === 'All origins' || t.origin.startsWith(origin)) && (!day || t.closed.toDateString() === day));
  const connected = sel.filter((id) => s.runtime.accounts[id] === 'connected').length;
  const bal = series.at(-1)?.bal ?? 0;
  const startBal = series[0]?.bal ?? 0;
  const eq = bal + sel.length * 456.5 / Math.max(1, sel.length);
  const wins = allTrades.filter((t) => t.pnl > 0); const loss = allTrades.filter((t) => t.pnl < 0);
  const gp = wins.reduce((a, t) => a + t.pnl, 0); const gl = Math.abs(loss.reduce((a, t) => a + t.pnl, 0));
  let peak = -Infinity, mdd = 0, mddPct = 0;
  series.forEach((p) => { peak = Math.max(peak, p.bal); if (peak - p.bal > mdd) { mdd = peak - p.bal; mddPct = (mdd / peak) * 100; } });
  const cur = accounts.find((a) => a.id === sel[0])?.currency ?? 'USD';
  const disconnectedOnly = connected === 0;

  // calendar
  const daily = new Map<string, number>();
  data.forEach((x) => x.days.forEach((y) => daily.set(y.d.toDateString(), (daily.get(y.d.toDateString()) ?? 0) + y.pnl)));
  const balAt = (d: Date) => data.reduce((a, x) => a + (x.days.find((y) => y.d.toDateString() === new Date(d.getTime() - DAY).toDateString())?.bal ?? x.a.balance), 0);
  const first = new Date(month); const offset = (first.getDay() + 6) % 7;
  const gridStart = new Date(first.getTime() - offset * DAY);
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => new Date(gridStart.getTime() + (w * 7 + i) * DAY)));
  const monthPnl = [...daily.entries()].filter(([k]) => new Date(k).getMonth() === month.getMonth() && new Date(k).getFullYear() === month.getFullYear() && new Date(k) <= END).reduce((a, [, v]) => a + v, 0);
  const label = sel.length === 1 ? accounts.find((a) => a.id === sel[0]) : null;

  return (
    <>
      <Topbar crumb="Dashboard" />
      <div className="content">
        <div className="page" style={{ maxWidth: 1500 }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
            <div ref={pickRef} style={{ position: 'relative' }}>
              <button className="card row" style={{ padding: '10px 14px', gap: 12, minWidth: 300, cursor: 'pointer', textAlign: 'left' }} onClick={() => setPickOpen(!pickOpen)}>
                <Wallet size={18} strokeWidth={1} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>{label ? label.name : `${sel.length} accounts`}</div>
                  <div className="help" style={{ fontSize: 11.5 }}>{label ? `${s.applied.groups.find((g) => g.id === label.groupId)?.name ?? 'No group'} · ${label.platform} · ${label.currency}` : sel.map((id) => accounts.find((a) => a.id === id)?.name).join(', ')}</div>
                </div>
                <span className={`pill-tag ${connected === sel.length ? 'green' : connected ? 'amber' : ''}`}>{connected === sel.length ? 'Connected' : connected ? `${connected} of ${sel.length} connected` : 'Disconnected'}</span>
                <ChevronDown size={16} strokeWidth={1} />
              </button>
              {pickOpen && (
                <div className="menu" style={{ top: 64, left: 0, width: 340 }}>
                  <div className="help" style={{ padding: '6px 10px' }}>Choose one or several accounts</div>
                  {accounts.map((a) => (
                    <button key={a.id} onClick={() => { setSel(sel.includes(a.id) ? (sel.length > 1 ? sel.filter((x) => x !== a.id) : sel) : [...sel, a.id]); setDay(null); setShown(8); }}>
                      <span style={{ width: 16, height: 16, borderRadius: 4, border: '1px solid var(--line2)', display: 'grid', placeItems: 'center', background: sel.includes(a.id) ? 'var(--text)' : '#fff' }}>{sel.includes(a.id) && <Check size={11} color="#fff" />}</span>
                      <span style={{ flex: 1 }}>{a.name}<div className="help" style={{ fontSize: 11 }}>{s.applied.groups.find((g) => g.id === a.groupId)?.name ?? 'No group'} · {a.platform}</div></span>
                      <span className={`dot ${s.runtime.accounts[a.id] === 'connected' ? 'green' : 'gray'}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="row" style={{ gap: 14 }}>
              <span className="help">{fmtD(from)} to {fmtD(END)} 2026 · Times in {s.settings.tz}</span>
              <div className="card row" style={{ padding: 4, gap: 2 }}>
                {(Object.keys(PERIODS) as (keyof typeof PERIODS)[]).map((p) => <button key={p} className={`tool btn ghost sm`} style={{ height: 32, background: period === p ? 'var(--cyan)' : undefined, fontWeight: period === p ? 700 : 500 }} onClick={() => { setPeriod(p); setShown(8); }}>{p}</button>)}
                <button className="btn ghost sm" style={{ height: 32 }} onClick={() => s.toast({ tone: 'info', title: 'Custom range', detail: 'Pick dates in the real app; the prototype uses the presets.' })}><CalendarDays size={14} strokeWidth={1} />Custom</button>
              </div>
            </div>
          </div>
          {disconnectedOnly && <div className="attn" style={{ marginBottom: 16 }}><span className="dot amber" style={{ marginTop: 5 }} /><div><div className="t">The selected account is disconnected</div><div className="help" style={{ color: 'var(--text2)' }}>Showing the last data received. Connect it from the Canvas to refresh.</div></div></div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 16, marginBottom: 16, opacity: disconnectedOnly ? 0.7 : 1 }}>
            <Kpi l="Balance" v={bal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} u={cur} s={`${bal - startBal >= 0 ? '+' : ''}${(bal - startBal).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${cur} in period`} tone={bal - startBal >= 0 ? 'pos' : 'neg'} />
            <Kpi l="Equity" v={eq.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} u={cur} s="Balance plus open positions" />
            <Kpi l="Open PnL" v={`+${(eq - bal).toFixed(2)}`} u={cur} s={`${3 * sel.length} open positions`} vt="pos" />
            <Kpi l="Win Rate" v={(allTrades.length ? (wins.length / allTrades.length) * 100 : 0).toFixed(1)} u="%" s={`${wins.length} of ${allTrades.length} closed trades`} />
            {gl > 0 ? <Kpi l="Profit Factor" v={(gp / gl).toFixed(2)} s="Gross profit / gross loss" /> : <Kpi l="Profit Factor" v="-" s="No losses in the period" />}
            <Kpi l="Max Drawdown" v={`−${mdd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} u={cur} s={`−${mddPct.toFixed(2)} % · balance`} vt="neg" tone="neg" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.45fr 1fr', gap: 16, marginBottom: 16 }}>
            <div className="card" style={{ padding: '22px 20px 12px' }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Balance Curve</div>
              <div className="help" style={{ marginBottom: 12 }}>Account balance by date. Deposits and withdrawals are included.</div>
              <ResponsiveContainer width="100%" height={330}>
                <AreaChart data={series} margin={{ left: 0, right: 10, top: 10 }}>
                  <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1C6E80" stopOpacity={0.16} /><stop offset="100%" stopColor="#1C6E80" stopOpacity={0.01} /></linearGradient></defs>
                  <CartesianGrid vertical={false} stroke="#EDF0F1" />
                  <XAxis dataKey="d" tick={{ fontSize: 11, fill: '#5E686D' }} tickLine={false} axisLine={false} minTickGap={40} />
                  <YAxis tick={{ fontSize: 11, fill: '#5E686D' }} tickLine={false} axisLine={false} domain={['auto', 'auto']} tickFormatter={(v) => `${(v / 1000).toFixed(1)}k`} width={48} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E6EAEB', boxShadow: '0 8px 24px rgba(55,73,79,.08)', fontSize: 12 }} formatter={(v) => [money(Number(v), cur, 2), 'Balance']} />
                  <Area type="linear" dataKey="bal" stroke="#1C6E80" strokeWidth={1.6} fill="url(#g1)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="card" style={{ padding: '22px 20px 18px' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>Realized PnL</div>
                  <div className="help">{month.toLocaleDateString('en-GB', { month: 'long' })}: <b className={monthPnl >= 0 ? 'pos' : 'neg'}>{monthPnl >= 0 ? '+' : ''}{monthPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {cur}</b></div>
                </div>
                <div className="row">
                  <button className="btn sm" style={{ width: 28, padding: 0 }} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={14} /></button>
                  <span style={{ fontSize: 13, fontWeight: 500, minWidth: 110, textAlign: 'center' }}>{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span>
                  <button className="btn sm" style={{ width: 28, padding: 0 }} disabled={month.getMonth() === 11 && month.getFullYear() === 2026} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={14} /></button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr) 1.1fr', gap: 5, marginTop: 16, fontSize: 11 }}>
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Week'].map((d) => <div key={d} className="help" style={{ padding: '0 4px 4px' }}>{d}</div>)}
                {weeks.map((w, wi) => {
                  const wk = w.filter((d) => d <= END).reduce((a, d) => a + (daily.get(d.toDateString()) ?? 0), 0);
                  return [
                    ...w.map((d) => {
                      const v = d <= END ? daily.get(d.toDateString()) ?? 0 : 0;
                      const inM = d.getMonth() === month.getMonth();
                      const pct = (v / Math.max(1, balAt(d))) * 100;
                      const k = d.toDateString();
                      return (
                        <button key={k} onClick={() => v && setDay(day === k ? null : k)} style={{ height: 58, borderRadius: 6, border: day === k ? '1.5px solid var(--text)' : '1px solid var(--line)', background: !inM ? '#fff' : v > 0 ? '#EAF6EF' : v < 0 ? '#FBEDED' : 'var(--soft)', textAlign: 'left', padding: '4px 5px', opacity: inM ? 1 : 0.45, cursor: v ? 'pointer' : 'default' }}>
                          <div style={{ fontSize: 10.5, color: 'var(--text2)' }}>{d.getDate()}</div>
                          {v !== 0 && inM && <><div className={v > 0 ? 'pos' : 'neg'} style={{ fontWeight: 500, fontSize: 11 }}>{v > 0 ? '+' : ''}{v.toFixed(0)}</div><div className={v > 0 ? 'pos' : 'neg'} style={{ fontSize: 9.5 }}>{pct.toFixed(2)} %</div></>}
                        </button>
                      );
                    }),
                    <div key={`w${wi}`} style={{ height: 58, borderRadius: 6, background: 'var(--soft2)', padding: '4px 6px' }}>
                      <div style={{ fontSize: 10.5, color: 'var(--text2)' }}>W{isoWeek(w[0])}</div>
                      {wk !== 0 && <div className={wk > 0 ? 'pos' : 'neg'} style={{ fontWeight: 500, fontSize: 11 }}>{wk > 0 ? '+' : ''}{wk.toFixed(0)}</div>}
                    </div>,
                  ];
                })}
              </div>
            </div>
          </div>
          <div className="card" style={{ padding: '22px 12px 16px' }}>
            <div className="row" style={{ justifyContent: 'space-between', padding: '0 8px 14px' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Executed trades</div>
                <div className="help">{day ? <>Trades closed on {new Date(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · <button className="lnk" style={{ border: 0, background: 'none', color: 'var(--cyan-d)', padding: 0, textDecoration: 'underline' }} onClick={() => setDay(null)}>show the whole period</button></> : `${allTrades.length} closed trades in the period, newest first. Includes trades made outside CueTick.`}</div>
              </div>
              <select className="input" style={{ width: 170, height: 34 }} value={origin} onChange={(e) => setOrigin(e.target.value)}>{['All origins', 'Bot', 'Signal', 'Trade Station', 'Manual'].map((o) => <option key={o}>{o}</option>)}</select>
            </div>
            <table className="tbl">
              <thead><tr>{['SYMBOL', 'SIDE', 'VOLUME (LOTS)', 'OPENED', 'CLOSED', 'OPEN PRICE', 'CLOSE PRICE', 'ORIGIN', ...(sel.length > 1 ? ['ACCOUNT'] : [])].map((h) => <th key={h}>{h}</th>)}<th style={{ textAlign: 'right' }}>NET PNL</th></tr></thead>
              <tbody>
                {trades.slice(0, shown).map((t, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 500 }}>{t.sym}</td><td><span className={t.side === 'Buy' ? 'tag-buy' : 'tag-sell'}>{t.side}</span></td><td>{t.vol.toFixed(2)}</td>
                    <td>{t.opened.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                    <td>{t.closed.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                    <td>{t.op.toLocaleString('en-US', { maximumFractionDigits: t.op < 10 ? 4 : 1 })}</td><td>{t.cp.toLocaleString('en-US', { maximumFractionDigits: t.cp < 10 ? 4 : 1 })}</td>
                    <td>{t.origin}</td>{sel.length > 1 && <td>{t.acc}</td>}
                    <td style={{ textAlign: 'right', fontWeight: 500 }} className={t.pnl >= 0 ? 'pos' : 'neg'}>{t.pnl >= 0 ? '+' : '−'}{Math.abs(t.pnl).toFixed(2)} {cur}</td>
                  </tr>
                ))}
                {!trades.length && <tr><td colSpan={10} className="help" style={{ textAlign: 'center', padding: 30 }}>No trades match.</td></tr>}
              </tbody>
            </table>
            <div className="row" style={{ justifyContent: 'space-between', padding: '14px 8px 0' }}>
              <span className="help">Showing {Math.min(shown, trades.length)} of {trades.length}</span>
              {shown < trades.length && <button className="btn" onClick={() => setShown(shown + 10)}>Load more</button>}
            </div>
          </div>
        </div>
        <Toasts />
      </div>
    </>
  );
}

function Kpi({ l, v, u, s, tone, vt }: { l: string; v: string; u?: string; s: string; tone?: 'pos' | 'neg'; vt?: 'pos' | 'neg' }) {
  return (
    <div className="card" style={{ padding: '18px 18px 16px' }}>
      <div style={{ fontSize: 13, color: 'var(--text2)' }}>{l}</div>
      <div className={vt} style={{ fontSize: 24, fontWeight: 500, margin: '8px 0 6px', letterSpacing: '-0.01em' }}>{v} {u && <span style={{ fontSize: 12, color: 'var(--text2)' }}>{u}</span>}</div>
      <div className={tone} style={{ fontSize: 11.5, color: tone ? undefined : 'var(--muted)' }}>{s}</div>
    </div>
  );
}
