import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../store/app';
import { autoState, reachedAccounts } from '../store/logic';
import { runs, schedule, wallNow } from '../store/rules';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY = 86_400_000;

// Overlapping blocks share the day side by side, as in Google Calendar: blocks that overlap (directly or through
// another block) form a cluster; each takes the first free column, all in a cluster get the same width, and a block
// stretches right over the columns that stay free for its whole time.
type Slot = { col: number; span: number; cols: number };
export function layoutDay<T>(items: T[], range: (x: T) => [number, number]): Map<T, Slot> {
  const out = new Map<T, Slot>();
  const sorted = [...items].sort((a, b) => range(a)[0] - range(b)[0] || range(b)[1] - range(a)[1]);
  let cluster: { it: T; col: number }[] = [];
  let colsEnd: number[] = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    const cols = colsEnd.length;
    cluster.forEach(({ it, col }) => {
      const [s0, e0] = range(it);
      let span = 1;
      for (let c = col + 1; c < cols; c++) {
        const busy = cluster.some((o) => o.col === c && range(o.it)[0] < e0 && range(o.it)[1] > s0);
        if (busy) break; span++;
      }
      out.set(it, { col, span, cols });
    });
    cluster = []; colsEnd = []; clusterEnd = -Infinity;
  };
  sorted.forEach((it) => {
    const [st, en] = range(it);
    if (st >= clusterEnd) flush();
    let col = colsEnd.findIndex((e) => e <= st);
    if (col < 0) { col = colsEnd.length; colsEnd.push(en); } else colsEnd[col] = en;
    cluster.push({ it, col });
    clusterEnd = Math.max(clusterEnd, en);
  });
  flush();
  return out;
}

export function CalendarDock() {
  const s = useApp();
  const cfg = s.mode === 'edition' ? s.draft : s.applied;
  const cals = cfg.automations.filter((a) => a.kind === 'calendar');
  const [showDisabled, setShowDisabled] = useState(false);
  const [onlyCal, setOnlyCal] = useState<string>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const now = wallNow(s.settings.tz);
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  // one block per day: a window that crosses midnight is split
  const items = cals.filter((c) => onlyCal === 'all' || c.id === onlyCal).flatMap((c) => (c.rules ?? []).filter((r) => showDisabled || (r.enabled && autoState(cfg, s.runtime, c.id) === 'enabled')).flatMap((r) => runs(r, monday, new Date(monday.getTime() + 7 * DAY - 1)).flatMap((x) => DAYS.flatMap((d, i) => {
    const day = new Date(monday); day.setDate(day.getDate() + i); const min = (t: Date) => (t.getTime() - day.getTime()) / 60_000;
    const st = Math.max(min(x.start), 6 * 60), en = Math.min(r.timing === 'at' ? min(x.end) + 10 : min(x.end), 23 * 60);
    return en > st ? [{ c, r, d, st, en }] : [];
  }))));
  const sel = items.find((i) => `${i.c.id}-${i.r.id}-${i.d}` === picked);
  const H0 = 6 * 60, H1 = 23 * 60;
  // Blocks are at least 18 px tall, so a short rule takes more time on screen than it lasts: overlap uses what is drawn.
  const colRef = useRef<HTMLDivElement>(null);
  const [colH, setColH] = useState(180);
  useLayoutEffect(() => {
    const el = colRef.current; if (!el) return;
    const ro = new ResizeObserver(() => setColH(el.clientHeight || 180)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const minDur = (18 / Math.max(colH, 1)) * (H1 - H0);
  const span = (x: { st: number; en: number }): [number, number] => [x.st, Math.max(x.en, x.st + minDur)];
  return (
    <div className="cal-dock">
      <div className="row" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
        <b style={{ fontSize: 14 }}>Calendar preview</b>
        <span className="help">This week · times in {s.settings.tz}</span>
        <div style={{ flex: 1 }} />
        <select className="input" style={{ width: 200, height: 30 }} value={onlyCal} onChange={(e) => setOnlyCal(e.target.value)}>
          <option value="all">All calendars</option>{cals.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="row help" style={{ fontSize: 12.5 }}><button className={`switch${showDisabled ? ' on' : ''}`} onClick={() => setShowDisabled(!showDisabled)} />Show disabled rules</label>
        <button className="icon-btn" onClick={() => s.setCalendarOpen(false)}><X size={16} strokeWidth={1} /></button>
      </div>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '70px repeat(7, 1fr)', padding: '8px 16px 12px', gap: 4, overflow: 'auto' }}>
          <div />
          {DAYS.map((d) => <div key={d} className="help" style={{ textAlign: 'center', fontWeight: 500, color: 'var(--text2)' }}>{d}</div>)}
          <div style={{ position: 'relative' }}>{[6, 9, 12, 15, 18, 21].map((h) => <div key={h} className="help" style={{ position: 'absolute', top: `${((h * 60 - H0) / (H1 - H0)) * 100}%`, fontSize: 11 }}>{String(h).padStart(2, '0')}:00</div>)}</div>
          {DAYS.map((d, di) => {
            const dayItems = items.filter((i) => i.d === d);
            const slots = layoutDay(dayItems, span);
            return (
            <div key={d} ref={di === 0 ? colRef : undefined} style={{ position: 'relative', background: 'var(--soft)', borderRadius: 8, minHeight: 180 }}>
              {dayItems.map((i) => {
                const { st, en } = i;
                const sl = slots.get(i)!;
                const pct = 100 / sl.cols;
                const flat = i.r.actions.some((x) => x.kind === 'Flatten');
                const all = i.r.actions.some((x) => x.kind === 'Block all trades');
                const k = `${i.c.id}-${i.r.id}-${i.d}`;
                return (
                  <button key={k} onClick={() => setPicked(k)} title={`${i.r.name} · ${i.c.name}`}
                    style={{ position: 'absolute', left: `calc(${sl.col * pct}% + ${sl.col ? 1 : 4}px)`, width: `calc(${sl.span * pct}% - ${(sl.col ? 1 : 4) + (sl.col + sl.span === sl.cols ? 4 : 2)}px)`, top: `${((st - H0) / (H1 - H0)) * 100}%`, height: `${Math.max(4, ((en - st) / (H1 - H0)) * 100)}%`, minHeight: 18, borderRadius: 6, border: picked === k ? '1.5px solid var(--text)' : '1px solid', borderColor: picked === k ? 'var(--text)' : all ? 'var(--red-l)' : 'var(--amber-l)', background: all ? 'var(--red-bg)' : 'var(--amber-bg)', fontSize: 10.5, textAlign: 'left', padding: '1px 5px', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', boxSizing: 'border-box', zIndex: picked === k ? 2 : 1, opacity: i.r.enabled ? 1 : 0.5 }}>
                    {flat && '⟂ '}{i.r.name}
                  </button>
                );
              })}
            </div>
            );
          })}
        </div>
        <div style={{ width: 260, borderLeft: '1px solid var(--line)', padding: 16, overflow: 'auto' }}>
          {sel ? (
            <>
              <div className="help">{sel.c.name}</div>
              <div style={{ fontWeight: 700, fontSize: 15, margin: '2px 0 8px' }}>{sel.r.name}</div>
              <div className="kv"><span>When</span><span>{schedule(sel.r).join(' ')}</span></div>
              <div className="kv"><span>Actions</span><span>{sel.r.actions.map((x) => x.kind).join(' → ')}</span></div>
              <div className="kv"><span>State</span><span>{sel.r.enabled ? 'Enabled' : 'Disabled'}</span></div>
              <div className="sec-title" style={{ marginTop: 12 }}>Reaches</div>
              {reachedAccounts(cfg, sel.c.id).map((a) => <div key={a.id} className="kv"><span>{a.name}</span><span>{a.groupId ? 'via group' : 'direct'}</span></div>)}
            </>
          ) : <p className="help">Select a block to see its rule and the accounts it reaches. Amber blocks new orders, red blocks all trades, ⟂ marks a Flatten.</p>}
        </div>
      </div>
    </div>
  );
}
