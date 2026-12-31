import { clashPlace, clashText, ruleClashes } from './rules';
import type { Account, AccountStatus, Config, Platform, Automation, Link, Issue, Package, Runtime, RunState, Ticket, Want } from '../data/types';
import { market } from '../data/seed';

export const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 7)}`;
export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export const kindLabel: Record<string, string> = { bot: 'Bot', signal: 'Signal', calendar: 'Calendar', station: 'Trade Station' };

/** State of an account or automation as `c` sees it: live for the applied configuration, the one it will have after Apply for the draft. */
export const accState = (c: Config, rt: Runtime, id: string): AccountStatus => (c.want?.[id] as AccountStatus | undefined) ?? rt.accounts[id] ?? 'disconnected';
export const autoState = (c: Config, rt: Runtime, id: string): RunState => (c.want?.[id] as RunState | undefined) ?? rt.automations[id] ?? 'stopped';
/** Needs attention: what broke on its own, newest first. A reconnection only counts after two minutes of trying (R55). */
export const openIssues = (c: Config, issues: Issue[], now: number): Issue[] => issues
  .filter((x) => [...c.accounts, ...c.automations].some((e) => e.id === x.id) && (x.reason !== 'reconnecting' || now - x.at >= 120_000))
  .sort((a, b) => b.at - a.at);
export const span = (ms: number) => { const m = Math.max(1, Math.floor(ms / 60_000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`; };
export const accLabel: Record<AccountStatus, string> = { connected: 'Connected', connecting: 'Connecting...', reconnecting: 'Reconnecting...', disconnected: 'Disconnected' };

/** Is the element already in the state `w` asks for? An account that is still trying to connect counts as on. */
export function isAlready(rt: Runtime, id: string, w: Want) {
  if (w === 'connected') return ['connected', 'connecting', 'reconnecting'].includes(rt.accounts[id]);
  if (w === 'disconnected') return (rt.accounts[id] ?? 'disconnected') === 'disconnected';
  return rt.automations[id] === w;
}

/** Floating PnL of an open position, in the account currency. */
export function floating(t: Ticket) {
  if (t.pending) return 0;
  const m = market[t.instrument];
  return Math.round((t.side === 'Buy' ? m.bid - t.entry : t.entry - m.ask) * t.volume * m.size * 100) / 100;
}
export const signedMoney = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function groupPlatform(c: Config, groupId: string): Platform | 'Unknown' | 'Mixed' {
  const ps = new Set(c.accounts.filter((a) => a.groupId === groupId).map((a) => a.platform));
  if (ps.size === 0) return 'Unknown';
  if (ps.size > 1) return 'Mixed';
  return [...ps][0];
}

export function targetPlatform(c: Config, key: string): Platform | 'Unknown' | 'Mixed' {
  const [t, id] = splitKey(key);
  if (t === 'g') return groupPlatform(c, id);
  return c.accounts.find((a) => a.id === id)?.platform ?? 'Unknown';
}

export function splitKey(key: string): ['g' | 'a', string] {
  return [key.slice(0, 1) as 'g' | 'a', key.slice(2)];
}

export function targetName(c: Config, key: string) {
  const [t, id] = splitKey(key);
  if (t === 'g') return c.groups.find((g) => g.id === id)?.name ?? '?';
  return c.accounts.find((a) => a.id === id)?.name ?? '?';
}

/** Platform an automation works on: declared by a bot, deduced for a signal. */
export function autoPlatform(c: Config, a: Automation): Platform | 'Unknown' | 'Mixed' | 'Multi' {
  if (a.kind === 'calendar' || a.kind === 'station') return 'Multi';
  if (a.kind === 'bot') return a.platform ?? 'Unknown';
  const ps = new Set<string>();
  c.links.filter((l) => l.source === a.id).forEach((l) => {
    const p = targetPlatform(c, l.target);
    if (p !== 'Unknown') ps.add(p);
  });
  if (ps.size === 0) return 'Unknown';
  if (ps.size > 1 || ps.has('Mixed')) return 'Mixed';
  return [...ps][0] as Platform;
}

/** Accounts reached by a link target */
export function accountsOf(c: Config, key: string) {
  const [t, id] = splitKey(key);
  return t === 'g' ? c.accounts.filter((a) => a.groupId === id) : c.accounts.filter((a) => a.id === id);
}

export function reachedAccounts(c: Config, autoId: string) {
  const set = new Map<string, ReturnType<typeof accountsOf>[number]>();
  c.links.filter((l) => l.source === autoId).forEach((l) => accountsOf(c, l.target).forEach((a) => set.set(a.id, a)));
  return [...set.values()];
}

export type Validity = { ok: true } | { ok: false; reason: string; /** Two calendar rules that cannot live together */ clash?: boolean };

/** Validates a new link from source to target key (D19 / spec rules). */
export function canLink(c: Config, source: string, target: string, now = new Date()): Validity {
  const a = c.automations.find((x) => x.id === source);
  if (!a) return { ok: false, reason: 'Not an automation' };
  if (c.links.some((l) => l.source === source && l.target === target)) return { ok: false, reason: 'Already linked' };
  const [t, id] = splitKey(target);
  if (t === 'a') {
    const acc = c.accounts.find((x) => x.id === id);
    if (acc?.groupId && c.links.some((l) => l.source === source && l.target === `g:${acc.groupId}`))
      return { ok: false, reason: 'Its group is already linked' };
  } else {
    const members = c.accounts.filter((x) => x.groupId === id).map((x) => `a:${x.id}`);
    if (c.links.some((l) => l.source === source && members.includes(l.target)))
      return { ok: false, reason: 'Some accounts of this group are linked' };
  }
  if (a.kind === 'bot' || a.kind === 'signal') {
    const need = autoPlatform(c, a);
    const tp = targetPlatform(c, target);
    if (tp === 'Mixed') return { ok: false, reason: 'Group mixes platforms' };
    if (need !== 'Unknown' && need !== 'Mixed' && tp !== 'Unknown' && tp !== need)
      return { ok: false, reason: `Needs ${need}, this is ${tp}` };
  }
  if (a.kind === 'calendar') {
    const hit = ruleClashes({ ...c, links: [...c.links, { id: 'new', source, target }] }, now).find((x) => x.a.cal.id === source || x.b.cal.id === source);
    if (hit) {
      // Both rules are saved already, so name the one that comes with the new link
      const mine = hit.a.cal.id === source ? hit : { ...hit, a: hit.b, b: hit.a, ra: hit.rb, rb: hit.ra, flat: hit.flat && (hit.flat === 'a' ? 'b' as const : 'a' as const) };
      return { ok: false, clash: true, reason: clashText(mine).replaceAll('this rule', mine.a.rule.name) };
    }
  }
  return { ok: true };
}

/** `field`: something typed in a panel. The node itself is fine, so it is not marked on the canvas. */
export interface Conflict { id: string; text: string; nodes: string[]; field?: boolean }

export const platLabel = (p: string) => (p === 'MT5' ? 'MetaTrader 5' : p);
export const samePkg = (p: Package, a: { pkg?: string; version?: string }) => p.name === a.pkg && p.version === a.version;
export const findPkg = (ps: Package[], a: Automation) => ps.find((p) => samePkg(p, a));

/** Errors of the fields of a Bot or a Signal, by field. */
export function autoErrors(a: Automation, packages: Package[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (a.kind === 'signal') {
    if (a.sign && !/^\d{6}$/.test(a.sign)) e.sign = 'The sign must have exactly 6 digits.';
    const t = a.timeout ?? 2;
    if (typeof t !== 'number' || t < 0 || t > 15) e.timeout = 'Choose a value from 0 to 15 seconds.';
  }
  if (a.kind === 'bot' && a.pkg) {
    const pkg = findPkg(packages, a);
    if (!pkg) e.version = 'This version is not installed. Choose another one.';
    pkg?.params.forEach((p) => {
      if (p.type !== 'number' && p.type !== 'int') return;
      const v = a.params?.[p.key] ?? p.def;
      if (typeof v !== 'number') e[p.key] = 'Enter a number.';
      else if (p.type === 'int' && !Number.isInteger(v)) e[p.key] = 'Use a whole number.';
      else if (p.min !== undefined && v < p.min) e[p.key] = `Must be ${p.min} or more.`;
      else if (p.max !== undefined && v > p.max) e[p.key] = `Must be ${p.max} or less.`;
    });
  }
  return e;
}

/** Everything that keeps Apply disabled: conflicts, fields with errors and a new version for a bot that is running (R80). */
export function blockers(draft: Config, applied: Config, rt: Runtime, packages: Package[], now = new Date()): Conflict[] {
  const out = conflicts(draft);
  ruleClashes(draft, now).forEach((c) => out.push({ id: `rc-${c.a.rule.id}-${c.b.rule.id}`, text: `Rule conflict: ${c.a.rule.name} and ${c.b.rule.name} on ${clashPlace(c)}`, nodes: [...new Set([c.a.cal.id, c.b.cal.id])] }));
  [...draft.groups, ...draft.accounts, ...draft.automations].forEach((x) => { if (!x.name.trim()) out.push({ id: `nm-${x.id}`, text: 'A name is missing', nodes: [x.id], field: true }); });
  draft.automations.forEach((a) => {
    const label = (k: string) => (k === 'sign' ? 'Sign' : k === 'timeout' ? 'Response timeout' : k === 'version' ? 'Bot Package' : findPkg(packages, a)?.params.find((p) => p.key === k)?.label ?? k);
    Object.keys(autoErrors(a, packages)).forEach((k) => out.push({ id: `f-${a.id}-${k}`, text: `${a.name}: check ${label(k)}`, nodes: [a.id], field: true }));
    const o = applied.automations.find((x) => x.id === a.id);
    if (a.kind === 'bot' && o && rt.automations[a.id] === 'running' && (o.pkg !== a.pkg || o.version !== a.version)) out.push({ id: `v-${a.id}`, text: `Stop ${o.name} in Action to change its version`, nodes: [a.id], field: true });
  });
  return out;
}

export function conflicts(c: Config): Conflict[] {
  const out: Conflict[] = [];
  c.groups.forEach((g) => {
    if (groupPlatform(c, g.id) === 'Mixed') out.push({ id: `mix-${g.id}`, text: `${g.name} mixes platforms`, nodes: [g.id] });
  });
  c.automations.forEach((a) => {
    if (a.kind !== 'bot' && a.kind !== 'signal') return;
    const p = autoPlatform(c, a);
    if (p === 'Mixed') out.push({ id: `pm-${a.id}`, text: `${a.name} reaches more than one platform`, nodes: [a.id] });
    if (a.kind === 'bot') {
      c.links.filter((l) => l.source === a.id).forEach((l) => {
        const tp = targetPlatform(c, l.target);
        if (a.platform && tp !== 'Unknown' && tp !== a.platform) out.push({ id: `bp-${l.id}`, text: `${a.name} is ${a.platform}, ${targetName(c, l.target)} is ${tp}`, nodes: [a.id], });
      });
    }
  });
  // duplicated names
  const dup = (arr: { name: string }[], label: string) => {
    const seen = new Set<string>();
    arr.forEach((x) => { const k = x.name.trim().toLowerCase(); if (seen.has(k)) out.push({ id: `dup-${label}-${k}`, text: `Two ${label} are called «${x.name}»`, nodes: [] }); seen.add(k); });
  };
  dup(c.groups, 'groups'); dup(c.accounts, 'accounts');
  (['bot', 'signal', 'calendar', 'station'] as const).forEach((k) => dup(c.automations.filter((a) => a.kind === k), `${kindLabel[k]}s`));
  return out;
}

export interface Change { id: string; label: string; detail: string; focus?: string }

const wantLabel: Record<Want, string> = { connected: 'Connect', disconnected: 'Disconnect', running: 'Start', stopped: 'Stop', enabled: 'Enable', disabled: 'Disable' };

export function diff(applied: Config, draft: Config): Change[] {
  const ch: Change[] = [];
  const name = (c: Config, key: string) => targetName(c, key);
  const autoName = (c: Config, id: string) => c.automations.find((a) => a.id === id)?.name ?? '?';
  for (const g of draft.groups) {
    const o = applied.groups.find((x) => x.id === g.id);
    if (!o) ch.push({ id: `ng-${g.id}`, label: 'New group', detail: g.name, focus: g.id });
    else if (o.name !== g.name) ch.push({ id: `rg-${g.id}`, label: 'Renamed', detail: `${o.name} → ${g.name}`, focus: g.id });
  }
  for (const g of applied.groups) if (!draft.groups.some((x) => x.id === g.id)) ch.push({ id: `dg-${g.id}`, label: 'Group removed', detail: g.name });
  for (const a of draft.accounts) {
    const o = applied.accounts.find((x) => x.id === a.id);
    if (!o) { ch.push({ id: `na-${a.id}`, label: 'New account', detail: a.name, focus: a.id }); continue; }
    if (o.name !== a.name) ch.push({ id: `ra-${a.id}`, label: 'Renamed', detail: `${o.name} → ${a.name}`, focus: a.id });
    if (o.server !== a.server || o.login !== a.login || o.path !== a.path) ch.push({ id: `sa-${a.id}`, label: 'Connection changed', detail: a.name, focus: a.id });
    if (o.groupId !== a.groupId) {
      const gn = (c: Config, id: string | null) => (id ? c.groups.find((g) => g.id === id)?.name ?? '?' : 'Ungrouped');
      ch.push({ id: `ma-${a.id}`, label: 'Moved', detail: `${a.name}: ${gn(applied, o.groupId)} → ${gn(draft, a.groupId)}`, focus: a.id });
    }
    if (JSON.stringify(o.linkedSymbols) !== JSON.stringify(a.linkedSymbols)) ch.push({ id: `ls-${a.id}`, label: 'Linked symbols', detail: a.name, focus: a.id });
  }
  for (const a of applied.accounts) if (!draft.accounts.some((x) => x.id === a.id)) ch.push({ id: `da-${a.id}`, label: 'Account removed', detail: a.name });
  for (const a of draft.automations) {
    const o = applied.automations.find((x) => x.id === a.id);
    if (!o) { ch.push({ id: `nn-${a.id}`, label: `New ${kindLabel[a.kind].toLowerCase()}`, detail: a.name, focus: a.id }); continue; }
    if (o.name !== a.name) ch.push({ id: `rn-${a.id}`, label: 'Renamed', detail: `${o.name} → ${a.name}`, focus: a.id });
    const { name: _1, ...ra } = a; const { name: _2, ...ro } = o;
    const vol = JSON.stringify({ ...ra, destinations: 0 }) === JSON.stringify({ ...ro, destinations: 0 });
    if (JSON.stringify(ra) !== JSON.stringify(ro)) ch.push({ id: `cn-${a.id}`, label: vol ? 'Volume mode' : 'Settings changed', detail: a.name, focus: a.id });
  }
  for (const a of applied.automations) if (!draft.automations.some((x) => x.id === a.id)) ch.push({ id: `dn-${a.id}`, label: `${kindLabel[a.kind]} removed`, detail: a.name });
  for (const x of draft.instruments) if (!applied.instruments.includes(x)) ch.push({ id: `ni-${x}`, label: 'New instrument', detail: x });
  for (const x of applied.instruments) if (!draft.instruments.includes(x)) ch.push({ id: `di-${x}`, label: 'Instrument deleted', detail: x });
  // Start, Stop, Enable, Connect... A new element is one single change, whatever state it will have.
  for (const [id, w] of Object.entries(draft.want ?? {})) {
    const o = [...applied.accounts, ...applied.automations].find((x) => x.id === id);
    const n = [...draft.accounts, ...draft.automations].find((x) => x.id === id);
    if (o && n) ch.push({ id: `st-${id}`, label: wantLabel[w], detail: n.name, focus: id });
  }
  const lk = (l: Link) => `${l.source}>${l.target}`;
  const al = new Set(applied.links.map(lk)); const dl = new Set(draft.links.map(lk));
  for (const l of draft.links) if (!al.has(lk(l))) ch.push({ id: `nl-${l.id}`, label: 'New link', detail: `${autoName(draft, l.source)} → ${name(draft, l.target)}`, focus: l.id });
  for (const l of applied.links) if (!dl.has(lk(l))) ch.push({ id: `dl-${l.id}`, label: 'Link removed', detail: `${autoName(applied, l.source)} → ${name(applied, l.target)}` });
  return ch;
}

export const money = (n: number, cur = 'USD', dec = 0) => `${n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })} ${cur}`;

/** Today's return of a group: only its connected accounts count. Null when there are none. */
export function groupReturn(c: Config, rt: Runtime, gid: string): { reason: string } | { realized: number; open: number; opening: number; pct: number; currency: string } | null {
  const accs = c.accounts.filter((a) => a.groupId === gid && accState(c, rt, a.id) === 'connected');
  if (!accs.length) return null;
  const many = (x: string) => accs.filter((a) => a.currency === x).length;
  const main = [...accs].sort((a, b) => many(b.currency) - many(a.currency))[0].currency;
  const odd = accs.filter((a) => a.currency !== main);
  if (odd.length) return { reason: `Not available. ${odd.map((a) => `${a.name} is in ${a.currency}`).join(', ')} and the other accounts are in ${main}.` };
  const sum = (f: (a: Account) => number) => accs.reduce((n, a) => n + f(a), 0);
  const realized = sum((a) => a.dayPnl ?? 0), open = sum((a) => a.equity - a.balance), opening = sum((a) => a.balance) - realized;
  return { realized, open, opening, pct: opening ? ((realized + open) / opening) * 100 : 0, currency: main };
}

/** Running Bots and enabled Signals linked to these groups: they stop before the group changes members (R06). */
export const groupRunners = (c: Config, rt: Runtime, groupIds: (string | null)[]) => [...new Set(c.links.filter((l) => groupIds.some((g) => g && l.target === `g:${g}`)).map((l) => l.source))]
  .filter((id) => { const a = c.automations.find((x) => x.id === id); return !!a && (a.kind === 'bot' || a.kind === 'signal') && ['running', 'enabled'].includes(autoState(c, rt, id)); });
