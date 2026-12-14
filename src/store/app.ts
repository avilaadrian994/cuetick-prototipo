import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Config, Runtime, XY, Automation, Account, AccountStatus, RunState } from '../data/types';
import { seedConfig, seedLayout, seedRuntime } from '../data/seed';
import { clone, conflicts, uid, canLink, diff } from './logic';

export type Mode = 'edition' | 'action';
export interface CommentMsg { id: string; author: string; text: string; at: number }
export interface CommentThread { id: string; x: number; y: number; nodeId?: string; resolved: boolean; resolvedBy?: string; resolvedAt?: number; msgs: CommentMsg[] }
export type Selection = { kind: 'node' | 'edge'; id: string } | null;
export interface Toast { id: string; tone: 'success' | 'warning' | 'error' | 'info'; title: string; detail?: string; lines?: { text: string; tone?: 'error' | 'ok' }[] }

interface AuthState { status: 'out' | 'in' | 'locked'; email: string; name: string; failed: number; lockUntil: number; password: string }

interface State {
  auth: AuthState;
  applied: Config;
  draft: Config;
  runtime: Runtime;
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
  tool: 'pan' | 'select' | 'comment';
  comments: CommentThread[];
  openComment: string | null;
  commentFilter: 'open' | 'resolved' | 'all';
  setCommentFilter: (f: 'open' | 'resolved' | 'all') => void;
  canvasSearch: boolean;
  setCanvasSearch: (b: boolean) => void;
  commentDraft: { x: number; y: number; nodeId?: string } | null;
  setCommentDraft: (d: { x: number; y: number; nodeId?: string } | null) => void;
  setOpenComment: (id: string | null) => void;
  addComment: (c: { x: number; y: number; nodeId?: string; text: string }) => string;
  replyComment: (id: string, text: string) => void;
  resolveComment: (id: string, resolved: boolean) => void;
  deleteComment: (id: string) => void;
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
  setTool: (t: 'pan' | 'select' | 'comment') => void;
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
  addAccount: (a: Omit<Account, 'id' | 'balance' | 'equity' | 'currency' | 'linkedSymbols'>, at: XY) => string;
  removeElement: (id: string) => void;
  /** Removes several elements (and links) in one step, so a single Undo brings them all back. */
  removeElements: (ids: string[], linkIds?: string[]) => void;
  moveAccount: (accId: string, groupId: string | null, at?: XY) => void;
  duplicateGroup: (id: string) => void;
  discard: () => void;
  apply: () => Promise<void>;

  // immediate (runtime) actions
  setAccountStatus: (id: string, s: AccountStatus) => void;
  connectAccount: (id: string) => void;
  setAutoState: (id: string, s: RunState) => void;
  closeAll: () => { positions: number; orders: number };
  resetDemo: () => void;
  completeSetup: (k: string) => void;
  setSettings: (fn: (s: State['settings']) => void) => void;
}

const initial = () => ({
  applied: clone(seedConfig),
  draft: clone(seedConfig),
  runtime: clone(seedRuntime),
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
  tool: 'select' as 'pan' | 'select' | 'comment',
  openComment: null as string | null,
  commentFilter: 'open' as 'open' | 'resolved' | 'all',
  canvasSearch: false,
  commentDraft: null as { x: number; y: number; nodeId?: string } | null,
  comments: [{ id: 'c-demo', x: 262, y: -8, nodeId: 'g-ic', resolved: false, msgs: [
    { id: 'c-demo-1', author: 'Alex Rivera', text: 'Should live-scalp stay in this group while it is disconnected?', at: Date.now() - 1000 * 60 * 60 * 3 },
  ] }, { id: 'c-demo2', x: 120, y: -8, nodeId: 'g-ic', resolved: true, resolvedBy: 'Jordan Lee', resolvedAt: Date.now() - 1000 * 60 * 60 * 26, msgs: [
    { id: 'c-demo2-1', author: 'Alex Rivera', text: 'Rename this group so it matches the broker account.', at: Date.now() - 1000 * 60 * 60 * 30 },
    { id: 'c-demo2-2', author: 'Jordan Lee', text: 'Done, renamed.', at: Date.now() - 1000 * 60 * 60 * 26 },
  ] }] as CommentThread[],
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

      setMode: (mode) => set({ mode, connecting: null }),
      select: (selection) => set({ selection }),
      setConnecting: (connecting) => set({ connecting }),
      setDraggingAccount: (draggingAccount) => set({ draggingAccount }),
      setTool: (tool) => set({ tool }),
      setCanvasSearch: (canvasSearch) => set({ canvasSearch }),
      setOpenComment: (openComment) => set({ openComment, commentDraft: null }),
      setCommentFilter: (commentFilter) => set({ commentFilter }),
      setCommentDraft: (commentDraft) => set({ commentDraft, openComment: null }),
      addComment: ({ x, y, nodeId, text }) => {
        const id = `c-${Date.now().toString(36)}`;
        set((s) => ({ comments: [...s.comments, { id, x, y, nodeId, resolved: false, msgs: [{ id: `${id}-1`, author: s.auth.name, text, at: Date.now() }] }], openComment: id, commentDraft: null }));
        return id;
      },
      replyComment: (id, text) => set((s) => ({ comments: s.comments.map((c) => (c.id === id ? { ...c, msgs: [...c.msgs, { id: `${id}-${c.msgs.length + 1}`, author: s.auth.name, text, at: Date.now() }] } : c)) })),
      resolveComment: (id, resolved) => set((s) => ({ comments: s.comments.map((c) => (c.id === id ? { ...c, resolved, resolvedBy: resolved ? s.auth.name : undefined, resolvedAt: resolved ? Date.now() : undefined } : c)), openComment: resolved && s.commentFilter === 'open' ? null : s.openComment })),
      deleteComment: (id) => set((s) => ({ comments: s.comments.filter((c) => c.id !== id), openComment: s.openComment === id ? null : s.openComment })),
      setLocked: (locked) => set({ locked }),
      setCalendarOpen: (calendarOpen) => set({ calendarOpen }),
      setDzOpen: (dzOpen) => set({ dzOpen }),
      moveNode: (id, p) => set((s) => ({ layout: { ...s.layout, [id]: p } })),
      moveNodes: (ps) => set((s) => ({ layout: { ...s.layout, ...Object.fromEntries(ps.map((n) => [n.id, n.position])) } })),
      toast: (t) => {
        const id = uid('t');
        set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
        setTimeout(() => get().dismissToast(id), t.tone === 'error' ? 9000 : 5000);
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
        const v = canLink(get().draft, source, target);
        if (!v.ok) return false;
        const id = uid('l');
        get().edit((d) => { d.links.push({ id, source, target }); });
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
        if (kind === 'bot') Object.assign(a, { platform: 'MT5', version: '1.5.0', executionMode: 'Dry Run', tradeManagement: 'Own trades', params: { lotSize: 0.1, maxOpen: 1 } });
        if (kind === 'signal') Object.assign(a, { sign: '', timeout: 2 });
        if (kind === 'calendar') a.rules = [];
        if (kind === 'station') Object.assign(a, { unit: 'Lots', confirmBeforeSubmit: false, destinations: [] });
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
      addAccount: (acc, at) => {
        const id = uid('acc');
        get().edit((d) => { d.accounts.push({ ...acc, id, balance: 20000 + Math.round(Math.random() * 8) * 5000, equity: 0, currency: 'USD', linkedSymbols: [] }); const x = d.accounts[d.accounts.length - 1]; x.equity = x.balance; });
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
          }
        });
        set({ selection: null });
      },
      moveAccount: (accId, groupId, at) => {
        const acc = get().draft.accounts.find((a) => a.id === accId);
        if (!acc || acc.groupId === groupId) return;
        get().edit((d) => {
          const a = d.accounts.find((x) => x.id === accId)!;
          a.groupId = groupId;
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
        const errs = conflicts(get().draft);
        if (errs.length) {
          set({ applyError: errs.map((e) => e.text) });
          return;
        }
        const n = diff(get().applied, get().draft).length;
        set({ applying: true });
        await new Promise((r) => setTimeout(r, 900));
        set((s) => {
          // bots whose config changed keep running state; new accounts stay disconnected
          return { applied: clone(s.draft), applying: false, applyError: null, past: [], future: [] };
        });
        get().toast({ tone: 'success', title: 'Configuration applied', detail: n === 1 ? '1 change is now live.' : `${n} changes are now live.` });
      },

      setAccountStatus: (id, st) => set((s) => ({ runtime: { ...s.runtime, accounts: { ...s.runtime.accounts, [id]: st } } })),
      connectAccount: (id) => {
        get().setAccountStatus(id, 'reconnecting');
        setTimeout(() => {
          if (get().runtime.accounts[id] === 'reconnecting') get().setAccountStatus(id, 'connected');
        }, 1600);
      },
      setAutoState: (id, st) => set((s) => ({ runtime: { ...s.runtime, automations: { ...s.runtime.automations, [id]: st } } })),
      closeAll: () => ({ positions: 5, orders: 2 }),
      resetDemo: () => set({ ...initial() }),
      completeSetup: (k) => set((s) => ({ setupDone: s.setupDone.includes(k) ? s.setupDone : [...s.setupDone, k] })),
      setSettings: (fn) => { const n = clone(get().settings); fn(n); set({ settings: n }); },
    }),
    {
      name: 'cuetick-proto-v1',
      partialize: (s) => ({ auth: s.auth, applied: s.applied, draft: s.draft, runtime: s.runtime, layout: s.layout, comments: s.comments, mode: s.mode, settings: s.settings, setupDone: s.setupDone }),
    },
  ),
);
