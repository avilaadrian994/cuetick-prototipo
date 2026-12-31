import type { Automation, CalendarRule, Config, RuleAction } from '../data/types';
import { reachedAccounts } from './logic';

/* Calendar rules: when they run, how they read and which ones cannot live together (R42 to R44, R81 to R85).
   Every time is a wall clock time in the zone of Settings, held in plain Date objects. */

export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const INSTRUMENTS = ['XAU/USD', 'EUR/USD', 'GBP/USD', 'NAS100', 'US30'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86_400_000;
const two = (n: number) => String(n).padStart(2, '0');

export const wallNow = (tz: string) => new Date(new Date().toLocaleString('en-US', { timeZone: tz }));
export const offset = (tz: string) => (new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? '').replace('GMT', 'UTC');
export const iso = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const wd = (d: Date) => WEEK[(d.getDay() + 6) % 7];
export const at = (date: string, time: string) => { const [y, m, d] = date.split('-').map(Number); const [h, mi, s = 0] = time.split(':').map(Number); return new Date(y, m - 1, d, h, mi, s); };
/** 14:15, or 14:15:30 when the seconds matter. */
export const hm = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}${d.getSeconds() ? `:${two(d.getSeconds())}` : ''}`;
export const longDate = (date: string) => { const d = at(date, '00:00'); return `${d.getDate()} ${MONTH[d.getMonth()]} ${d.getFullYear()}`; };
const dayMonth = (d: Date) => `${wd(d)} ${d.getDate()} ${MONTH[d.getMonth()]}`;
/** «14:30», «1430» or «14:30:05» as 14:30:05; null when it is not a time. */
export const parseTime = (v: string) => { const m = /^(\d{1,2}):?(\d{2})(?::?(\d{2}))?$/.exec(v.trim()); return m && +m[1] < 24 && +m[2] < 60 && +(m[3] ?? 0) < 60 ? `${two(+m[1])}:${m[2]}:${m[3] ?? '00'}` : null; };
export const lasts = (ms: number) => { const s = Math.round(ms / 1000); const p = [[Math.floor(s / 3600), 'h'], [Math.floor((s % 3600) / 60), 'min'], [s % 60, 'sec']].filter(([n]) => n); return p.map(([n, u]) => `${n} ${u}`).join(' ') || '0 min'; };

export interface Run { start: Date; end: Date }
/** The only window of a rule with dates; null when it repeats every week. */
export function dated(r: CalendarRule): Run | null {
  if (r.timing === 'range') return r.weekly ? null : { start: at(r.date!, r.start), end: at(r.endDate!, r.end) };
  const t = at(r.date!, r.start);
  return r.timing === 'at' ? { start: t, end: t } : { start: new Date(t.getTime() - r.before! * 1000), end: new Date(t.getTime() + r.after! * 1000) };
}
export function runs(r: CalendarRule, from: Date, to: Date): Run[] {
  const one = dated(r); const inside = (x: Run) => x.start <= to && x.end >= from;
  if (one) return inside(one) ? [one] : [];
  const out: Run[] = [];
  for (const d = new Date(from.getTime() - DAY); d <= to; d.setDate(d.getDate() + 1)) {
    if (!r.days.includes(wd(d))) continue;
    const start = at(iso(d), r.start); const end = at(iso(d), r.end);
    if (end <= start) end.setDate(end.getDate() + 1);
    out.push({ start, end });
  }
  return out.filter(inside);
}

export type RuleState = 'Scheduled' | 'Active' | 'Past' | 'Disabled';
export function ruleState(r: CalendarRule, now: Date, calendarOn: boolean): RuleState {
  if (!r.enabled) return 'Disabled';
  const one = dated(r);
  if (one && one.end <= now) return 'Past';
  return calendarOn && runs(r, now, now).some((x) => x.end > now) ? 'Active' : 'Scheduled';
}

const daysText = (days: string[]) => {
  const i = WEEK.map((d, n) => (days.includes(d) ? n : -1)).filter((n) => n >= 0);
  if (i.length === 7) return 'Every day';
  return i.length > 2 && i[i.length - 1] - i[0] === i.length - 1 ? `${WEEK[i[0]]}-${WEEK[i[i.length - 1]]}` : i.map((n) => WEEK[n]).join(', ');
};
/** When a rule acts, in one line, or two if it ends on another date. */
export function schedule(r: CalendarRule): string[] {
  const one = dated(r);
  if (!one) return [`${daysText(r.days)} · ${hm(at('2026-01-01', r.start))}-${hm(at('2026-01-01', r.end))}`];
  if (r.timing === 'at') return [`${dayMonth(one.start)} · ${hm(one.start)}`];
  if (iso(one.start) === iso(one.end)) return [`${dayMonth(one.start)} · ${hm(one.start)}-${hm(one.end)}`];
  return [`From ${dayMonth(one.start)} · ${hm(one.start)}`, `To ${dayMonth(one.end)} · ${hm(one.end)}`];
}

/** Last and next time the rules act (Activity). */
export function calendarActivity(rules: CalendarRule[], on: boolean, now: Date): [string, string][] {
  const all = rules.filter((r) => r.enabled).flatMap((r) => runs(r, new Date(now.getTime() - 60 * DAY), new Date(now.getTime() + 60 * DAY)).map((x) => ({ r, ...x }))).sort((a, b) => a.start.getTime() - b.start.getTime());
  const near = (d: Date) => (iso(d) === iso(now) ? '' : Math.abs(d.getTime() - now.getTime()) < 6 * DAY ? `${wd(d)} ` : `${dayMonth(d)} `);
  const when = (x?: (typeof all)[number]) => (x ? `${x.r.name} · ${near(x.start)}${hm(x.start)}` : '-');
  const past = all.filter((x) => x.start <= now); const active = on ? past.filter((x) => x.end > now).pop() : undefined;
  return [['Last triggered', when(past[past.length - 1])], ...(active ? [['Active until', `${near(active.end)}${hm(active.end)}`] as [string, string]] : []), ['Next trigger', on ? when(all.find((x) => x.start > now)) : '-']];
}

/** Instruments two steps have in common; an empty list means every symbol. Null: none. */
const shared = (a: string[], b: string[]) => { if (!a.length) return b; if (!b.length) return a; const s = a.filter((x) => b.includes(x)); return s.length ? s : null; };
export const symbolsText = (s: string[]) => (s.length ? s.join(', ') : 'All symbols');
const and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0]);

/** What is wrong inside one rule, whatever the others do. */
export function stepsError(actions: RuleAction[]): string | undefined {
  for (let i = 0; i < actions.length; i++) for (let j = i + 1; j < actions.length; j++) {
    const a = actions[i], b = actions[j]; const s = shared(a.symbols, b.symbols);
    if (!s || a.kind === b.kind) continue;
    const what = s.length ? and(s) : 'every symbol';
    if (a.kind !== 'Flatten' && b.kind !== 'Flatten') return `Two Block steps with different modes share ${what}. Use one mode for both${s.length ? ` or remove ${what} from one step` : ''}.`;
    if (a.kind === 'Block all trades') return 'Flatten could not close anything after Block all trades. Move Flatten up.';
  }
}

export interface Side { cal: Automation; rule: CalendarRule }
export interface RuleClash { a: Side; b: Side; type: 'modes' | 'flatten' | 'twice'; /** Which side holds the Flatten */ flat?: 'a' | 'b'; ra: Run; rb: Run; symbols: string[]; accounts: string[] }

function clash(a: Side, b: Side, accounts: string[], now: Date): RuleClash | undefined {
  const da = dated(a.rule), db = dated(b.rule);
  if (!accounts.length || (da && da.end <= now) || (db && db.end <= now)) return;
  const span = da ?? db ?? { start: now, end: new Date(now.getTime() + 8 * DAY) };
  const base = { a, b, accounts };
  for (const ra of runs(a.rule, span.start, span.end)) for (const rb of runs(b.rule, span.start, span.end)) {
    for (const x of a.rule.actions) for (const y of b.rule.actions) {
      const symbols = shared(x.symbols, y.symbols); if (!symbols) continue;
      const hit = { ...base, ra, rb, symbols };
      if (x.kind === 'Flatten' && y.kind === 'Flatten') { if (+ra.start === +rb.start) return { ...hit, type: 'twice' }; }
      else if (x.kind === 'Flatten') { if (y.kind === 'Block all trades' && ra.start >= rb.start && ra.start < rb.end) return { ...hit, type: 'flatten', flat: 'a' }; }
      else if (y.kind === 'Flatten') { if (x.kind === 'Block all trades' && rb.start >= ra.start && rb.start < ra.end) return { ...hit, type: 'flatten', flat: 'b' }; }
      else if (x.kind !== y.kind && ra.start < rb.end && rb.start < ra.end) return { ...hit, type: 'modes' };
    }
  }
}

/** Disabled rules and calendars count too, so that enabling them is always immediate. */
export function ruleClashes(cfg: Config, now: Date): RuleClash[] {
  const all = cfg.automations.filter((c) => c.kind === 'calendar').flatMap((cal) => { const acc = reachedAccounts(cfg, cal.id).map((x) => x.name); return (cal.rules ?? []).map((rule) => ({ cal, rule, acc })); });
  return all.flatMap((a, i) => all.slice(i + 1).flatMap((b) => clash(a, b, a.acc.filter((x) => b.acc.includes(x)), now) ?? []));
}
/** The first rule that a new or edited rule cannot live with; it is always side `a`. */
export function clashOf(cfg: Config, cal: Automation, rule: CalendarRule, now: Date): RuleClash | undefined {
  const mine = reachedAccounts(cfg, cal.id).map((x) => x.name);
  for (const c of cfg.automations) for (const r of c.rules ?? []) {
    if (r.id === rule.id) continue;
    const theirs = c.id === cal.id ? mine : reachedAccounts(cfg, c.id).map((x) => x.name);
    const hit = clash({ cal, rule }, { cal: c, rule: r }, mine.filter((x) => theirs.includes(x)), now);
    if (hit) return hit;
  }
}

const accountsText = (l: string[]) => (l.length > 3 ? `${l.length} accounts` : and(l));
export const clashPlace = (c: RuleClash) => accountsText(c.accounts);
export function clashTime(c: RuleClash) {
  if (c.type !== 'modes') { const t = c.flat === 'b' ? c.rb.start : c.ra.start; return `${dayMonth(t)} · ${hm(t)}`; }
  const s = new Date(Math.max(+c.ra.start, +c.rb.start)), e = new Date(Math.min(+c.ra.end, +c.rb.end));
  return iso(s) === iso(e) ? `${dayMonth(s)} · ${hm(s)}-${hm(e)}` : `${dayMonth(s)} ${hm(s)} to ${dayMonth(e)} ${hm(e)}`;
}
export function clashText(c: RuleClash) {
  const other = `${c.b.rule.name} (${c.b.cal.name})`; const day = dated(c.b.rule) ? dayMonth : wd;
  const sy = c.symbols.length ? and(c.symbols) : 'any symbol'; const on = `on ${accountsText(c.accounts)}`;
  const same = iso(c.rb.start) === iso(c.rb.end);
  const when = same ? `on ${day(c.rb.start)} from ${hm(c.rb.start)} to ${hm(c.rb.end)}` : `from ${day(c.rb.start)} ${hm(c.rb.start)} to ${day(c.rb.end)} ${hm(c.rb.end)}`;
  if (c.type === 'twice') return `${other} also flattens ${sy} on ${day(c.rb.start)} at ${hm(c.rb.start)}, ${on}. Choose another time.`;
  if (c.type === 'modes') { const theirs = c.b.rule.actions.some((x) => x.kind === 'Block all trades') ? 'blocks all trades' : 'blocks new orders'; return `${other} ${theirs} ${when}, and this rule uses the other Block mode for ${sy} at the same time, ${on}. Use one mode for both or move this rule.`; }
  if (c.flat === 'a') return `${other} blocks all trades ${when}, so this Flatten at ${hm(c.ra.start)} could not close ${sy} ${on}. Move it before ${hm(c.rb.start)} or to ${hm(c.rb.end)} or later.`;
  return `${other} flattens ${sy} on ${day(c.rb.start)} at ${hm(c.rb.start)}, and this rule would block it then, ${on}. Start this rule after ${hm(c.rb.start)} or end it by then.`;
}

/** Saved rules from before dates and instruments: they repeated every week over every symbol. */
export function oldRule(r: CalendarRule) {
  if (!r.actions.some((x) => typeof x === 'string')) return;
  const kinds = r.actions as unknown as string[];
  const full = (t: string) => (t.length === 5 ? `${t}:00` : t);
  r.start = full(r.start); r.end = full(r.end);
  r.actions = kinds.map((k) => ({ kind: k === 'Flatten' ? 'Flatten' : k.includes('All') ? 'Block all trades' : 'Block new orders', symbols: [] }));
  if (r.timing === 'at') { r.weekly = false; r.date = nextDay(r.days[0] ?? 'Mon'); r.actions = [{ kind: 'Flatten', symbols: [] }]; } else { r.timing = 'range'; r.weekly = true; }
}
export const nextDay = (day: string) => { const d = new Date(); while (wd(d) !== day) d.setDate(d.getDate() + 1); return iso(d); };
