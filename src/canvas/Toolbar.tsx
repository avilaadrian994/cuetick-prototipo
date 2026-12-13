import { Undo2, Redo2, Minus, Plus, Scan, Hand, MousePointer2, Spline, MessageSquare, Lock, LockOpen } from 'lucide-react';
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
          <button className={`tool${s.tool === 'pan' ? ' on' : ''}`} onClick={() => s.setTool('pan')} title="Pan: drag the canvas to move around"><Hand size={17} strokeWidth={s.tool === 'pan' ? 1.5 : 1} />Pan</button>
          <button className={`tool${s.tool === 'select' ? ' on' : ''}`} onClick={() => s.setTool('select')} title="Select: drag to select several elements"><MousePointer2 size={17} strokeWidth={s.tool === 'select' ? 1.5 : 1} />{s.tool === 'select' && 'Select'}</button>
          <button className="tool" disabled={!editing} title="Link: drag from the handle on the right of a bot, signal, calendar or trade station" onClick={() => s.toast({ tone: 'info', title: 'Drag from a handle to link', detail: 'Start on the dot to the right of a bot, signal, calendar or trade station and drop it on a group or an account.' })}><Spline size={17} strokeWidth={1} /></button>
          <button className="tool" title="Comments" onClick={() => s.toast({ tone: 'info', title: 'Comments are not part of this prototype' })}><MessageSquare size={17} strokeWidth={1} /></button>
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
