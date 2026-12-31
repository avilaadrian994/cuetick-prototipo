import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, useReactFlow, ConnectionLineType, useNodesInitialized, SelectionMode, useViewport } from '@xyflow/react';
import type { FinalConnectionState, Node, Edge, Connection, NodeChangeset, OnConnectStart } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './canvas.css';
import { CalendarDays } from 'lucide-react';
import { useApp } from '../store/app';
import { wallNow } from '../store/rules';
import { autoState, canLink, blockers, diff, splitKey, groupPlatform } from '../store/logic';
import type { Validity } from '../store/logic';
import { CanvasCtx } from './ctx';
import type { CanvasCtxValue } from './ctx';
import { nodeTypes } from './nodes';
import { edgeTypes, SnapConnectionLine } from './edges';
import type { LinkData } from './edges';
import { Topbar } from '../shell/Topbar';
import { Toasts } from '../ui/Toasts';
import { Palette } from './Palette';
import { Notes } from './Notes';
import { Toolbar } from './Toolbar';
import { RightColumn } from './RightColumn';
import { CalendarDock } from './CalendarDock';
import { Modal } from '../ui/Modal';
import { KindIcon } from './icons';
import { useBp } from '../shell/useBp';
import { MobileControls, MobileIntro } from './Mobile';

export default function CanvasPage() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}

export const FIT = { padding: { top: '40px', left: '110px', right: '420px', bottom: '110px' }, maxZoom: 1 } as const;
// Smaller screens: the panels sit at the bottom (tablet, phone) or the side (phone landscape).
export const fitFor = (bp: string) =>
  bp === 'tab' ? { padding: { top: '40px', left: '100px', right: '40px', bottom: '40%' }, maxZoom: 1 } as const
  : bp === 'phone' ? { padding: { top: '70px', left: '16px', right: '16px', bottom: '55%' }, maxZoom: 1 } as const
  : bp === 'land' ? { padding: { top: '56px', left: '72px', right: '320px', bottom: '16px' }, maxZoom: 1 } as const
  : FIT;

/** Node tooltips keep their size on screen at any zoom. */
function ZoomVar() {
  const { zoom: z } = useViewport();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { ref.current?.parentElement?.style.setProperty('--inv', String(1 / z)); }, [z]);
  return <span ref={ref} hidden />;
}

type MovePrompt = { accId: string; groupId: string | null; at?: { x: number; y: number }; blockers: string[] } | null;

function CanvasInner() {
  const s = useApp();
  const { mode, selection, connecting } = s;
  const editing = mode === 'edition';
  const bp = useBp();
  const small = bp === 'phone' || bp === 'land';
  const cfg = editing ? s.draft : s.applied;
  const rf = useReactFlow();
  const wrap = useRef<HTMLDivElement>(null);
  const [accDrag, setAccDrag] = useState<{ accId: string; over: string | null; x: number; y: number } | null>(null);
  const [movePrompt, setMovePrompt] = useState<MovePrompt>(null);
  const [delPrompt, setDelPrompt] = useState<{ ids: string[]; links: string[] } | null>(null);
  const [modePrompt, setModePrompt] = useState(false);

  const changes = useMemo(() => diff(s.applied, s.draft), [s.applied, s.draft]);
  const conflictList = useMemo(() => (editing ? blockers(s.draft, s.applied, s.runtime, s.packages, wallNow(s.settings.tz)) : []), [editing, s.draft, s.applied, s.runtime, s.packages, s.settings.tz]);

  // --- derived selection relations
  const rel = useMemo(() => {
    const nodes = new Set<string>(); const keys = new Set<string>(); const edges = new Set<string>();
    if (!selection) return { nodes, keys, edges };
    const accKeyOf = (id: string) => `a:${id}`;
    if (selection.kind === 'edge') {
      const l = cfg.links.find((x) => x.id === selection.id);
      if (l) { nodes.add(l.source); keys.add(l.target); edges.add(l.id); }
      return { nodes, keys, edges };
    }
    const id = selection.id;
    const isAuto = cfg.automations.some((a) => a.id === id);
    const grp = cfg.groups.find((g) => g.id === id);
    const acc = cfg.accounts.find((a) => a.id === id);
    cfg.links.forEach((l) => {
      let hit = false;
      if (isAuto && l.source === id) hit = true;
      if (grp) { const [t, tid] = splitKey(l.target); if ((t === 'g' && tid === id) || (t === 'a' && cfg.accounts.find((a) => a.id === tid)?.groupId === id)) hit = true; }
      if (acc && (l.target === accKeyOf(acc.id) || (acc.groupId && l.target === `g:${acc.groupId}`))) hit = true;
      if (hit) { edges.add(l.id); nodes.add(l.source); keys.add(l.target); }
    });
    if (grp) keys.add(`g:${grp.id}`);
    return { nodes, keys, edges };
  }, [selection, cfg]);

  const linkTargets = useMemo(() => {
    if (!connecting) return null;
    const m = new Map<string, Validity>();
    const now = wallNow(s.settings.tz);
    cfg.groups.forEach((g) => m.set(`g:${g.id}`, canLink(cfg, connecting, `g:${g.id}`, now)));
    cfg.accounts.forEach((a) => m.set(`a:${a.id}`, canLink(cfg, connecting, `a:${a.id}`, now)));
    return m;
  }, [connecting, cfg, s.settings.tz]);

  const pendingNodes = useMemo(() => {
    const p = new Set<string>();
    if (!editing) return p;
    changes.forEach((c) => c.focus && !c.id.startsWith('nl-') && p.add(c.focus));
    return p;
  }, [changes, editing]);
  const conflictNodes = useMemo(() => new Set(conflictList.filter((c) => !c.field).flatMap((c) => c.nodes)), [conflictList]);

  // --- account drag between groups (4205)
  const dragRef = useRef<{ accId: string; sx: number; sy: number; active: boolean } | null>(null);
  const validGroups = useCallback((accId: string) => {
    const acc = s.draft.accounts.find((a) => a.id === accId);
    const v = new Set<string>();
    s.draft.groups.forEach((g) => {
      const gp = groupPlatform(s.draft, g.id);
      if (g.id !== acc?.groupId && (gp === 'Unknown' || gp === acc?.platform)) v.add(g.id);
    });
    return v;
  }, [s.draft]);

  const blockersFor = useCallback((accId: string, groupId: string | null) => {
    const d = useApp.getState().draft; const rt = useApp.getState().runtime;
    const acc = d.accounts.find((a) => a.id === accId)!;
    const groups = [acc.groupId, groupId].filter(Boolean).map((g) => `g:${g}`);
    const ids = new Set<string>();
    d.links.forEach((l) => {
      if (!groups.includes(l.target)) return;
      const a = d.automations.find((x) => x.id === l.source);
      if (a && (a.kind === 'bot' || a.kind === 'signal') && ['running', 'enabled'].includes(autoState(d, rt, a.id))) ids.add(a.id);
    });
    return [...ids];
  }, []);

  const attemptMove = useCallback((accId: string, groupId: string | null, at?: { x: number; y: number }) => {
    const st = useApp.getState();
    const acc = st.draft.accounts.find((a) => a.id === accId);
    if (!acc || acc.groupId === groupId) return;
    if (groupId) {
      const gp = groupPlatform(st.draft, groupId);
      if (gp !== 'Unknown' && gp !== acc.platform) {
        st.toast({ tone: 'error', title: 'Groups are homogeneous', detail: `${acc.name} is ${acc.platform}; this group is ${gp}.` });
        return;
      }
    }
    const blockers = blockersFor(accId, groupId);
    if (blockers.length) { setMovePrompt({ accId, groupId, at, blockers }); return; }
    st.moveAccount(accId, groupId, at);
    st.select({ kind: 'node', id: accId });
    const gname = groupId ? st.draft.groups.find((g) => g.id === groupId)?.name : 'outside any group';
    st.toast({ tone: 'info', title: `${acc.name} moved ${groupId ? 'to ' + gname : gname}`, detail: 'It stays in the draft until you press Apply.' });
  }, [blockersFor]);

  const startAccountDrag = useCallback((accId: string, e: React.PointerEvent) => {
    dragRef.current = { accId, sx: e.clientX, sy: e.clientY, active: false };
    const valid = validGroups(accId);
    const move = (ev: PointerEvent) => {
      const d = dragRef.current; if (!d) return;
      if (!d.active && Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 5) return;
      d.active = true;
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const over = (el?.closest('[data-drop-group]') as HTMLElement | null)?.dataset.dropGroup ?? null;
      setAccDrag({ accId, over, x: ev.clientX, y: ev.clientY });
      void valid;
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const d = dragRef.current; dragRef.current = null;
      setAccDrag(null);
      if (!d?.active) return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const over = (el?.closest('[data-drop-group]') as HTMLElement | null)?.dataset.dropGroup ?? null;
      if (over) attemptMove(accId, over);
      else if (el?.closest('.react-flow__pane')) attemptMove(accId, null, rf.screenToFlowPosition({ x: ev.clientX - 20, y: ev.clientY - 30 }));
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }, [validGroups, attemptMove, rf]);

  const accountDrag = useMemo(() => (accDrag ? { accId: accDrag.accId, valid: validGroups(accDrag.accId), over: accDrag.over } : null), [accDrag, validGroups]);

  // --- nodes & edges
  const derivedNodes = useMemo<Node[]>(() => {
    const sel = selection?.kind === 'node' ? selection.id : null;
    const L = s.layout;
    const pos = (id: string, i: number) => L[id] ?? { x: 540, y: 900 + i * 90 };
    return [
      ...cfg.automations.map((a, i) => ({ id: a.id, type: 'auto', position: pos(a.id, i), data: { id: a.id }, selected: sel === a.id })),
      ...cfg.groups.map((g, i) => ({ id: g.id, type: 'grp', position: pos(g.id, i), data: { id: g.id }, selected: sel === g.id, dragHandle: '.hd' })),
      ...cfg.accounts.filter((a) => !a.groupId).map((a, i) => ({ id: a.id, type: 'account', position: pos(a.id, i), data: { id: a.id }, selected: sel === a.id })),
    ];
  }, [cfg, s.layout, selection]);

  const [nodes, setNodes] = useState<Node[]>(derivedNodes);
  const inited = useNodesInitialized();
  const didFit = useRef(false);
  // Mouse wheel zooms around the pointer (as in Figma), also over the palette, toolbar or note pins,
  // unless the pointer is over a list that can still scroll that way.
  useEffect(() => {
    const el = wrap.current; if (!el || small) return;
    const onWheel = (e: WheelEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.react-flow')) return; // React Flow already handles it
      // Over the right column, the calendar preview or a modal the canvas never zooms: the wheel only scrolls them.
      if (t.closest('.right-col, .cal-dock, .scrim')) return;
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      let dx = e.deltaX * k, dy = e.deltaY * k;
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      for (let n: HTMLElement | null = t; n && n !== el; n = n.parentElement) {
        const cs = getComputedStyle(n);
        const canY = /(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1;
        const canX = /(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 1;
        if (canY && dy && (dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0)) return;
        if (canX && dx && (dx > 0 ? n.scrollLeft + n.clientWidth < n.scrollWidth - 1 : n.scrollLeft > 0)) return;
      }
      e.preventDefault();
      const vp = rf.getViewport();
      {
        const box = el.getBoundingClientRect();
        const px = e.clientX - box.left, py = e.clientY - box.top;
        const zoom = Math.min(2, Math.max(0.3, vp.zoom * Math.pow(2, -dy * 0.002)));
        rf.setViewport({ zoom, x: px - ((px - vp.x) * zoom) / vp.zoom, y: py - ((py - vp.y) * zoom) / vp.zoom });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [rf, small]);

  useEffect(() => { if (inited && !didFit.current) { didFit.current = true; requestAnimationFrame(() => rf.fitView(fitFor(bp))); } }, [inited, rf, bp]);
  // Keep React Flow's own selection (box or Shift-click can select several nodes) unless the app changed the selection.
  const lastSel = useRef<string | null>(null);
  useEffect(() => {
    const selKey = selection ? `${selection.kind}:${selection.id}` : null;
    const selChanged = selKey !== lastSel.current;
    lastSel.current = selKey;
    setNodes((prev) => derivedNodes.map((n) => {
      const p = prev.find((x) => x.id === n.id);
      return p ? { ...n, selected: selChanged ? n.selected : p.selected, measured: p.measured, width: p.width, height: p.height } : n;
    }));
  }, [derivedNodes, selection]);

  const onNodesChange = useCallback((ch: NodeChangeset<Node>) => {
    setNodes((nds) => ch.applyTo(nds));
  }, []);

  const edges = useMemo<Edge[]>(() => {
    const targetOf = (c: typeof cfg, key: string) => {
      const [t, id] = splitKey(key);
      if (t === 'g') return { target: id, targetHandle: key };
      const acc = c.accounts.find((a) => a.id === id);
      if (!acc) return null;
      if (acc.groupId) {
        const g = c.groups.find((x) => x.id === acc.groupId);
        return g?.collapsed ? { target: acc.groupId, targetHandle: `g:${acc.groupId}` } : { target: acc.groupId, targetHandle: key };
      }
      return { target: id, targetHandle: key };
    };
    const appliedKeys = new Set(s.applied.links.map((l) => `${l.source}>${l.target}`));
    const draftKeys = new Set(cfg.links.map((l) => `${l.source}>${l.target}`));
    const conflictIds = new Set(conflictList.filter((c) => c.id.startsWith('bp-')).map((c) => c.id.slice(3)));
    const dimAll = !!connecting || !!accDrag;
    const out: Edge[] = [];
    cfg.links.forEach((l) => {
      const t = targetOf(cfg, l.target); if (!t) return;
      const state: LinkData['state'] = conflictIds.has(l.id) ? 'conflict' : editing && !appliedKeys.has(`${l.source}>${l.target}`) ? 'new' : 'normal';
      const relHit = rel.edges.has(l.id);
      out.push({ id: l.id, source: l.source, sourceHandle: 'out', ...t, type: 'link', selected: selection?.kind === 'edge' && selection.id === l.id, zIndex: relHit ? 10 : 5,
        data: { state, rel: relHit, dim: dimAll && !(connecting && l.source === connecting) } });
    });
    if (editing) s.applied.links.forEach((l) => {
      if (draftKeys.has(`${l.source}>${l.target}`)) return;
      if (!cfg.automations.some((a) => a.id === l.source)) return;
      const t = targetOf(cfg, l.target); if (!t) return;
      out.push({ id: `rm-${l.id}`, source: l.source, sourceHandle: 'out', ...t, type: 'link', selectable: false, zIndex: 4, data: { state: 'removed', rel: false, dim: dimAll } });
    });
    return out;
  }, [cfg, s.applied, editing, rel, selection, connecting, accDrag, conflictList]);

  // --- connecting (Edition only)
  const onConnectStart: OnConnectStart = useCallback((_e, p) => { if (p.nodeId && p.handleType === 'source') useApp.getState().setConnecting(p.nodeId); }, []);
  const onConnectEnd = useCallback((_: unknown, end: FinalConnectionState) => {
    const st = useApp.getState(); st.setConnecting(null);
    // Two calendar rules that cannot live together are not visible on the canvas: say which ones (R44).
    if (end.isValid || !end.fromNode || !end.toHandle?.id) return;
    const v = canLink(st.draft, end.fromNode.id, end.toHandle.id, wallNow(st.settings.tz));
    if (!v.ok && v.clash) st.toast({ tone: 'error', title: 'Link not created · rule conflict', detail: v.reason });
  }, []);
  const onConnect = useCallback((c: Connection) => {
    if (!c.targetHandle) return;
    const ok = useApp.getState().addLink(c.source, c.targetHandle);
    if (!ok) useApp.getState().toast({ tone: 'error', title: 'This link is not allowed' });
  }, []);
  const isValidConnection = useCallback((c: Connection | Edge) => !!c.targetHandle && canLink(useApp.getState().draft, c.source, c.targetHandle as string, wallNow(useApp.getState().settings.tz)).ok, []);

  // --- menu of a group: right click (dragging with it still pans), long press, or Ctrl and click on a Mac
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const press = useRef<{ id: string; x: number; y: number; hold?: number } | null>(null);
  const openMenu = (p: { id: string; x: number; y: number }) => { useApp.getState().select({ kind: 'node', id: p.id }); setMenu(p); };
  const groupAt = (t: EventTarget) => (editing && s.tool !== 'note' ? (t as HTMLElement).closest<HTMLElement>('.react-flow__node [data-drop-group]')?.dataset.dropGroup : undefined);
  const onPress = (e: React.PointerEvent) => {
    window.clearTimeout(press.current?.hold); press.current = null;
    const id = groupAt(e.target); if (!id || (e.pointerType === 'touch' ? !e.isPrimary || (e.target as HTMLElement).closest('button, .ar') : e.button !== 2)) return;
    const p = { id, x: e.clientX, y: e.clientY };
    press.current = { ...p, hold: e.pointerType === 'touch' ? window.setTimeout(() => { press.current = null; openMenu(p); }, 550) : undefined };
  };
  const onPressMove = (e: React.PointerEvent) => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) { window.clearTimeout(p.hold); press.current = null; } };
  const onPressEnd = (e: React.PointerEvent) => { const p = press.current; press.current = null; window.clearTimeout(p?.hold); if (p && e.button === 2) openMenu(p); };
  const rename = (id: string) => {
    useApp.getState().select({ kind: 'node', id });
    setTimeout(() => {
      document.querySelector<HTMLElement>('.inspector.collapsed .collapse-btn')?.click();
      setTimeout(() => { const el = document.querySelector<HTMLInputElement>('.inspector input[aria-label="Name"]'); el?.focus(); el?.select(); }, 30);
    }, 30);
  };

  // --- keyboard
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const st = useApp.getState();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && st.mode === 'edition') { e.preventDefault(); if (e.shiftKey) st.redo(); else st.undo(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && st.mode === 'edition') { e.preventDefault(); st.redo(); }
      const grp = st.mode === 'edition' && st.selection?.kind === 'node' && st.draft.groups.find((g) => g.id === st.selection!.id);
      if (grp && e.key === 'F2') { e.preventDefault(); rename(grp.id); return; }
      if (grp && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); st.duplicateGroup(grp.id); return; }
      if (e.key === 'Escape' && (st.openNote || st.noteDraft)) { st.setOpenNote(null); return; }
      if (e.key === 'Escape' && st.tool === 'note') { st.setTool('select'); return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); st.setCanvasSearch(!st.canvasSearch); return; }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'n') st.setTool(st.tool === 'note' ? 'select' : 'note');
      if (e.key === 'Escape') { st.select(null); setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n))); }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'v') st.setTool('select');
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'h') st.setTool('pan');
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.mode === 'edition') {
        // Several elements selected (box or Shift-click): one warning for all of them.
        const ids = rf.getNodes().filter((n) => n.selected).map((n) => n.id);
        const links = rf.getEdges().filter((x) => x.selected && !x.id.startsWith('rm-')).map((x) => x.id);
        if (ids.length + links.length > 1) { e.preventDefault(); setDelPrompt({ ids, links }); return; }
        if (!st.selection) return;
        if (st.selection.kind === 'edge') st.removeLink(st.selection.id); else setDelPrompt({ ids: [st.selection.id], links: [] });
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const ctx: CanvasCtxValue = {
    cfg, applied: s.applied, editing, relatedNodes: rel.nodes, relatedKeys: rel.keys, hasSelection: !!selection, linkTargets, connectingFrom: connecting,
    accountDrag, pendingNodes, conflictNodes, startAccountDrag,
  };

  const selName = (() => {
    if (!selection) return undefined;
    if (selection.kind === 'edge') return 'Link';
    return cfg.groups.find((g) => g.id === selection.id)?.name ?? cfg.accounts.find((a) => a.id === selection.id)?.name ?? cfg.automations.find((a) => a.id === selection.id)?.name;
  })();

  const switchMode = (m: 'edition' | 'action') => {
    if (m === mode) return;
    if (m === 'action' && changes.length) { setModePrompt(true); return; }
    s.setMode(m);
  };

  // With the calendar dock open, the bottom controls and the Danger Zone rise together (D27).
  useEffect(() => {
    document.documentElement.style.setProperty('--dock', s.calendarOpen && !small ? '302px' : '0px');
    return () => { document.documentElement.style.setProperty('--dock', '0px'); };
  }, [s.calendarOpen, small]);

  const dragAcc = accDrag ? s.draft.accounts.find((a) => a.id === accDrag.accId) : null;

  return (
    <CanvasCtx.Provider value={ctx}>
      <Topbar crumb="Canvas" sub={selName} search searchOn={s.canvasSearch} onSearch={() => s.setCanvasSearch(!s.canvasSearch)} right={
        <button className={`btn cal-btn${s.calendarOpen ? ' on' : ''}`} aria-pressed={s.calendarOpen} onClick={() => s.setCalendarOpen(!s.calendarOpen)}><CalendarDays size={16} strokeWidth={s.calendarOpen ? 1.5 : 1} />Calendar</button>
      } />
      <div className="content">
        <div ref={wrap} className={`cv${editing ? ' editing' : ''}${connecting ? ' connecting' : ''}${s.tool === 'select' ? ' select' : ''}${s.tool === 'note' ? ' noting' : ''}`}
          // The right button pans the canvas (panOnDrag), so the browser menu never opens here.
          // Text fields keep their native menu (copy, paste).
          onPointerDownCapture={onPress} onPointerMoveCapture={onPressMove} onPointerUpCapture={onPressEnd}
          onContextMenu={(e) => { const id = e.ctrlKey && e.button === 0 && groupAt(e.target); if (id) openMenu({ id, x: e.clientX, y: e.clientY }); if (!(e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) e.preventDefault(); }}>
          <ReactFlow
            nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onNodeDragStop={(e, n, dragged) => {
              // Save every node that moved together, not only the one under the pointer.
              useApp.getState().moveNodes((dragged?.length ? dragged : [n]).map((x) => ({ id: x.id, position: x.position })));
              if (n.type === 'account' && editing) {
                const el = document.elementsFromPoint((e as MouseEvent).clientX, (e as MouseEvent).clientY).find((x) => (x as HTMLElement).dataset?.dropGroup) as HTMLElement | undefined;
                if (el?.dataset.dropGroup) attemptMove(n.id, el.dataset.dropGroup);
              }
            }}
            onNodeClick={(e, n) => {
              if (useApp.getState().tool !== 'note') return s.select({ kind: 'node', id: n.id });
              const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
              s.setNoteDraft({ x: p.x - n.position.x, y: p.y - n.position.y, nodeId: n.id });
            }}
            onEdgeClick={(_, e) => !e.id.startsWith('rm-') && s.select({ kind: 'edge', id: e.id })}
            onPaneClick={(e) => {
              if (useApp.getState().tool !== 'note') { s.select(null); s.setOpenNote(null); return; }
              if (s.noteDraft || s.openNote) { s.setOpenNote(null); return; }
              s.setNoteDraft(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
            }}
            onConnect={onConnect} onConnectStart={onConnectStart} onConnectEnd={onConnectEnd}
            isValidConnection={isValidConnection}
            connectionLineType={ConnectionLineType.Bezier}
            connectionLineComponent={SnapConnectionLine}
            connectionRadius={48}
            nodesDraggable={!s.locked && s.tool !== 'note'}
            nodesConnectable={editing}
            panOnDrag={s.tool === 'pan' || small ? true : [1, 2]}
            selectionOnDrag={s.tool === 'select' && !small}
            elementsSelectable={s.tool !== 'note'}
            selectionMode={SelectionMode.Partial}
            panOnScroll={false}
            zoomOnScroll
            panActivationKeyCode="Space"
            multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
            elevateEdgesOnSelect
            zIndexMode="manual"
            minZoom={0.3} maxZoom={2}
            deleteKeyCode={null}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="var(--c-d3dadd)" />
          </ReactFlow>
          {(editing || small) && <Palette mobile={small} />}
          <Notes />
          <ZoomVar />
          <RightColumn changes={changes} conflicts={conflictList} />
          {small ? <MobileControls mode={mode} onMode={switchMode} /> : <Toolbar mode={mode} onMode={switchMode} />}
          {s.calendarOpen && <CalendarDock />}
          {small && <Toasts top={bp === 'phone' ? 66 : 24} />}
        </div>
      </div>
      {menu && editing && <GroupMenu at={menu} onClose={() => setMenu(null)} onRename={() => rename(menu.id)} onDuplicate={() => s.duplicateGroup(menu.id)} onDelete={() => setDelPrompt({ ids: [menu.id], links: [] })} />}
      {dragAcc && accDrag && (
        <div className="ghost" style={{ left: accDrag.x - 40, top: accDrag.y - 24 }}>
          <KindIcon kind="account" size={16} />
          <div><div style={{ fontSize: 13, fontWeight: 500 }}>{dragAcc.name}</div><div style={{ fontSize: 10.5, color: 'var(--c-5e686d)' }}>{dragAcc.platform} · {dragAcc.server}</div></div>
        </div>
      )}
      {movePrompt && (
        <Modal onClose={() => setMovePrompt(null)}>
          <h3>Stop single-platform automations first</h3>
          <p className="sub">Changing the members of a group needs the bots and signals that run on it stopped. Calendars and Trade Stations keep working.</p>
          <div style={{ display: 'grid', gap: 6 }}>
            {movePrompt.blockers.map((id) => { const a = s.draft.automations.find((x) => x.id === id)!; return (
              <div key={id} className="row" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '10px 12px', fontSize: 13 }}>
                <KindIcon kind={a.kind} size={16} /><span style={{ fontWeight: 500 }}>{a.name}</span><span className="help" style={{ marginLeft: 'auto' }}>{autoState(s.draft, s.runtime, id)}</span>
              </div>); })}
          </div>
          <div className="actions">
            <button className="btn" onClick={() => setMovePrompt(null)}>Cancel</button>
            <button className="btn dark" onClick={() => {
              s.moveAccount(movePrompt.accId, movePrompt.groupId, movePrompt.at, movePrompt.blockers);
              s.select({ kind: 'node', id: movePrompt.accId });
              s.toast({ tone: 'info', title: 'Account moved in the draft', detail: `${movePrompt.blockers.length === 1 ? 'The automation stops' : `The ${movePrompt.blockers.length} automations stop`} when you press Apply.` });
              setMovePrompt(null);
            }}>Stop {movePrompt.blockers.length} and move</button>
          </div>
        </Modal>
      )}
      {small && <MobileIntro />}
      {delPrompt && <DeletePrompt ids={delPrompt.ids} links={delPrompt.links} onClose={() => setDelPrompt(null)} />}
      {modePrompt && (
        <Modal onClose={() => setModePrompt(false)}>
          <h3>Switch to Action with {changes.length} unapplied change{changes.length === 1 ? '' : 's'}?</h3>
          <p className="sub">Action shows the applied configuration. Your draft stays here and comes back when you return to Edition.</p>
          <div className="actions">
            <button className="btn" onClick={() => setModePrompt(false)}>Stay in Edition</button>
            <button className="btn" disabled={conflictList.length > 0} title={conflictList[0]?.text} onClick={async () => { setModePrompt(false); await s.apply(); if (!useApp.getState().applyError) s.setMode('action'); }}>Apply and switch</button>
            <button className="btn dark" onClick={() => { setModePrompt(false); s.setMode('action'); }}>Switch to Action</button>
          </div>
        </Modal>
      )}
    </CanvasCtx.Provider>
  );
}

export function DeletePrompt({ ids, links: linkIds = [], onClose }: { ids: string[]; links?: string[]; onClose: () => void }) {
  const s = useApp();
  const d = s.draft;
  const items = ids.map((id) => {
    const g = d.groups.find((x) => x.id === id);
    const a = d.accounts.find((x) => x.id === id);
    const au = d.automations.find((x) => x.id === id);
    return { id, name: g?.name ?? a?.name ?? au?.name ?? id, group: !!g };
  });
  const gone = new Set(ids);
  // Every link that disappears: the selected ones plus those attached to a removed element.
  const links = d.links.filter((l) => linkIds.includes(l.id) || gone.has(l.source) || [...gone].some((id) => l.target === `a:${id}` || l.target === `g:${id}`)).length;
  const members = d.accounts.filter((x) => x.groupId && gone.has(x.groupId) && !gone.has(x.id)).length;
  const single = items.length === 1 && !linkIds.length;
  const total = items.length + (items.length ? 0 : linkIds.length);
  const title = single ? `Remove «${items[0].name}»?` : items.length ? `Remove ${items.length} elements?` : `Remove ${linkIds.length} links?`;
  return (
    <Modal onClose={onClose}>
      <h3>{title}</h3>
      {!single && items.length > 0 && (
        <ul className="del-list">
          {items.slice(0, 5).map((x) => <li key={x.id}>{x.name}</li>)}
          {items.length > 5 && <li className="more">and {items.length - 5} more</li>}
        </ul>
      )}
      <p className="sub">
        {members > 0 && `${members} account${members === 1 ? '' : 's'} from the removed group${items.filter((x) => x.group).length === 1 ? '' : 's'} stay on the canvas outside any group. `}
        {links > 0 && `${links} link${links === 1 ? '' : 's'} will be removed. `}
        The removal stays in the draft until you press Apply.
      </p>
      <div className="actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn solid-red" autoFocus onClick={() => { s.removeElements(ids, linkIds); onClose(); s.toast({ tone: 'info', title: single ? `«${items[0].name}» removed from the draft` : `${total} ${items.length ? 'elements' : 'links'} removed from the draft`, detail: 'Undo with Ctrl Z, or discard the draft.' }); }}>Remove</button>
      </div>
    </Modal>
  );
}

function GroupMenu({ at, onClose, onRename, onDuplicate, onDelete }: { at: { x: number; y: number }; onClose: () => void; onRename: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('button')?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      const l = [...(ref.current?.querySelectorAll('button') ?? [])]; const i = l.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus(); }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  const mac = /Mac|iP/.test(navigator.platform);
  const item = (label: string, key: string, go: () => void, red?: boolean) => <button role="menuitem" className={red ? 'red' : ''} onClick={() => { onClose(); go(); }}>{label}<kbd>{key}</kbd></button>;
  return (
    <>
      <div className="veil" onPointerDown={onClose} onContextMenu={(e) => e.preventDefault()} />
      <div ref={ref} className="menu gmenu" role="menu" style={{ left: Math.min(at.x, window.innerWidth - 236), top: Math.min(at.y, window.innerHeight - 160) }}>
        {item('Rename', 'F2', onRename)}{item('Duplicate', mac ? '⌘ D' : 'Ctrl D', onDuplicate)}<hr />{item('Delete group', mac ? '⌫' : 'Del', onDelete, true)}
      </div>
    </>
  );
}
