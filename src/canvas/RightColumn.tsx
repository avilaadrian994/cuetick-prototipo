import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBp } from '../shell/useBp';
import { ChevronDown, ChevronRight, ChevronUp, Loader2, Search, X } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';
import { KindIcon } from './icons';
import { accState, autoState, kindLabel } from '../store/logic';
import { useApp } from '../store/app';
import type { Change, Conflict } from '../store/logic';
import { Inspector } from './Inspector';
import { Toasts } from '../ui/Toasts';
import { NoteSheet, NotesPanel } from './Notes';

export function RightColumn({ changes, conflicts }: { changes: Change[]; conflicts: Conflict[] }) {
  const s = useApp();
  const [insC, setInsC] = useState(false);
  const [ovC, setOvC] = useState(false);
  const showPill = s.mode === 'edition' && (changes.length > 0 || !!s.applyError);
  const ref = useRef<HTMLDivElement>(null);
  const bp = useBp();
  const noteSheet = (bp === 'phone' || bp === 'land') && (!!s.noteDraft || !!s.openNote);
  const floatPill = bp === 'desk' || bp === 'tab';
  // Desktop and tablet: the unapplied-changes bar and the toasts below it float centred in the free space between the elements palette
  // (left) and the right-hand card (Overview, Inspector, search or comments). On tablet that card sits at the bottom,
  // so the right bound is the canvas edge.
  const [pillPos, setPillPos] = useState<{ left: number; maxW: number } | null>(null);
  const place = () => {
    const col = ref.current; const cv = col?.parentElement; if (!col || !cv) return;
    const box = cv.getBoundingClientRect();
    const rail = cv.querySelector('.palette .rail')?.getBoundingClientRect();
    const card = bp === 'desk' ? col.firstElementChild?.getBoundingClientRect() : undefined;
    const l = rail ? rail.right - box.left : 0;
    const r = card && card.width ? card.left - box.left : box.width;
    const left = Math.round((l + r) / 2), maxW = Math.max(240, Math.round(r - l - 32));
    setPillPos((p) => (p && p.left === left && p.maxW === maxW ? p : { left, maxW }));
  };
  useLayoutEffect(place);
  useEffect(() => {
    const col = ref.current; const cv = col?.parentElement; if (!col || !cv) return;
    const ro = new ResizeObserver(() => place());
    ro.observe(cv); ro.observe(col);
    return () => ro.disconnect();
  });
  // Phone: tell the Danger Zone and the + button how tall the bottom sheet is. Landscape: how wide the side panel is.
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const root = document.documentElement;
    const ro = new ResizeObserver(() => {
      const shell = document.querySelector('.shell');
      const r = el.getBoundingClientRect();
      root.style.setProperty('--sheet-h', shell?.classList.contains('bp-phone') ? `${Math.round(r.height)}px` : '0px');
      root.style.setProperty('--panel-w', shell?.classList.contains('bp-land') ? `${Math.round(r.width)}px` : '0px');
    });
    ro.observe(el);
    return () => { ro.disconnect(); root.style.setProperty('--sheet-h', '0px'); root.style.setProperty('--panel-w', '0px'); };
  }, []);
  return (
    <>
    {floatPill && (
      <div className="upill-float" style={pillPos ? { left: pillPos.left, maxWidth: pillPos.maxW } : { visibility: 'hidden' }}>
        {showPill && <UnappliedPill changes={changes} conflicts={conflicts} />}
        <Toasts inline />
      </div>
    )}
    <div className="right-col" ref={ref}>
      {showPill && !floatPill && <UnappliedPill changes={changes} conflicts={conflicts} />}
      {!s.dzOpen && (noteSheet ? <NoteSheet /> : s.tool === 'note' ? <NotesPanel /> : s.canvasSearch ? <CanvasSearch /> : s.selection ? <Inspector collapsed={insC} onToggle={() => setInsC(!insC)} /> : <Overview collapsed={ovC} onToggle={() => setOvC(!ovC)} />)}
    </div>
    </>
  );
}

function UnappliedPill({ changes, conflicts }: { changes: Change[]; conflicts: Conflict[] }) {
  const s = useApp();
  const [open, setOpen] = useState(false);
  const err = s.applyError;
  const expanded = open || !!err;
  return (
    <div className={`upill${expanded ? '' : ' collapsed'}${err ? ' error' : ''}`}>
      <div className="top">
        <button className="cnt" onClick={() => setOpen(!open)}>
          <span className={`dot ${err ? 'red' : 'amber'}`} />
          {err ? `Apply failed · ${err.length} conflict${err.length === 1 ? '' : 's'}` : `${changes.length} unapplied change${changes.length === 1 ? '' : 's'}`}
          {expanded ? <ChevronUp size={15} strokeWidth={1} /> : <ChevronDown size={15} strokeWidth={1} />}
        </button>
        <div style={{ flex: 1 }} />
        <button className="discard" onClick={s.discard} disabled={s.applying}>Discard</button>
        <button className="btn dark" onClick={s.apply} disabled={s.applying}>{s.applying ? <><Loader2 size={14} className="spin" />Applying</> : err ? 'Apply again' : 'Apply'}</button>
      </div>
      {expanded && (
        <div className="list">
          {err && (
            <div style={{ marginBottom: 6 }}>
              {conflicts.map((c) => (
                <button key={c.id} className="ch" onClick={() => c.nodes[0] && s.select({ kind: 'node', id: c.nodes[0] })}>
                  <span className="dot red" /><span style={{ color: 'var(--red-d)', fontWeight: 500 }}>{c.text}</span>
                </button>
              ))}
              <div className="help" style={{ padding: '2px 6px 8px' }}>Nothing was applied. Fix the conflicts and apply again; the live configuration keeps running.</div>
              <div className="divider" style={{ margin: '4px 0 6px' }} />
            </div>
          )}
          {changes.map((c) => (
            <button key={c.id} className="ch" onClick={() => c.focus && s.select({ kind: c.id.startsWith('nl-') ? 'edge' : 'node', id: c.focus })}>
              <span className="dot amber" style={{ alignSelf: 'center' }} /><span style={{ fontWeight: 500 }}>{c.label}</span><span className="d">{c.detail}</span>
            </button>
          ))}
          {!err && <div className="help" style={{ padding: '6px 6px 0' }}>Select a change to find it on the canvas.</div>}
        </div>
      )}
    </div>
  );
}

function Overview({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const s = useApp();
  const cfg = s.mode === 'edition' ? s.draft : s.applied;
  const rt = s.runtime;
  const conn = cfg.accounts.filter((a) => accState(cfg, rt, a.id) === 'connected').length;
  const bots = cfg.automations.filter((a) => a.kind === 'bot');
  const sigs = cfg.automations.filter((a) => a.kind === 'signal');
  const disc = cfg.accounts.filter((a) => accState(cfg, rt, a.id) === 'disconnected');
  const failed = bots.filter((b) => autoState(cfg, rt, b.id) === 'failed');
  return (
    <div className={`overview${collapsed ? ' collapsed' : ''}`}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: collapsed ? '0 0 0 2px' : '0 0 12px 2px' }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>Overview</div>
        <button className="icon-btn collapse-btn" aria-label={collapsed ? 'Expand' : 'Collapse'} title={collapsed ? 'Expand' : 'Collapse'} onClick={onToggle}>{collapsed ? <ChevronDown size={20} strokeWidth={1.25} /> : <ChevronUp size={20} strokeWidth={1.25} />}</button>
      </div>
      {!collapsed && <div className="grid">
        <div className="cell"><div className="l">Groups</div><div className="v">{cfg.groups.length}</div></div>
        <div className="cell"><div className="l">Accounts</div><div className="v">{cfg.accounts.length}</div></div>
        <div className="cell"><div className="l">Connected</div><div className="v">{conn} <small>/ {cfg.accounts.length}</small></div></div>
        <div className="cell"><div className="l">Automations</div><div className="v">{cfg.automations.length}</div></div>
        <div className="cell"><div className="l">Bots running</div><div className="v">{bots.filter((b) => autoState(cfg, rt, b.id) === 'running').length} <small>/ {bots.length}</small></div></div>
        <div className="cell"><div className="l">Signals</div><div className="v">{sigs.filter((b) => autoState(cfg, rt, b.id) === 'enabled').length} <small>/ {sigs.length}</small></div></div>
      </div>}
      {(disc.length > 0 || failed.length > 0) && (
        <button className="attn" style={{ border: 0, width: '100%', textAlign: 'left', marginTop: collapsed ? 10 : undefined }} onClick={() => s.select({ kind: 'node', id: (failed[0] ?? disc[0]).id })}>
          <span className="dot amber" style={{ marginTop: 5 }} />
          <div>
            <div className="l">Needs attention</div>
            {failed.map((b) => <div key={b.id} className="t">{b.name} failed</div>)}
            {disc.slice(0, 3).map((a) => <div key={a.id} className="t">{a.name} is disconnected</div>)}
          </div>
        </button>
      )}
    </div>
  );
}

/** Canvas search: takes the place of the Overview. Clicking a result moves the canvas to it and centres it. */
function CanvasSearch() {
  const s = useApp();
  const rf = useReactFlow();
  const [q, setQ] = useState('');
  const cfg = s.mode === 'edition' ? s.draft : s.applied;
  const groupName = (id?: string) => cfg.groups.find((g) => g.id === id)?.name;
  const all = [
    ...cfg.groups.map((g) => ({ id: g.id, node: g.id, name: g.name, kind: 'group' as const, sub: `Group · ${cfg.accounts.filter((a) => a.groupId === g.id).length} accounts` })),
    ...cfg.accounts.map((a) => ({ id: a.id, node: a.groupId ?? a.id, name: a.name, kind: 'account' as const, sub: a.groupId ? `Account · in ${groupName(a.groupId)}` : `Account · ${a.platform}` })),
    ...cfg.automations.map((a) => ({ id: a.id, node: a.id, name: a.name, kind: a.kind, sub: kindLabel[a.kind] })),
  ];
  const items = all.filter((x) => `${x.name} ${x.sub}`.toLowerCase().includes(q.trim().toLowerCase()));
  const go = (x: (typeof all)[number]) => {
    const n = rf.getInternalNode(x.node);
    if (n) {
      const w = n.measured.width ?? 200, h = n.measured.height ?? 60;
      const zoom = Math.max(rf.getZoom(), 0.9);
      const shift = window.innerWidth > 1194 ? 150 / zoom : 0; // keep it clear of this panel
      rf.setCenter(n.internals.positionAbsolute.x + w / 2 + shift, n.internals.positionAbsolute.y + h / 2, { zoom, duration: 500 });
    }
    s.select({ kind: 'node', id: x.id });
  };
  const sel = s.selection?.kind === 'node' ? s.selection.id : null;
  return (
    <div className="overview csearch">
      <div className="csearch-hd">
        <Search size={16} strokeWidth={1} />
        <input autoFocus placeholder="Search the canvas" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && items[0]) go(items[0]); if (e.key === 'Escape') s.setCanvasSearch(false); }} />
        <button className="icon-btn" aria-label="Close search" title="Close (Esc)" onClick={() => s.setCanvasSearch(false)}><X size={18} strokeWidth={1} /></button>
      </div>
      <div className="csearch-list">
        {items.map((x) => (
          <button key={x.id} className={`csearch-row${sel === x.id ? ' on' : ''}`} onClick={() => go(x)}>
            <KindIcon kind={x.kind} size={16} />
            <span className="t"><span className="n">{x.name}</span><span className="d">{x.sub}</span></span>
          </button>
        ))}
        {!items.length && <div className="help" style={{ padding: '10px 8px' }}>Nothing matches "{q}".</div>}
      </div>
      <div className="help" style={{ padding: '8px 4px 0' }}>{items.length} of {all.length} elements · click one to go to it</div>
    </div>
  );
}
