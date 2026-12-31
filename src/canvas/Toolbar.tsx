import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Undo2, Redo2, Minus, Plus, Scan, Hand, MousePointer2, StickyNote, Lock, Map as MapIcon } from 'lucide-react';
import { useReactFlow, useViewport } from '@xyflow/react';
import { useApp } from '../store/app';
import type { Mode } from '../store/app';
import { fitFor } from './CanvasPage';
import { Minimap } from './Minimap';
import { useBp } from '../shell/useBp';
import { runThumb } from './motion';

function Tool({ label, k, on, disabled, onClick, children }: { label: string; k?: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`tool${on ? ' on' : ''}`} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onClick}>
      {children}
      <span className="ttip" aria-hidden>{label}{k && <kbd>{k}</kbd>}</span>
    </button>
  );
}

/** Edition and Action share the same cyan for the active mode (D29). The cyan jumps to Action and goes back slowly to Edition. */
export function ModeSeg({ mode, onMode, className = '' }: { mode: Mode; onMode: (m: Mode) => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLElement>(null);
  const [at, setAt] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => { const b = el.querySelector<HTMLElement>('button.on'); if (b) setAt((p) => (p && p.x === b.offsetLeft && p.w === b.offsetWidth ? p : { x: b.offsetLeft, w: b.offsetWidth })); };
    const on = el.querySelector<HTMLElement>('button.on');
    if (thumb.current && on) runThumb(el, thumb.current, mode, on.offsetLeft, on.offsetWidth);
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);
  return (
    <div ref={ref} className={`seg mseg to-${mode} ${className}`}>
      {at && <i ref={thumb} className="mthumb" aria-hidden style={{ transform: `translateX(${at.x}px)`, width: at.w }} />}
      <button data-t="Edition" className={mode === 'edition' ? 'on' : ''} aria-pressed={mode === 'edition'} onClick={() => onMode('edition')}>Edition</button>
      <button data-t="Action" className={mode === 'action' ? 'on' : ''} aria-pressed={mode === 'action'} onClick={() => onMode('action')}>Action</button>
    </div>
  );
}

export function Toolbar({ mode, onMode }: { mode: Mode; onMode: (m: Mode) => void }) {
  const rf = useReactFlow();
  const { zoom } = useViewport();
  const s = useApp();
  const editing = mode === 'edition';
  const bp = useBp();
  const sw = (on: boolean) => (on ? 1.5 : 1);
  return (
    <>
      <div className="toolbar tb-view">
        <div className="tb">
          <Tool label="Undo" k="Ctrl Z" onClick={s.undo} disabled={!editing || !s.past.length}><Undo2 size={17} strokeWidth={1} /></Tool>
          <Tool label="Redo" k="Ctrl Shift Z" onClick={s.redo} disabled={!editing || !s.future.length}><Redo2 size={17} strokeWidth={1} /></Tool>
        </div>
        <div className="tb">
          {s.minimap && <Minimap />}
          <Tool label="Zoom out" onClick={() => rf.zoomOut()}><Minus size={17} strokeWidth={1} /></Tool>
          <span className="zoom">{Math.round(zoom * 100)} %</span>
          <Tool label="Zoom in" onClick={() => rf.zoomIn()}><Plus size={17} strokeWidth={1} /></Tool>
          <span className="tb-div" />
          <Tool label="Fit to screen" onClick={() => rf.fitView({ ...fitFor(bp), duration: 300 })}><Scan size={17} strokeWidth={1} /></Tool>
          <Tool label="Minimap" on={s.minimap} onClick={() => s.setMinimap(!s.minimap)}><MapIcon size={17} strokeWidth={sw(s.minimap)} /></Tool>
        </div>
      </div>
      <div className="toolbar tb-tools">
        <div className="tb">
          <Tool label="Move" k="V" on={s.tool === 'select'} onClick={() => s.setTool('select')}><MousePointer2 size={18} strokeWidth={sw(s.tool === 'select')} /></Tool>
          <Tool label="Hand" k="H" on={s.tool === 'pan'} onClick={() => s.setTool('pan')}><Hand size={18} strokeWidth={sw(s.tool === 'pan')} /></Tool>
          <Tool label="Notes" k="N" on={s.tool === 'note'} onClick={() => s.setTool(s.tool === 'note' ? 'select' : 'note')}><StickyNote size={18} strokeWidth={sw(s.tool === 'note')} /></Tool>
          <Tool label={s.locked ? 'Unlock positions' : 'Lock positions'} on={s.locked} onClick={() => s.setLocked(!s.locked)}><Lock size={18} strokeWidth={sw(s.locked)} /></Tool>
          <span className="tb-div" />
          <ModeSeg mode={mode} onMode={onMode} />
        </div>
      </div>
    </>
  );
}
