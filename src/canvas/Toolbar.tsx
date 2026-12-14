import { useEffect, useRef, useState } from 'react';
import { Undo2, Redo2, Minus, Plus, Scan, Hand, MousePointer2, MessageSquare, Lock, LockOpen, ChevronUp, Check } from 'lucide-react';
import { useReactFlow, useViewport } from '@xyflow/react';
import { useApp } from '../store/app';
import type { Mode } from '../store/app';
import { fitFor } from './CanvasPage';
import { useBp } from '../shell/useBp';

export function Toolbar({ mode, onMode }: { mode: Mode; onMode: (m: Mode) => void }) {
  const rf = useReactFlow();
  const { zoom } = useViewport();
  const s = useApp();
  const editing = mode === 'edition';
  const bp = useBp();
  return (
    <>
      <div className="toolbar" style={{ left: 24 }}>
        <div className="tb">
          <button className="tool" onClick={s.undo} disabled={!editing || !s.past.length} title="Undo (Ctrl Z)"><Undo2 size={17} strokeWidth={1} /></button>
          <button className="tool" onClick={s.redo} disabled={!editing || !s.future.length} title="Redo (Ctrl Shift Z)"><Redo2 size={17} strokeWidth={1} /></button>
        </div>
        <div className="tb">
          <button className="tool" onClick={() => rf.zoomOut()} title="Zoom out"><Minus size={17} strokeWidth={1} /></button>
          <span className="zoom">{Math.round(zoom * 100)} %</span>
          <button className="tool" onClick={() => rf.zoomIn()} title="Zoom in"><Plus size={17} strokeWidth={1} /></button>
          <span style={{ width: 1, height: 20, background: 'var(--line)', margin: '0 2px' }} />
          <button className="tool" onClick={() => rf.fitView({ ...fitFor(bp), duration: 300 })} title="Fit to screen"><Scan size={17} strokeWidth={1} /></button>
        </div>
      </div>
      <div className="toolbar" style={{ left: '50%', transform: 'translateX(-50%)' }}>
        <div className="tb">
          <PointerTool />
          <button className={`tool${s.tool === 'comment' ? ' on' : ''}`} title="Comment (C): click the canvas or an element to leave a comment" onClick={() => s.setTool(s.tool === 'comment' ? 'select' : 'comment')}><MessageSquare size={17} strokeWidth={s.tool === 'comment' ? 1.5 : 1} /></button>
          <button className={`tool${s.locked ? ' on' : ''}`} title={s.locked ? 'Unlock positions' : 'Lock positions'} onClick={() => s.setLocked(!s.locked)}>{s.locked ? <Lock size={17} strokeWidth={1.5} /> : <LockOpen size={17} strokeWidth={1} />}</button>
          <span style={{ width: 1, height: 22, background: 'var(--line)', margin: '0 4px' }} />
          <div className="seg">
            <button className={editing ? 'on' : ''} onClick={() => onMode('edition')}>Edition</button>
            <button className={!editing ? 'on' : ''} onClick={() => onMode('action')}>Action</button>
          </div>
        </div>
      </div>
    </>
  );
}

/** Move (arrow) is the main tool: drag on empty canvas draws a selection box, Shift-click adds to the selection,
 *  scroll or Space + drag pans, Ctrl/pinch zooms. The Hand tool stays in the menu for careful panning only. */
function PointerTool() {
  const s = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', off);
    return () => window.removeEventListener('mousedown', off);
  }, [open]);
  const items = [
    { k: 'select' as const, label: 'Move', key: 'V', Icon: MousePointer2 },
    { k: 'pan' as const, label: 'Hand tool', key: 'H', Icon: Hand },
  ];
  const [last, setLast] = useState<'select' | 'pan'>('select');
  useEffect(() => { if (s.tool !== 'comment') setLast(s.tool); }, [s.tool]);
  const cur = items.find((i) => i.k === last) ?? items[0];
  return (
    <div className="ptool" ref={ref}>
      <button className={`tool${s.tool !== 'comment' ? ' on' : ''}`} title={`${cur.label} (${cur.key})`} onClick={() => { setOpen(false); if (s.tool === 'comment') s.setTool(last); }}><cur.Icon size={17} strokeWidth={1.5} /></button>
      <button className={`chev${open ? ' open' : ''}`} aria-label="Choose tool" aria-expanded={open} onClick={() => setOpen(!open)}><ChevronUp size={14} strokeWidth={1.5} /></button>
      {open && (
        <div className="tmenu" role="menu">
          {items.map((i) => (
            <button key={i.k} role="menuitemradio" aria-checked={last === i.k} onClick={() => { s.setTool(i.k); setOpen(false); }}>
              <span className="ck">{last === i.k && <Check size={14} strokeWidth={1.5} />}</span>
              <i.Icon size={16} strokeWidth={1} />
              <span>{i.label}</span>
              <kbd>{i.key}</kbd>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
