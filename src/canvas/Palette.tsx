import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';
import { useApp } from '../store/app';
import { KindIcon } from './icons';
import { usePresence } from './motion';
import { AddAccountModal } from './AddAccountModal';
import type { AutoKind } from '../data/types';

const rows: { k: AutoKind | 'group' | 'account'; label: string; d: string }[] = [
  { k: 'group', label: 'Groups', d: 'Several accounts that share automations' }, { k: 'account', label: 'Accounts', d: 'A trading account (MT5)' },
  { k: 'bot', label: 'Bots', d: 'Sends orders from a strategy' }, { k: 'signal', label: 'Signals', d: 'Alerts from an external source' },
  { k: 'calendar', label: 'Calendars', d: 'Blocks or flattens around events' }, { k: 'station', label: 'Trade Stations', d: 'Manual orders to several accounts' },
];

export function Palette({ mobile }: { mobile?: boolean }) {
  const [open, setOpen] = useState(false);
  const [hov, setHov] = useState<string | null>(null);
  const [addAcc, setAddAcc] = useState<false | { x: number; y: number }>(false);
  const rf = useReactFlow();
  const s = useApp();
  const editing = s.mode === 'edition';
  const { shown, cls } = usePresence(editing);
  const center = () => {
    const el = document.querySelector('.cv') as HTMLElement;
    const r = el.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: r.left + r.width * 0.42, y: r.top + r.height * 0.4 });
    return { x: p.x + (Math.random() * 40 - 20), y: p.y + (Math.random() * 40 - 20) };
  };
  const add = (k: (typeof rows)[number]['k'], at?: { x: number; y: number }) => {
    if (!editing) return;
    setOpen(false);
    const p = at ?? center();
    if (k === 'account') { setAddAcc(p); return; }
    const id = k === 'group' ? s.addGroup(p) : s.addAutomation(k, p);
    s.select({ kind: 'node', id });
    s.toast({ tone: 'info', title: `New ${rows.find((r) => r.k === k)!.label.toLowerCase().replace(/s$/, '')} added to the draft`, detail: 'Name it in the panel on the right and link it from its handle.' });
  };
  // Drag a row from the palette and drop it on the canvas (the + button keeps working). A custom pointer drag
  // instead of the browser's: the preview is a rounded mini node with the selected shadow, fully opaque.
  const [drag, setDrag] = useState<{ k: (typeof rows)[number]['k']; x: number; y: number } | null>(null);
  const start = useRef<{ k: (typeof rows)[number]['k']; x: number; y: number } | null>(null);
  useEffect(() => {
    if (mobile) return;
    const move = (e: PointerEvent) => {
      const st = start.current; if (!st) return;
      if (!drag && Math.hypot(e.clientX - st.x, e.clientY - st.y) < 4) return;
      if (!drag) { setOpen(false); setHov(null); document.body.classList.add('pal-dragging'); }
      setDrag({ k: st.k, x: e.clientX, y: e.clientY });
    };
    const up = (e: PointerEvent) => {
      const st = start.current; start.current = null;
      document.body.classList.remove('pal-dragging');
      if (!st || !drag) return;
      setDrag(null);
      const cv = document.querySelector('.cv') as HTMLElement | null; const r = cv?.getBoundingClientRect();
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const onCanvas = r && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom
        && !hit?.closest('.palette, .right-col, .toolbar, .upill-float, .note-card, .dz-panel, .dz-btn');
      if (!onCanvas) return;
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      add(st.k, { x: p.x - 30, y: p.y - 40 });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  });
  if (mobile) return (
    <>
      {shown && <button className={`fab ${cls}`} inert={!editing} aria-label="Add element" onClick={() => setOpen(true)}><Plus size={22} strokeWidth={1.5} /></button>}
      {open && (
        <div className="m-veil" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="m-sheet psheet">
            <span className="grab" />
            <div className="row" style={{ justifyContent: 'space-between', margin: '4px 0 10px' }}><div style={{ fontWeight: 700, fontSize: 17 }}>Add to canvas</div><button className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}><X size={20} strokeWidth={1.5} /></button></div>
            {rows.map((r) => (
              <button key={r.k} className="prow-m" onClick={() => add(r.k)}>
                <span className="pic"><KindIcon kind={r.k} size={18} /></span>
                <span><span className="pl">{r.label}</span><span className="pd">{r.d}</span></span>
              </button>
            ))}
            <div className="help" style={{ padding: '10px 2px 4px' }}>Tap an element to place it in the center of the view.</div>
          </div>
        </div>
      )}
      {addAcc && <AddAccountModal onClose={() => setAddAcc(false)} at={addAcc} />}
    </>
  );
  if (!shown) return null;
  return (
    <div className={`palette ${cls}`} inert={!editing} onMouseEnter={() => setOpen(true)} onMouseLeave={() => { setOpen(false); setHov(null); }}>
      <div className="rail">
        {rows.map((r, i) => <button key={r.k} title={r.label} style={i === 0 ? { background: 'var(--soft)' } : undefined}><KindIcon kind={r.k} size={18} /></button>)}
      </div>
      {open && (
        <div className="over">
          {rows.map((r) => (
            <div key={r.k} className={`prow${hov === r.k ? ' hov' : ''}${editing ? ' drag' : ''}`} onMouseEnter={() => setHov(r.k)}
              title={editing ? `Drag to the canvas or press + to add ${r.label.toLowerCase()}` : undefined}
              onPointerDown={(e) => { if (!editing || e.button !== 0 || (e.target as HTMLElement).closest('.plus')) return; e.preventDefault(); start.current = { k: r.k, x: e.clientX, y: e.clientY }; }}>
              <KindIcon kind={r.k} size={18} sw={hov === r.k ? 1.5 : 1} />
              {r.label}
              {hov === r.k && (
                <button className="plus" disabled={!editing} title={editing ? `Add ${r.label.toLowerCase()}` : 'Switch to Edition to add elements'} onClick={() => add(r.k)}>
                  <Plus size={14} strokeWidth={1.5} />
                </button>
              )}
            </div>
          ))}
          {!editing && <div className="help" style={{ padding: '4px 10px 6px' }}>Switch to Edition to add elements.</div>}
        </div>
      )}
      {addAcc && <AddAccountModal onClose={() => setAddAcc(false)} at={addAcc} />}
      {drag && createPortal(<DragPreview k={drag.k} x={drag.x} y={drag.y} />, document.body)}
    </div>
  );
}

const single: Record<(typeof rows)[number]['k'], string> = { group: 'Group', account: 'Account', bot: 'Bot', signal: 'Signal', calendar: 'Calendar', station: 'Trade Station' };

/** Preview that follows the pointer while dragging from the palette: halfway between a palette row (8 px corners)
 *  and a canvas node (fully round), with the selected node's border and floating shadow. */
function DragPreview({ k, x, y }: { k: (typeof rows)[number]['k']; x: number; y: number }) {
  return (
    <div className="pal-ghost" style={{ left: x - 28, top: y - 28 }} aria-hidden>
      <span className="ic"><KindIcon kind={k} size={18} sw={1.5} /></span>
      <span className="t"><span className="k">{single[k]}</span><span className="n">New {single[k].toLowerCase()}</span></span>
    </div>
  );
}
