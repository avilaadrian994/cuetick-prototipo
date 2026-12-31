import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Config, Issue, Package, Runtime, XY, Automation, Account, AccountStatus, RunState, Ticket, Want } from '../data/types';
import { sampleIssues, seedConfig, seedIssues, seedLayout, seedPackages, seedSince, seedRuntime, seedTickets } from '../data/seed';
import { blockers, clone, samePkg, uid, canLink, diff, floating, isAlready } from './logic';
import { oldRule, wallNow } from './rules';

export type Mode = 'edition' | 'action';
/** Personal note on the canvas (R51): no author, thread or replies. Attached to a node, x and y are relative to it. */
export interface Note { id: string; x: number; y: number; nodeId?: string; text: string; at: number; resolvedAt?: number }
export type Selection = { kind: 'node' | 'edge'; id: string } | null;
export interface Toast { id: string; tone: 'success' | 'warning' | 'error' | 'info' | 'mode'; title: string; detail?: string; lines?: { text: string; tone?: 'error' | 'ok' }[]; action?: { label: string; run: () => void } }

interface AuthState { status: 'out' | 'in' | 'locked'; email: string; name: string; failed: number; lockUntil: number; password: string }

interface State {
  auth: AuthState;
  applied: Config;
  draft: Config;
  runtime: Runtime;
  issues: Issue[];
  /** Bot versions installed on the server, outside the draft */
  packages: Package[];
  /** When each bot last started or stopped */
  since: Record<string, number>;
  /** Prototype only: pretend the connection dropped, to see what the Danger Zone does */
  offline: boolean;
  tickets: Ticket[];
  layout: Record<string, XY>;
  past: Config[];
  future: Config[];
  mode: Mode;
  selection: Selection;
  connecting: string | null; // source automation id while dragging a link
  draggingAccount: string | null;
  toasts: Toast[];
  applying: boolean;
  applyError: string[] | null;
  settings: { tz: string; theme?: 'light' | 'dark' | 'system'; hideMobileHint?: boolean; telegram: { token: string; chatId: string; connected: boolean } };
  tool: 'pan' | 'select' | 'note';
  minimap: boolean;
  setMinimap: (b: boolean) => void;
  notes: Note[];
  openNote: string | null;
  noteFilter: 'open' | 'resolved' | 'all';
  setNoteFilter: (f: 'open' | 'resolved' | 'all') => void;
  canvasSearch: boolean;
  setCanvasSearch: (b: boolean) => void;
  noteDraft: { x: number; y: number; nodeId?: string } | null;
  setNoteDraft: (d: { x: number; y: number; nodeId?: string } | null) => void;
  setOpenNote: (id: string | null) => void;
  addNote: (n: { x: number; y: number; nodeId?: string; text: string }) => void;
  editNote: (id: string, text: string) => void;
  resolveNote: (id: string, resolved: boolean) => void;
  deleteNote: (id: string) => void;
  locked: boolean;
  calendarOpen: boolean;
  setupDone: string[];
  dzOpen: boolean;
  setDzOpen: (b: boolean) => void;

  // auth
  signIn: (email: string, pw: string) => 'ok' | 'bad' | 'locked';
  signOut: () => void;
  lock: () => void;
  unlock: (pw: string) => boolean;
  setPassword: (pw: string) => void;
  setProfile: (name: string, email: string) => void;

  // canvas ui
  setMode: (m: Mode) => void;
  select: (s: Selection) => void;
  setConnecting: (id: string | null) => void;
  setDraggingAccount: (id: string | null) => void;
  setTool: (t: 'pan' | 'select' | 'note') => void;
  setLocked: (b: boolean) => void;
  setCalendarOpen: (b: boolean) => void;
  moveNode: (id: string, p: XY) => void;
  moveNodes: (ps: { id: string; position: XY }[]) => void;
  toast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;

  // draft edits
  edit: (fn: (d: Config) => void) => void;
  undo: () => void;
  redo: () => void;
  addLink: (source: string, target: string) => boolean;
  removeLink: (id: string) => void;
  addAutomation: (kind: Automation['kind'], at: XY) => string;
  addGroup: (at: XY) => string;
  addAccount: (a: Omit<Account, 'id' | 'balance' | 'equity' | 'currency' | 'linkedSymbols'>, at: XY, stop?: string[]) => string;
  removeElement: (id: string) => void;
  /** Removes several elements (and links) in one step, so a single Undo brings them all back. */
  removeElements: (ids: string[], linkIds?: string[]) => void;
  /** `stop`: automations that must be stopped for the move. They stop on Apply, in the same undo step. */
  moveAccount: (accId: string, groupId: string | null, at?: XY, stop?: string[]) => void;
  duplicateGroup: (id: string) => void;
  discard: () => void;
  apply: () => Promise<void>;

  /** Start, Stop, Enable, Disable, Connect or Disconnect. Edition leaves it in the draft until Apply; Action does it now. */
  setWanted: (ids: string[], w: Want) => void;
  /** Changes the live configuration without touching the draft's own edits. */
  patchLive: (fn: (c: Config) => void) => void;

  // immediate (runtime) actions
  setAccountStatus: (id: string, s: AccountStatus) => void;
  connectAccount: (id: string) => void;
  setAutoState: (id: string, s: RunState) => void;
  addTickets: (ts: Omit<Ticket, 'id' | 'number' | 'at'>[]) => void;
  /** Closes positions (fully, or a fraction of their volume) and cancels pending orders. */
  closeTickets: (ids: string[], fraction?: number) => void;
  /** Changes prices or expiration of a ticket at the broker. */
  editTicket: (id: string, patch: Partial<Ticket>) => void;
  /** Prototype only: how the broker answers the next request of a Trade Station. */
  broker: 'ok' | 'reject' | 'silent';
  setBroker: (b: State['broker']) => void;
  installPkg: (p: Package) => void;
  uninstallPkg: (p: Package) => void;
  resetDemo: () => void;
  setOffline: (v: boolean) => void;
  simulateIssues: () => void;
  completeSetup: (k: string) => void;
  setSettings: (fn: (s: State['settings']) => void) => void;
}

/** Leaves these automations stopped once the draft is applied. */
const stopIn = (d: Config, ids: string[]) => ids.forEach((id) => { d.want = { ...d.want, [id]: d.automations.find((x) => x.id === id)?.kind === 'bot' ? 'stopped' : 'disabled' }; });

/** The live state changed by hand: drop what the draft (and its undo history) still asked for those elements, so Apply respects it (R104). */
const dropWants = (s: State, ids: string[]) => {
  const f = (c: Config): Config => {
    if (!c.want || !ids.some((id) => id in c.want!)) return c;
    const want = { ...c.want }; ids.forEach((id) => delete want[id]);
    return { ...c, want };
  };
  return { draft: f(s.draft), past: s.past.map(f), future: s.future.map(f) };
};
/** Same edit on the applied configuration, the draft and its history, so it never shows up as an unapplied change. */
const everywhere = (s: State, fn: (c: Config) => void) => {
  const f = (c: Config) => { const n = clone(c); fn(n); return n; };
  return { applied: f(s.applied), draft: f(s.draft), past: s.past.map(f), future: s.future.map(f) };
};
const syncEquity = (c: Config, tickets: Ticket[], ids: string[]) => c.accounts.forEach((a) => {
  if (ids.includes(a.id)) a.equity = Math.round((a.balance + tickets.filter((t) => t.accountId === a.id).reduce((n, t) => n + floating(t), 0)) * 100) / 100;
});

const H = 3_600_000;
const seedNotes = (): Note[] => [
  { id: 'n-demo1', x: 311, y: 260, nodeId: 'g-ic', text: 'Keep live-scalp in this group until the broker reconnects.', at: Date.now() - 3 * H },
  { id: 'n-demo2', x: 210, y: 4, nodeId: 'cal-news', text: 'Bot paused during NFP, check the calendar rule.', at: Date.now() - 5 * H },
  { id: 'n-demo3', x: 311, y: 4, nodeId: 'solo-xau', text: 'Move solo-xau into the FTMO group before Friday.', at: Date.now() - 26 * H, resolvedAt: Date.now() - 2 * H },
];
/** Saved states from before the notes held comment threads: each thread becomes one note with all its text. */
type OldThread = { id: string; x: number; y: number; nodeId?: string; resolved?: boolean; resolvedAt?: number; msgs: { text: string; at: number }[] };
const fromComments = (cs: OldThread[]): Note[] => [...seedNotes(), ...cs.filter((c) => !c.id.startsWith('c-demo') && c.msgs?.length).map((c) => ({
  id: c.id, x: c.x, y: c.y, nodeId: c.nodeId, text: c.msgs.map((m) => m.text).join('\n'), at: c.msgs[0].at, resolvedAt: c.resolved ? c.resolvedAt ?? Date.now() : undefined,
}))];

/** Saved bots from before packages existed. */
const oldBot = (a: Automation) => { if (a.kind === 'bot' && !a.pkg && a.platform) Object.assign(a, { pkg: 'XAU Replicator', version: a.id === 'bot-swing' ? '1.3.2' : '1.4.0' }); };

const initial = () => ({
  applied: clone(seedConfig),
  draft: clone(seedConfig),
  runtime: clone(seedRuntime),
  issues: seedIssues(),
  packages: seedPackages(),
  since: seedSince(),
  offline: false,
  broker: 'ok' as State['broker'],
  tickets: seedTickets(),
  layout: clone(seedLayout),
  past: [] as Config[],
  future: [] as Config[],
  mode: 'edition' as Mode,
  selection: null as Selection,
  connecting: null,
  draggingAccount: null,
  toasts: [] as Toast[],
  applying: false,
  applyError: null,
  tool: 'select' as 'pan' | 'select' | 'note',
  openNote: null as string | null,
  noteFilter: 'open' as 'open' | 'resolved' | 'all',
  canvasSearch: false,
  noteDraft: null as { x: number; y: number; nodeId?: string } | null,
  notes: seedNotes(),
  locked: false,
  calendarOpen: false,
  dzOpen: false,
});

export const useApp = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),
      auth: { status: 'out', email: 'jordan.lee@example.com', name: 'Jordan Lee', failed: 0, lockUntil: 0, password: 'cuetick2026' },
      settings: { tz: 'Europe/Madrid', theme: 'light', telegram: { token: '', chatId: '', connected: false } },
      setupDone: ['tour', 'account'],
      minimap: false,

      signIn: (email, pw) => {
        const a = get().auth;
        if (a.lockUntil > Date.now()) return 'locked';
        if (pw !== a.password) {
          const failed = a.failed + 1;
          set({ auth: { ...a, failed, lockUntil: failed >= 5 ? Date.now() + 5 * 60_000 : 0 } });
          return failed >= 5 ? 'locked' : 'bad';
        }
        set({ auth: { ...a, status: 'in', email: email || a.email, failed: 0, lockUntil: 0 } });
        return 'ok';
      },
      signOut: () => set((s) => ({ auth: { ...s.auth, status: 'out' } })),
      lock: () => set((s) => ({ auth: { ...s.auth, status: 'locked' } })),
      unlock: (pw) => {
        if (pw !== get().auth.password) return false;
        set((s) => ({ auth: { ...s.auth, status: 'in' } }));
        return true;
      },
      setPassword: (pw) => set((s) => ({ auth: { ...s.auth, password: pw, failed: 0, lockUntil: 0 } })),
      setProfile: (name, email) => set((s) => ({ auth: { ...s.auth, name, email } })),

      setMode: (mode) => {
        if (get().mode === mode) return;
        set((s) => ({ mode, connecting: null, toasts: s.toasts.filter((t) => t.tone !== 'mode') }));
        get().toast(mode === 'action' ? { tone: 'mode', title: 'Action mode', detail: 'Changes apply immediately' } : { tone: 'mode', title: 'Edition mode', detail: 'Changes wait for Apply' });
      },
      select: (selection) => set({ selection }),
      setConnecting: (connecting) => set({ connecting }),
      setDraggingAccount: (draggingAccount) => set({ draggingAccount }),
      setTool: (tool) => set({ tool, noteFilter: 'open', noteDraft: null, ...(tool === 'note' ? {} : { openNote: null }) }),
      setMinimap: (minimap) => set({ minimap }),
      setCanvasSearch: (canvasSearch) => set({ canvasSearch }),
      setOpenNote: (openNote) => set({ openNote, noteDraft: null }),
      setNoteFilter: (noteFilter) => set({ noteFilter, openNote: null }),
      setNoteDraft: (noteDraft) => set({ noteDraft, openNote: null }),
      addNote: (n) => {
        const id = uid('n');
        set((s) => ({ notes: [...s.notes, { ...n, id, at: Date.now() }], openNote: id, noteDraft: null }));
      },
      editNote: (id, text) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, text } : n)) })),
      resolveNote: (id, resolved) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, resolvedAt: resolved ? Date.now() : undefined } : n)), openNote: resolved && s.noteFilter === 'open' ? null : s.openNote })),
      deleteNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id), openNote: s.openNote === id ? null : s.openNote })),
      setLocked: (locked) => set({ locked }),
      setCalendarOpen: (calendarOpen) => set({ calendarOpen }),
      setDzOpen: (dzOpen) => set({ dzOpen }),
      moveNode: (id, p) => set((s) => ({ layout: { ...s.layout, [id]: p } })),
      moveNodes: (ps) => set((s) => ({ layout: { ...s.layout, ...Object.fromEntries(ps.map((n) => [n.id, n.position])) } })),
      toast: (t) => {
        const id = uid('t');
        set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
        setTimeout(() => get().dismissToast(id), t.tone === 'error' || t.action ? 12000 : t.tone === 'mode' ? 2500 : 5000);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      edit: (fn) => {
        const prev = clone(get().draft);
        const next = clone(prev);
        fn(next);
        set((s) => ({ draft: next, past: [...s.past.slice(-49), prev], future: [], applyError: null }));
      },
      undo: () => {
        const { past, draft, future } = get();
        if (!past.length) return;
        set({ draft: past[past.length - 1], past: past.slice(0, -1), future: [draft, ...future] });
      },
      redo: () => {
        const { past, draft, future } = get();
        if (!future.length) return;
        set({ draft: future[0], future: future.slice(1), past: [...past, draft] });
      },
      addLink: (source, target) => {
        const v = canLink(get().draft, source, target, wallNow(get().settings.tz));
        if (!v.ok) return false;
        const id = uid('l');
        get().edit((d) => {
          d.links.push({ id, source, target });
          // a new link of a Trade Station starts as Mirror, also when it had another mode before being removed
          const a = d.automations.find((x) => x.id === source); if (a?.destinations) a.destinations = a.destinations.filter((x) => x.targetKey !== target);
        });
        set({ selection: { kind: 'edge', id } });
        return true;
      },
      removeLink: (id) => {
        get().edit((d) => { d.links = d.links.filter((l) => l.id !== id); });
        set({ selection: null });
      },
      addAutomation: (kind, at) => {
        const d = get().draft;
        const base = { bot: 'New bot', signal: 'New signal', calendar: 'New calendar', station: 'New trade station' }[kind];
        let name = base; let i = 2;
        while (d.automations.some((a) => a.kind === kind && a.name === name)) name = `${base} ${i++}`;
        const id = uid(kind);
        const a: Automation = { id, kind, name };
        if (kind === 'bot') Object.assign(a, { executionMode: 'Dry Run', tradeManagement: 'Own trades' });
        if (kind === 'signal') Object.assign(a, { sign: '', timeout: 2 });
        if (kind === 'calendar') { const used = d.automations.filter((x) => x.kind === 'calendar').map((x, n) => (x.color ?? n) % 5); a.rules = []; a.color = [0, 1, 2, 3, 4].find((n) => !used.includes(n)) ?? used.length; }
        if (kind === 'station') Object.assign(a, { confirmBeforeSubmit: false, destinations: [] });
        get().edit((dd) => { dd.automations.push(a); });
        set((s) => ({ layout: { ...s.layout, [id]: at }, runtime: { ...s.runtime, automations: { ...s.runtime.automations, [id]: kind === 'bot' ? 'stopped' : 'disabled' } }, selection: { kind: 'node', id } }));
        return id;
      },
      addGroup: (at) => {
        const d = get().draft;
        let name = 'New group'; let i = 2;
        while (d.groups.some((g) => g.name === name)) name = `New group ${i++}`;
        const id = uid('g');
        get().edit((dd) => { dd.groups.push({ id, name }); });
        set((s) => ({ layout: { ...s.layout, [id]: at }, selection: { kind: 'node', id } }));
        return id;
      },
      addAccount: (acc, at, stop = []) => {
        const id = uid('acc');
        get().edit((d) => { d.accounts.push({ ...acc, id, balance: 20000 + Math.round(Math.random() * 8) * 5000, equity: 0, currency: 'USD', linkedSymbols: [] }); const x = d.accounts[d.accounts.length - 1]; x.equity = x.balance; stopIn(d, stop); });
        set((s) => ({ layout: { ...s.layout, [id]: at }, runtime: { ...s.runtime, accounts: { ...s.runtime.accounts, [id]: 'disconnected' } }, selection: { kind: 'node', id } }));
        return id;
      },
      removeElement: (id) => get().removeElements([id]),
      removeElements: (ids, linkIds = []) => {
        get().edit((d) => {
          d.links = d.links.filter((l) => !linkIds.includes(l.id));
          for (const id of ids) {
            const g = d.groups.find((x) => x.id === id);
            if (g) {
              d.groups = d.groups.filter((x) => x.id !== id);
              d.accounts.forEach((a) => { if (a.groupId === id) a.groupId = null; });
              d.links = d.links.filter((l) => l.target !== `g:${id}`);
            }
            d.accounts = d.accounts.filter((a) => a.id !== id);
            d.automations = d.automations.filter((a) => a.id !== id);
            d.links = d.links.filter((l) => l.source !== id && l.target !== `a:${id}`);
            if (d.want) delete d.want[id];
          }
        });
        set({ selection: null });
      },
      moveAccount: (accId, groupId, at, stop = []) => {
        const acc = get().draft.accounts.find((a) => a.id === accId);
        if (!acc || acc.groupId === groupId) return;
        get().edit((d) => {
          const a = d.accounts.find((x) => x.id === accId)!;
          a.groupId = groupId;
          stopIn(d, stop);
          // a direct link from a source that already reaches the new group by header is redundant
          if (groupId) d.links = d.links.filter((l) => !(l.target === `a:${accId}` && d.links.some((m) => m.source === l.source && m.target === `g:${groupId}`)));
        });
        if (!groupId && at) set((s) => ({ layout: { ...s.layout, [accId]: at } }));
      },
      duplicateGroup: (id) => {
        const g = get().draft.groups.find((x) => x.id === id);
        if (!g) return;
        const nid = uid('g');
        get().edit((d) => {
          d.groups.push({ id: nid, name: `${g.name} (copy)` });
          d.links.filter((l) => l.target === `g:${id}`).forEach((l) => d.links.push({ id: uid('l'), source: l.source, target: `g:${nid}` }));
        });
        const p = get().layout[id] ?? { x: 540, y: 0 };
        set((s) => ({ layout: { ...s.layout, [nid]: { x: p.x + 420, y: p.y } }, selection: { kind: 'node', id: nid } }));
      },
      discard: () => {
        set((s) => ({ draft: clone(s.applied), past: [...s.past, s.draft], future: [], applyError: null }));
        get().toast({ tone: 'info', title: 'Changes discarded', detail: 'The canvas shows the applied configuration.' });
      },
      apply: async () => {
        const errs = blockers(get().draft, get().applied, get().runtime, get().packages, wallNow(get().settings.tz));
        if (errs.length) {
          set({ applyError: errs.map((e) => e.text) });
          return;
        }
        const n = diff(get().applied, get().draft).length;
        set({ applying: true });
        let connect: string[] = [];
        await new Promise((r) => setTimeout(r, 900));
        set((s) => {
          // elements keep their live state unless the draft asked for another one
          const { want = {}, ...next } = clone(s.draft);
          const runtime = clone(s.runtime);
          for (const [id, w] of Object.entries(want)) {
            if (next.automations.some((a) => a.id === id)) runtime.automations[id] = w as RunState;
            else if (w === 'disconnected') runtime.accounts[id] = 'disconnected';
          }
          connect = next.accounts.filter((a) => want[a.id] === 'connected' || !s.applied.accounts.some((x) => x.id === a.id)).map((a) => a.id);
          return { applied: next, draft: clone(next), runtime, issues: s.issues.filter((x) => !(x.id in want)), since: { ...s.since, ...Object.fromEntries(Object.entries(want).filter(([, w]) => w === 'running' || w === 'stopped').map(([id]) => [id, Date.now()])) }, applying: false, applyError: null, past: [], future: [] };
        });
        // new accounts connect on their own (R98)
        connect.forEach((id) => get().connectAccount(id));
        get().toast({ tone: 'success', title: 'Configuration applied', detail: n === 1 ? '1 change is now live.' : `${n} changes are now live.` });
      },

      setWanted: (ids, w) => {
        if (get().mode === 'action') {
          ids.forEach((id) => {
            if (w === 'connected') get().connectAccount(id);
            else if (w === 'disconnected') get().setAccountStatus(id, w);
            else get().setAutoState(id, w);
          });
          return;
        }
        get().edit((d) => {
          const want = { ...d.want };
          ids.forEach((id) => { if (isAlready(get().runtime, id, w)) delete want[id]; else want[id] = w; });
          d.want = want;
        });
      },
      patchLive: (fn) => set((s) => everywhere(s, fn)),
      setAccountStatus: (id, st) => set((s) => ({ ...dropWants(s, [id]), issues: s.issues.filter((x) => x.id !== id), runtime: { ...s.runtime, accounts: { ...s.runtime.accounts, [id]: st } } })),
      connectAccount: (id) => {
        get().setAccountStatus(id, 'connecting');
        setTimeout(() => {
          if (get().runtime.accounts[id] === 'connecting') set((s) => ({ runtime: { ...s.runtime, accounts: { ...s.runtime.accounts, [id]: 'connected' } } }));
        }, 1600);
      },
      setAutoState: (id, st) => set((s) => ({ ...dropWants(s, [id]), since: { ...s.since, [id]: Date.now() }, issues: s.issues.filter((x) => x.id !== id), runtime: { ...s.runtime, automations: { ...s.runtime.automations, [id]: st } } })),
      addTickets: (ts) => set((s) => {
        const at = Date.now();
        const tickets = [...ts.map((t, i) => ({ ...t, id: uid('t'), number: 90000000 + (at % 10000000) + i, at })), ...s.tickets];
        return { tickets, ...everywhere(s, (c) => syncEquity(c, tickets, ts.map((t) => t.accountId))) };
      }),
      closeTickets: (ids, fraction = 1) => set((s) => {
        const hit = s.tickets.filter((t) => ids.includes(t.id));
        const rest = (t: Ticket) => (t.pending ? 0 : Math.round(t.volume * (1 - fraction) * 100) / 100);
        const tickets = s.tickets.flatMap((t) => (!ids.includes(t.id) ? [t] : rest(t) > 0 ? [{ ...t, volume: rest(t) }] : []));
        return { tickets, ...everywhere(s, (c) => {
          hit.forEach((t) => {
            const a = c.accounts.find((x) => x.id === t.accountId);
            if (!a) return;
            const made = floating(t) - floating({ ...t, volume: rest(t) });
            a.balance = Math.round((a.balance + made) * 100) / 100;
            a.dayPnl = Math.round(((a.dayPnl ?? 0) + made) * 100) / 100;
          });
          syncEquity(c, tickets, hit.map((t) => t.accountId));
        }) };
      }),
      editTicket: (id, patch) => set((s) => ({ tickets: s.tickets.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      setBroker: (broker) => set({ broker }),
      installPkg: (p) => set((s) => ({ packages: [p, ...s.packages.filter((x) => !samePkg(x, { pkg: p.name, version: p.version }))] })),
      uninstallPkg: (p) => set((s) => ({ packages: s.packages.filter((x) => x !== p) })),
      setOffline: (offline) => set({ offline }),
      simulateIssues: () => set((s) => {
        const has = (id: string) => [...s.applied.accounts, ...s.applied.automations].some((x) => x.id === id);
        const issues = sampleIssues().filter((x) => has(x.id));
        const runtime = clone(s.runtime);
        issues.forEach(({ id, reason }) => {
          if (reason === 'stop') runtime.automations[id] = 'failed';
          else runtime.accounts[id] = reason === 'permission' ? 'connected' : reason === 'reconnecting' ? 'reconnecting' : 'disconnected';
        });
        return { ...dropWants(s, issues.map((x) => x.id)), issues, runtime, since: { ...s.since, ...Object.fromEntries(issues.filter((x) => x.reason === 'stop').map((x) => [x.id, x.at])) }, selection: null };
      }),
      resetDemo: () => set({ ...initial() }),
      completeSetup: (k) => set((s) => ({ setupDone: s.setupDone.includes(k) ? s.setupDone : [...s.setupDone, k] })),
      setSettings: (fn) => { const n = clone(get().settings); fn(n); set({ settings: n }); },
    }),
    {
      name: 'cuetick-proto-v1',
      partialize: (s) => ({ auth: s.auth, applied: s.applied, draft: s.draft, runtime: s.runtime, issues: s.issues, packages: s.packages, since: s.since, tickets: s.tickets, layout: s.layout, notes: s.notes, minimap: s.minimap, mode: s.mode, settings: s.settings, setupDone: s.setupDone }),
      merge: (saved, cur) => {
        const p = (saved ?? {}) as Partial<State> & { comments?: OldThread[] };
        const { comments, ...rest } = p;
        [p.applied, p.draft].forEach((c) => {
          c?.automations.forEach((x) => { oldBot(x); x.rules?.forEach(oldRule); delete (x as { unit?: string }).unit; });
          if (c) c.instruments ??= [...seedConfig.instruments];
          c?.accounts.forEach((x) => { x.dayPnl ??= seedConfig.accounts.find((y) => y.id === x.id)?.dayPnl; });
        });
        return { ...cur, ...rest, notes: p.notes ?? (comments ? fromComments(comments) : cur.notes) };
      },
      // a connection attempt does not survive a reload: finish it
      onRehydrateStorage: () => (s) => { if (s) Object.entries(s.runtime.accounts).forEach(([id, st]) => { if (st === 'connecting') setTimeout(() => useApp.getState().connectAccount(id), 0); }); },
    },
  ),
);
