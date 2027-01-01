import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../store/app';
import { autoState, diff, reachedAccounts } from '../store/logic';
import { WEEK, dated, hm, iso, ruleState, runs, symbolsText, wallNow, wd } from '../store/rules';
import type { Run } from '../store/rules';
import type { Automation, CalendarRule, Config } from '../data/types';
import { targetRows } from './parts';
import { Dash } from '../ui/Dash';

/* Calendar preview (R99 to R103): what the calendar rules will do, by week or by day. It only shows; rules are edited in their calendar. */

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HUES = 5;
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monday = (d: Date) => plus(d, -((d.getDay() + 6) % 7));
const dayText = (d: Date) => `${wd(d)}, ${MON[d.getMonth()]} ${d.getDate()}`;
function weekText(a: Date) {
  const b = plus(a, 6);
  return `${MON[a.getMonth()]} ${a.getDate()}${a.getMonth() === b.getMonth() ? '-' : ` - ${MON[b.getMonth()]} `}${b.getDate()}`;
}

/** One time a rule runs. */
interface Occ { key: string; cal: Automation; rule: CalendarRule; run: Run; hue: number; /** The rule or its calendar is disabled */ off: boolean; calOff: boolean }

/** Does the calendar affect the element? A link to a group counts even while the group is empty. */
function affects(cfg: Config, cal: Automation, id: string): boolean {
  if (cal.id === id) return true;
  if (cfg.groups.some((g) => g.id === id)) return cfg.links.some((l) => l.source === cal.id && (l.target === `g:${id}` || cfg.accounts.some((a) => a.groupId === id && l.target === `a:${a.id}`)));
  const mine = reachedAccounts(cfg, cal.id).map((a) => a.id);
  if (cfg.accounts.some((a) => a.id === id)) return mine.includes(id);
  const x = cfg.automations.find((a) => a.id === id);
  return !!x && x.kind !== 'calendar' && reachedAccounts(cfg, id).some((a) => mine.includes(a.id));
}

export function CalendarDock() {
  const s = useApp();
  const cfg = s.mode === 'edition' ? s.draft : s.applied;
  const now = wallNow(s.settings.tz);
  const today = iso(now);
  const [view, setView] = useState<'week' | 'day'>('week');
  const [day, setDay] = useState(() => plus(now, 0));
  const [picked, setPicked] = useState<string | null>(null);
  const [pop, setPop] = useState<'date' | 'filters' | null>(null);
  const [f, setF] = useState({ cal: 'all', group: 'all', account: 'all', symbol: 'all', disabled: false });
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1200);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!pop) return;
    const down = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.('.cd-pop, [data-pop]')) setPop(null); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setPop(null); } };
    document.addEventListener('pointerdown', down, true); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key, true); };
  }, [pop]);
  const compact = w < 900, list = w < 600;

  // A filter whose element was removed no longer counts.
  const group = cfg.groups.some((g) => g.id === f.group) ? f.group : 'all';
  const account = cfg.accounts.some((a) => a.id === f.account) ? f.account : 'all';
  const symbol = cfg.instruments.includes(f.symbol) ? f.symbol : 'all';
  const cals = cfg.automations.filter((a) => a.kind === 'calendar');
  const calId = cals.some((c) => c.id === f.cal) ? f.cal : 'all';
  const count = [group, account, symbol].filter((x) => x !== 'all').length + (f.disabled ? 1 : 0) + (compact && calId !== 'all' ? 1 : 0);
  const selId = s.selection?.kind === 'node' ? s.selection.id : null;
  const followed = selId ? [...cfg.groups, ...cfg.accounts, ...cfg.automations].find((x) => x.id === selId) : undefined;
  const from = view === 'week' ? monday(day) : plus(day, 0);
  const to = new Date(plus(from, view === 'week' ? 7 : 1).getTime() - 1);
  const draft = useMemo(() => s.mode === 'edition' && diff(s.applied, s.draft).length > 0, [s.mode, s.applied, s.draft]);

  const occs: Occ[] = cals.flatMap((cal, i) => {
    if (calId !== 'all' && cal.id !== calId) return [];
    if ([followed?.id, group === 'all' ? undefined : group, account === 'all' ? undefined : account].some((id) => id && !affects(cfg, cal, id))) return [];
    const calOff = autoState(cfg, s.runtime, cal.id) !== 'enabled';
    return (cal.rules ?? []).flatMap((rule) => {
      const off = calOff || !rule.enabled;
      if (off && !f.disabled) return [];
      if (symbol !== 'all' && !rule.actions.some((x) => !x.symbols.length || x.symbols.includes(symbol))) return [];
      return runs(rule, from, to).map((run) => ({ key: `${cal.id} ${rule.id} ${+run.start}`, cal, rule, run, hue: (cal.color ?? i) % HUES, off, calOff }));
    });
  }).sort((a, b) => +a.run.start - +b.run.start || a.rule.name.localeCompare(b.rule.name));
  const sel = occs.find((o) => o.key === picked);
  const pick = (o: Occ) => setPicked(o.key === picked ? null : o.key);
  const goDay = (d: Date) => { setDay(plus(d, 0)); setView('day'); };
  const setMode = (v: 'week' | 'day') => {
    if (v === view) return;
    if (v === 'week') { setView(v); return; }
    goDay(sel && sel.run.start >= from ? sel.run.start : now >= from && now <= to ? now : from);
  };
  const empty = followed ? `No rules affect ${followed.name}` : calId !== 'all' || count ? 'No rules match these filters' : 'No rules';
  const Cals = <select className="input cd-sel" aria-label="Calendar" value={calId} onChange={(e) => setF({ ...f, cal: e.target.value })}><option value="all">All calendars</option>{cals.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>;
  const field = (label: string, value: string, all: string, opts: [string, string][], on: (v: string) => void) => (
    <label className="cd-f"><span>{label}</span><select className="input cd-sel" value={value} onChange={(e) => on(e.target.value)}><option value="all">{all}</option>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  );
  const nav = (
    <>
      <button className="btn cd-b" onClick={() => goDay(now)}>Today</button>
      <span className="cd-arrows">
        <button className="icon-btn" aria-label={view === 'week' ? 'Previous week' : 'Previous day'} onClick={() => setDay(plus(day, view === 'week' ? -7 : -1))}><ChevronLeft size={16} strokeWidth={1.25} /></button>
        <button className="icon-btn" aria-label={view === 'week' ? 'Next week' : 'Next day'} onClick={() => setDay(plus(day, view === 'week' ? 7 : 1))}><ChevronRight size={16} strokeWidth={1.25} /></button>
      </span>
      <span className="cd-anchor">
        <button data-pop className={`cd-date${pop === 'date' ? ' on' : ''}`} aria-label="Choose a date" aria-expanded={pop === 'date'} onClick={() => setPop(pop === 'date' ? null : 'date')}>{!compact && <CalendarDays size={16} strokeWidth={1} />}{(view === 'week' ? weekText(from) : dayText(day)) + (list ? '' : `, ${(view === 'week' ? to : day).getFullYear()}`)}</button>
        {pop === 'date' && <Month day={day} week={view === 'week'} today={today} onPick={(d) => { setDay(d); setPop(null); }} />}
      </span>
      <div className="seg cd-seg">{(['week', 'day'] as const).map((v) => <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => setMode(v)}>{v === 'week' ? 'Week' : 'Day'}</button>)}</div>
    </>
  );
  return (
    <div ref={ref} className={`cal-dock${compact ? ' compact' : ''}${list ? ' list' : ''}`} role="region" aria-label="Calendar preview">
      <div className="cd-h">
        <b className="cd-t">Calendar preview</b>
        {(s.mode === 'action' || draft) && <span className={`cd-tag ${draft ? 'draft' : 'live'}`}>{draft ? 'Draft' : 'Live'}</span>}
        {!list && nav}
        <div style={{ flex: 1 }} />
        {followed && !compact && <span className="cd-tag follow">Following selection{w > 1300 && ` · ${followed.name}`}</span>}
        {!compact && Cals}
        <span className="cd-anchor">
          <button data-pop className="btn cd-b" aria-label="Filters" aria-expanded={pop === 'filters'} onClick={() => setPop(pop === 'filters' ? null : 'filters')}><SlidersHorizontal size={16} strokeWidth={1} />{!compact || list ? `Filters${count ? ` · ${count}` : ''}` : count || null}</button>
          {pop === 'filters' && (
            <div className="cd-pop right">
              {compact && <label className="cd-f"><span>Calendar</span>{Cals}</label>}
              {field('Group', group, 'All groups', cfg.groups.map((g) => [g.id, g.name]), (v) => setF({ ...f, group: v }))}
              {field('Account', account, 'All accounts', cfg.accounts.map((a) => [a.id, a.name]), (v) => setF({ ...f, account: v }))}
              {field('Instrument', symbol, 'All instruments', cfg.instruments.map((x) => [x, x]), (v) => setF({ ...f, symbol: v }))}
              <div className="cd-sw">Show disabled rules<button className={`switch${f.disabled ? ' on' : ''}`} role="switch" aria-checked={f.disabled} aria-label="Show disabled rules" onClick={() => setF({ ...f, disabled: !f.disabled })} /></div>
            </div>
          )}
        </span>
        <button className="icon-btn" aria-label="Close Calendar preview" onClick={() => s.setCalendarOpen(false)}><X size={16} strokeWidth={1.25} /></button>
        {list && <div className="cd-nav">{nav}</div>}
      </div>
      {followed && compact && <div className="cd-follow"><span className="cd-tag follow">Following selection · {followed.name}</span></div>}
      <div className="cd-c">
        {view === 'day' ? <Day day={day} occs={occs} picked={picked} onPick={pick} empty={`${empty} on this day`} />
          : list ? <Agenda occs={occs} from={from} today={today} picked={picked} onPick={pick} empty={`${empty} this week`} />
          : <Week occs={occs} from={from} today={today} picked={picked} onPick={pick} onDay={goDay} colW={(w - (sel && !compact ? 340 : 0) - 86) / 7} empty={`${empty} this week`} />}
        {sel && <Detail o={sel} cfg={cfg} now={now} onClose={() => setPicked(null)} />}
      </div>
    </div>
  );
}

const what = (o: Occ) => o.rule.actions.map((x) => x.kind).join(' + ');
const cls = (o: Occ, picked: string | null) => `hue${o.hue}${o.off ? ' off' : ''}${o.key === picked ? ' on' : ''}`;
/** A window that began before the period is shown from its first moment inside it. */
const shown = (o: Occ, from: Date) => (o.run.start < from ? from : o.run.start);

function Block({ o, picked, onPick, n = 1 }: { o: Occ; picked: string | null; onPick: (o: Occ) => void; n?: number }) {
  return <button className={`cd-bl n${Math.min(n, 3)} ${cls(o, picked)}`} aria-pressed={o.key === picked} title={`${o.rule.name} · ${what(o)} · ${o.cal.name}`} onClick={() => onPick(o)}>{o.off && <Dash />}<b>{o.rule.name}</b><span>{what(o)}</span></button>;
}

/** A column for each day and a row for each start time (R100). */
function Week({ occs, from, today, picked, onPick, onDay, colW, empty }: { occs: Occ[]; from: Date; today: string; picked: string | null; onPick: (o: Occ) => void; onDay: (d: Date) => void; colW: number; empty: string }) {
  const days = WEEK.map((_, i) => plus(from, i));
  const times = [...new Set(occs.map((o) => hm(shown(o, from))))].sort();
  const fits = Math.max(1, Math.floor(colW / 53));
  return (
    <div className="cd-week" style={{ gridTemplateRows: `36px repeat(${times.length}, auto) minmax(8px, 1fr)` }}>
      <div className="cd-hd l">Start</div>
      {days.map((d, i) => <div key={i} className="cd-hd" style={{ gridColumn: i + 2 }}>{wd(d)} <b className={iso(d) === today ? 'now' : ''}>{d.getDate()}</b></div>)}
      {days.map((d, i) => <div key={i} className={`cd-col${iso(d) === today ? ' now' : ''}`} style={{ gridColumn: i + 2, gridRow: `2 / span ${times.length + 1}` }} />)}
      {times.map((t, r) => <div key={t} className="cd-time" style={{ gridRow: r + 2 }}>{t}</div>)}
      {times.slice(0, -1).map((t, r) => <div key={t} className="cd-line" style={{ gridRow: r + 2 }} />)}
      {times.flatMap((t, r) => days.map((d, i) => {
        const here = occs.filter((o) => { const x = shown(o, from); return iso(x) === iso(d) && hm(x) === t; });
        if (!here.length) return null;
        // Those that do not fit side by side are counted; the one that is open always stays in sight.
        const show = here.length <= fits ? here : [here.find((o) => o.key === picked) ?? here[0]];
        const more = here.length - show.length;
        return (
          <div key={`${t}${i}`} className={`cd-cell${here.length > 1 ? ' many' : ''}`} style={{ gridColumn: i + 2, gridRow: r + 2 }}>
            {show.map((o) => <Block key={o.key} o={o} picked={picked} onPick={onPick} n={here.length} />)}
            {more > 0 && <button className="cd-more" aria-label={`${more} more on ${dayText(d)}`} onClick={() => onDay(d)}>+{more}</button>}
          </div>
        );
      }))}
      {!occs.length && <p className="cd-empty">{empty}</p>}
    </div>
  );
}

/** The week on a phone: the same blocks, day after day. */
function Agenda({ occs, from, today, picked, onPick, empty }: { occs: Occ[]; from: Date; today: string; picked: string | null; onPick: (o: Occ) => void; empty: string }) {
  const days = WEEK.map((_, i) => plus(from, i)).map((d) => ({ d, l: occs.filter((o) => iso(shown(o, from)) === iso(d)) })).filter((x) => x.l.length);
  return (
    <div className="cd-agenda">
      {days.map(({ d, l }) => <section key={+d}><h4>{wd(d)} <b className={iso(d) === today ? 'now' : ''}>{d.getDate()}</b></h4>{l.map((o) => <div key={o.key} className="cd-ar"><span>{hm(shown(o, from))}</span><Block o={o} picked={picked} onPick={onPick} /></div>)}</section>)}
      {!days.length && <p className="cd-empty">{empty}</p>}
    </div>
  );
}

/** Everything that happens in a day, in order: time, rule and what it does. */
function Day({ day, occs, picked, onPick, empty }: { day: Date; occs: Occ[]; picked: string | null; onPick: (o: Occ) => void; empty: string }) {
  const rows = occs.flatMap((o) => {
    const blocks = o.rule.actions.some((x) => x.kind !== 'Flatten');
    const ev: [Date, string][] = o.rule.actions.map((x) => [o.run.start, x.kind]);
    if (o.run.start < day && blocks && +o.run.end > +day) ev.push([day, 'Block continues']);
    if (o.rule.timing === 'event') ev.push([new Date(+o.run.start + o.rule.before! * 1000), 'News release']);
    if (blocks && +o.run.end !== +o.run.start) ev.push([o.run.end, 'Block ends']);
    const at = new Map<number, string[]>();
    ev.filter(([t]) => iso(t) === iso(day)).forEach(([t, x]) => at.set(+t, [...(at.get(+t) ?? []), x]));
    return [...at].map(([t, l]) => ({ o, t, l }));
  }).sort((a, b) => a.t - b.t);
  return (
    <div className="cd-day">
      {rows.length > 0 && <div className="cd-dr h"><span>Time</span><span>Rule</span><span>Schedule</span></div>}
      {rows.map(({ o, t, l }) => <button key={`${o.key} ${t}`} className={`cd-dr ${cls(o, picked)}`} aria-pressed={o.key === picked} onClick={() => onPick(o)}><span>{hm(new Date(t))}</span><span><i className={`cd-tag ${cls(o, null)}`}>{o.off && <Dash />}{o.rule.name}</i></span><span>{l.map((x) => <em key={x}>{x}</em>)}</span></button>)}
      {!rows.length && <p className="cd-empty">{empty}</p>}
    </div>
  );
}

const Row = ({ a, b }: { a: ReactNode; b: ReactNode }) => <div className="cd-r"><span>{a}</span><span>{b}</span></div>;

function Detail({ o, cfg, now, onClose }: { o: Occ; cfg: Config; now: Date; onClose: () => void }) {
  const { rule, run, cal } = o;
  const same = iso(run.start) === iso(run.end);
  const span = +run.start === +run.end ? hm(run.start) : same ? `${hm(run.start)}-${hm(run.end)}` : `${wd(run.start)} ${hm(run.start)}-${wd(run.end)} ${hm(run.end)}`;
  // The state is that of the rule; a disabled calendar has its own tag.
  const st = ruleState(rule, now, !o.calOff);
  const via = targetRows(cfg, cal.id);
  return (
    <aside className="cd-d" aria-label={rule.name}>
      <div className="cd-dh"><span className={`cd-tag hue${o.hue}`}>{cal.name}</span>{o.calOff && <span className="cd-tag">Calendar disabled</span>}<span className="cd-fq">{dated(rule) ? 'Once' : 'Weekly'}</span><button className="icon-btn" aria-label="Close detail" onClick={onClose}><X size={16} strokeWidth={1.25} /></button></div>
      <div className="cd-n"><b>{rule.name}</b><span className="cd-tag">{st}</span></div>
      <Row a={dayText(run.start)} b={rule.timing === 'event' ? `Event at ${hm(new Date(+run.start + rule.before! * 1000))}` : hm(run.start)} />
      <h5>Actions</h5>
      {rule.actions.map((x, i) => <div key={i} className="cd-ac"><i>{i + 1}</i><div><div className="cd-r"><b>{x.kind}</b><span>{x.kind === 'Flatten' ? hm(run.start) : span}</span></div><small>{x.symbols.length ? symbolsText(x.symbols) : 'All instruments'}</small></div></div>)}
      <h5>Targets</h5>
      {via.map((r) => <Row key={r.k} a={r.name} b={r.via} />)}
      {!via.length && <p className="none">No targets yet</p>}
    </aside>
  );
}

/** A month to jump to another week or day. */
function Month({ day, week, today, onPick }: { day: Date; week: boolean; today: string; onPick: (d: Date) => void }) {
  const [m, setM] = useState(() => new Date(day.getFullYear(), day.getMonth(), 1));
  const first = monday(m);
  const rows = Math.ceil((new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate() + ((m.getDay() + 6) % 7)) / 7);
  const move = (n: number) => setM(new Date(m.getFullYear(), m.getMonth() + n, 1));
  return (
    <div className="cd-pop cd-month">
      <div className="cd-mh"><b>{MONTHS[m.getMonth()]} {m.getFullYear()}</b><button className="icon-btn" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={16} strokeWidth={1.25} /></button><button className="icon-btn" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={16} strokeWidth={1.25} /></button></div>
      <div className="cd-mw wd">{WEEK.map((d) => <span key={d}>{d.slice(0, 2)}</span>)}</div>
      {Array.from({ length: rows }, (_, r) => {
        const row = WEEK.map((_, i) => plus(first, r * 7 + i));
        const on = week && iso(row[0]) === iso(monday(day));
        return <div key={r} className={`cd-mw${on ? ' on' : ''}`}>{row.map((d) => <button key={+d} className={`${d.getMonth() !== m.getMonth() ? 'out' : ''}${iso(d) === today ? ' now' : ''}${!week && iso(d) === iso(day) ? ' sel' : ''}`} aria-label={`${dayText(d)}, ${d.getFullYear()}`} aria-current={iso(d) === today ? 'date' : undefined} onClick={() => onPick(d)}>{d.getDate()}</button>)}</div>;
      })}
    </div>
  );
}
