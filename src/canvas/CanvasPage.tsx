import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, useReactFlow, ConnectionLineType, useNodesInitialized, SelectionMode, ViewportPortal } from '@xyflow/react';
import type { Node, Edge, Connection, NodeChangeset, OnConnectStart } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './canvas.css';
import { CalendarDays } from 'lucide-react';
import { useApp } from '../store/app';
import { canLink, conflicts, diff, splitKey, groupPlatform } from '../store/logic';
import type { Validity } from '../store/logic';
import { CanvasCtx } from './ctx';
import type { CanvasCtxValue } from './ctx';
import { nodeTypes } from './nodes';
import { edgeTypes, SnapConnectionLine } from './edges';
import type { LinkData } from './edges';
import { Topbar } from '../shell/Topbar';
import { Toasts } from '../ui/Toasts';
import { Palette } from './Palette';
import { Comments } from './Comments';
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
  const [delPrompt, setDelPrompt] = useState<string | null>(null);
  const [modePrompt, setModePrompt] = useState(false);

  const changes = useMemo(() => diff(s.applied, s.draft), [s.applied, s.draft]);
  const conflictList = useMemo(() => (editing ? conflicts(s.draft) : []), [editing, s.draft]);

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
    cfg.groups.forEach((g) => m.set(`g:${g.id}`, canLink(cfg, connecting, `g:${g.id}`)));
    cfg.accounts.forEach((a) => m.set(`a:${a.id}`, canLink(cfg, connecting, `a:${a.id}`)));
    return m;
  }, [connecting, cfg]);

  const pendingNodes = useMemo(() => {
    const p = new Set<string>();
    if (!editing) return p;
    changes.forEach((c) => c.focus && !c.id.startsWith('nl-') && p.add(c.focus));
    return p;
  }, [changes, editing]);
  const conflictNodes = useMemo(() => new Set(conflictList.flatMap((c) => c.nodes)), [conflictList]);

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
    const d = useApp.getState().draft; const rt = useApp.getState().runtime.automations;
    const acc = d.accounts.find((a) => a.id === accId)!;
    const groups = [acc.groupId, groupId].filter(Boolean).map((g) => `g:${g}`);
    const ids = new Set<string>();
    d.links.forEach((l) => {
      if (!groups.includes(l.target)) return;
      const a = d.automations.find((x) => x.id === l.source);
      if (a && (a.kind === 'bot' || a.kind === 'signal') && (rt[a.id] === 'running' || rt[a.id] === 'enabled')) ids.add(a.id);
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
  // Mouse wheel zooms around the pointer (as in Figma), also over the floating panels, toolbar or comment pins,
  // unless the pointer is over a list that can still scroll that way.
  useEffect(() => {
    const el = wrap.current; if (!el || small) return;
    const onWheel = (e: WheelEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.react-flow')) return; // React Flow already handles it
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

  // Soft alignment snap (as in Figma): while dragging, an element's left, centre or right edge (and top, middle,
  // bottom) sticks to another element's when it comes within a few screen pixels, and a thin guide shows the match.
  const [guides, setGuides] = useState<{ v: { x: number; y1: number; y2: number }[]; h: { y: number; x1: number; x2: number }[] } | null>(null);
  // React Flow builds each drag step on the last (snapped) position, so remember the offset we added and take it
  // off again before measuring: the element keeps following the pointer and the snap never accumulates.
  const snapOff = useRef({ x: 0, y: 0 });
  const onNodesChange = useCallback((ch: NodeChangeset<Node>) => {
    const moving = ch.getByType('position').filter((c) => c.dragging && c.position);
    if (moving.length) {
      const o0 = snapOff.current;
      moving.forEach((c) => { c.position = { x: c.position!.x - o0.x, y: c.position!.y - o0.y }; });
      const ids = new Set(moving.map((c) => c.id));
      const box = (id: string, p?: { x: number; y: number }) => {
        const n = rf.getInternalNode(id); if (!n) return null;
        const pos = p ?? n.internals.positionAbsolute;
        return { x: pos.x, y: pos.y, w: n.measured.width ?? 0, h: n.measured.height ?? 0 };
      };
      // The dragged selection as one box.
      const bs = moving.map((c) => box(c.id, c.position)).filter(Boolean) as { x: number; y: number; w: number; h: number }[];
      if (bs.length) {
        const x1 = Math.min(...bs.map((b) => b.x)), y1 = Math.min(...bs.map((b) => b.y));
        const x2 = Math.max(...bs.map((b) => b.x + b.w)), y2 = Math.max(...bs.map((b) => b.y + b.h));
        const others = rf.getNodes().filter((n) => !ids.has(n.id)).map((n) => box(n.id)).filter(Boolean) as { x: number; y: number; w: number; h: number }[];
        const T = 6 / rf.getZoom();
        const xs = [x1, (x1 + x2) / 2, x2], ys = [y1, (y1 + y2) / 2, y2];
        // Edges match edges (start or end) and centres match centres.
        const pairs = (t: number[], v: number[]) => [[t[0], v[0]], [t[0], v[2]], [t[2], v[0]], [t[2], v[2]], [t[1], v[1]]];
        let bx: { d: number; at: number } | null = null, by: { d: number; at: number } | null = null;
        for (const o of others) {
          for (const [t, v] of pairs([o.x, o.x + o.w / 2, o.x + o.w], xs)) { const d = t - v; if (Math.abs(d) <= T && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, at: t }; }
          for (const [t, v] of pairs([o.y, o.y + o.h / 2, o.y + o.h], ys)) { const d = t - v; if (Math.abs(d) <= T && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, at: t }; }
        }
        const dx = bx?.d ?? 0, dy = by?.d ?? 0;
        if (dx || dy) moving.forEach((c) => { c.position = { x: c.position!.x + dx, y: c.position!.y + dy }; });
        snapOff.current = { x: dx, y: dy };
        // Guides span the dragged box and every element that shares the matched line.
        const sx1 = x1 + dx, sx2 = x2 + dx, sy1 = y1 + dy, sy2 = y2 + dy;
        const v = bx ? [(() => { const hit = others.filter((o) => [o.x, o.x + o.w / 2, o.x + o.w].some((t) => Math.abs(t - bx!.at) < 0.5));
          return { x: bx!.at, y1: Math.min(sy1, ...hit.map((o) => o.y)), y2: Math.max(sy2, ...hit.map((o) => o.y + o.h)) }; })()] : [];
        const h = by ? [(() => { const hit = others.filter((o) => [o.y, o.y + o.h / 2, o.y + o.h].some((t) => Math.abs(t - by!.at) < 0.5));
          return { y: by!.at, x1: Math.min(sx1, ...hit.map((o) => o.x)), x2: Math.max(sx2, ...hit.map((o) => o.x + o.w)) }; })()] : [];
        setGuides(v.length || h.length ? { v, h } : null);
      }
    } else if (ch.getByType('position').some((c) => !c.dragging)) { setGuides(null); snapOff.current = { x: 0, y: 0 }; }
    setNodes((nds) => ch.applyTo(nds));
  }, [rf]);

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
  const onConnectEnd = useCallback(() => useApp.getState().setConnecting(null), []);
  const onConnect = useCallback((c: Connection) => {
    if (!c.targetHandle) return;
    const ok = useApp.getState().addLink(c.source, c.targetHandle);
    if (!ok) useApp.getState().toast({ tone: 'error', title: 'This link is not allowed' });
  }, []);
  const isValidConnection = useCallback((c: Connection | Edge) => !!c.targetHandle && canLink(useApp.getState().draft, c.source, c.targetHandle as string).ok, []);

  // --- keyboard
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const st = useApp.getState();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && st.mode === 'edition') { e.preventDefault(); if (e.shiftKey) st.redo(); else st.undo(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && st.mode === 'edition') { e.preventDefault(); st.redo(); }
      if (e.key === 'Escape' && (st.openComment || st.commentDraft)) { st.setOpenComment(null); return; }
      if (e.key === 'Escape' && st.tool === 'comment') { st.setTool('select'); return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); st.setCanvasSearch(!st.canvasSearch); return; }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'c') st.setTool(st.tool === 'comment' ? 'select' : 'comment');
      if (e.key === 'Escape') { st.select(null); setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n))); }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'v') st.setTool('select');
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'h') st.setTool('pan');
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.mode === 'edition' && st.selection) {
        if (st.selection.kind === 'edge') st.removeLink(st.selection.id); else setDelPrompt(st.selection.id);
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

  const dragAcc = accDrag ? s.draft.accounts.find((a) => a.id === accDrag.accId) : null;

  return (
    <CanvasCtx.Provider value={ctx}>
      <Topbar crumb="Canvas" sub={selName} search searchOn={s.canvasSearch} onSearch={() => s.setCanvasSearch(!s.canvasSearch)} right={
        <button className={`btn${s.calendarOpen ? ' dark' : ''}`} onClick={() => s.setCalendarOpen(!s.calendarOpen)}><CalendarDays size={16} strokeWidth={1} />Calendar</button>
      } />
      <div className="content">
        <div ref={wrap} className={`cv${editing ? ' editing' : ''}${connecting ? ' connecting' : ''}${s.tool === 'select' ? ' select' : ''}${s.tool === 'comment' ? ' commenting' : ''}`}>
          <ReactFlow
            nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onNodeDragStart={() => { snapOff.current = { x: 0, y: 0 }; }}
            onNodeDragStop={(e, n, dragged) => {
              setGuides(null); snapOff.current = { x: 0, y: 0 };
              // Save every node that moved together, not only the one under the pointer.
              useApp.getState().moveNodes((dragged?.length ? dragged : [n]).map((x) => ({ id: x.id, position: x.position })));
              if (n.type === 'account' && editing) {
                const el = document.elementsFromPoint((e as MouseEvent).clientX, (e as MouseEvent).clientY).find((x) => (x as HTMLElement).dataset?.dropGroup) as HTMLElement | undefined;
                if (el?.dataset.dropGroup) attemptMove(n.id, el.dataset.dropGroup);
              }
            }}
            onNodeClick={(e, n) => {
              if (useApp.getState().tool !== 'comment') return s.select({ kind: 'node', id: n.id });
              const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
              s.setCommentDraft({ x: p.x - n.position.x, y: p.y - n.position.y, nodeId: n.id });
            }}
            onEdgeClick={(_, e) => !e.id.startsWith('rm-') && s.select({ kind: 'edge', id: e.id })}
            onPaneClick={(e) => {
              if (useApp.getState().tool !== 'comment') { s.select(null); s.setOpenComment(null); return; }
              if (s.commentDraft || s.openComment) { s.setOpenComment(null); return; }
              s.setCommentDraft(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
            }}
            onConnect={onConnect} onConnectStart={onConnectStart} onConnectEnd={onConnectEnd}
            isValidConnection={isValidConnection}
            connectionLineType={ConnectionLineType.Bezier}
            connectionLineComponent={SnapConnectionLine}
            connectionRadius={48}
            nodesDraggable={!s.locked && s.tool !== 'comment'}
            nodesConnectable={editing}
            panOnDrag={s.tool === 'pan' || small ? true : [1, 2]}
            selectionOnDrag={s.tool === 'select' && !small}
            elementsSelectable={s.tool !== 'comment'}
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
            {guides && (
              <ViewportPortal>
                {guides.v.map((g, i) => <div key={`v${i}`} className="snap-guide v" style={{ transform: `translate(${g.x}px, ${g.y1 - 12}px)`, height: g.y2 - g.y1 + 24, width: 1 / rf.getZoom(), marginLeft: -0.5 / rf.getZoom() }} />)}
                {guides.h.map((g, i) => <div key={`h${i}`} className="snap-guide h" style={{ transform: `translate(${g.x1 - 12}px, ${g.y}px)`, width: g.x2 - g.x1 + 24, height: 1 / rf.getZoom(), marginTop: -0.5 / rf.getZoom() }} />)}
              </ViewportPortal>
            )}
          </ReactFlow>
          {(editing || small) && <Palette mobile={small} />}
          <Comments />
          <RightColumn changes={changes} conflicts={conflictList} />
          {small ? <MobileControls mode={mode} onMode={switchMode} /> : <Toolbar mode={mode} onMode={switchMode} />}
          {s.calendarOpen && <CalendarDock />}
          {small && <Toasts />}
        </div>
      </div>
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
                <KindIcon kind={a.kind} size={16} /><span style={{ fontWeight: 500 }}>{a.name}</span><span className="help" style={{ marginLeft: 'auto' }}>{s.runtime.automations[id]}</span>
              </div>); })}
          </div>
          <div className="actions">
            <button className="btn" onClick={() => setMovePrompt(null)}>Cancel</button>
            <button className="btn dark" onClick={() => {
              movePrompt.blockers.forEach((id) => { const a = s.draft.automations.find((x) => x.id === id)!; s.setAutoState(id, a.kind === 'bot' ? 'stopped' : 'disabled'); });
              s.moveAccount(movePrompt.accId, movePrompt.groupId, movePrompt.at);
              s.select({ kind: 'node', id: movePrompt.accId });
              s.toast({ tone: 'info', title: `Stopped ${movePrompt.blockers.length} and moved the account`, detail: 'The move stays in the draft until you press Apply.' });
              setMovePrompt(null);
            }}>Stop {movePrompt.blockers.length} and move</button>
          </div>
        </Modal>
      )}
      {small && <MobileIntro />}
      {delPrompt && <DeletePrompt id={delPrompt} onClose={() => setDelPrompt(null)} />}
      {modePrompt && (
        <Modal onClose={() => setModePrompt(false)}>
          <h3>Switch to Action with {changes.length} unapplied change{changes.length === 1 ? '' : 's'}?</h3>
          <p className="sub">Action shows the applied configuration. Your draft stays here and comes back when you return to Edition.</p>
          <div className="actions">
            <button className="btn" onClick={() => setModePrompt(false)}>Stay in Edition</button>
            <button className="btn" onClick={async () => { setModePrompt(false); await s.apply(); if (!useApp.getState().applyError) s.setMode('action'); }}>Apply and switch</button>
            <button className="btn dark" onClick={() => { setModePrompt(false); s.setMode('action'); }}>Switch to Action</button>
          </div>
        </Modal>
      )}
    </CanvasCtx.Provider>
  );
}

export function DeletePrompt({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useApp();
  const d = s.draft;
  const g = d.groups.find((x) => x.id === id);
  const a = d.accounts.find((x) => x.id === id);
  const au = d.automations.find((x) => x.id === id);
  const name = g?.name ?? a?.name ?? au?.name;
  const links = d.links.filter((l) => l.source === id || l.target === `a:${id}` || l.target === `g:${id}`).length;
  const members = g ? d.accounts.filter((x) => x.groupId === id).length : 0;
  return (
    <Modal onClose={onClose}>
      <h3>Remove «{name}»?</h3>
      <p className="sub">
        {g && `Its ${members} account${members === 1 ? '' : 's'} stay on the canvas outside any group. `}
        {links > 0 && `${links} link${links === 1 ? '' : 's'} will be removed. `}
        The removal stays in the draft until you press Apply.
      </p>
      <div className="actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn solid-red" onClick={() => { s.removeElement(id); onClose(); }}>Remove</button>
      </div>
    </Modal>
  );
}
