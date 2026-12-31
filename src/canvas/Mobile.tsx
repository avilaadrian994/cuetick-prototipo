import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Undo2, Redo2, StickyNote, MonitorSmartphone } from 'lucide-react';
import { useApp } from '../store/app';
import type { Mode } from '../store/app';
import { Modal } from '../ui/Modal';
import { ModeSeg } from './Toolbar';

/** Phone controls: Edition/Action top left, undo, redo and Notes on the right. Zoom is by pinch. */
export function MobileControls({ mode, onMode }: { mode: Mode; onMode: (m: Mode) => void }) {
  const s = useApp();
  const editing = mode === 'edition';
  return (
    <div className="m-top">
      <ModeSeg mode={mode} onMode={onMode} className="m-seg" />
      <div className="tb m-hist">
        <button className="tool" onClick={s.undo} disabled={!editing || !s.past.length} aria-label="Undo"><Undo2 size={18} strokeWidth={1} /></button>
        <button className="tool" onClick={s.redo} disabled={!editing || !s.future.length} aria-label="Redo"><Redo2 size={18} strokeWidth={1} /></button>
        <button className={`tool${s.tool === 'note' ? ' on' : ''}`} onClick={() => s.setTool(s.tool === 'note' ? 'select' : 'note')} aria-label="Notes" aria-pressed={s.tool === 'note'}><StickyNote size={18} strokeWidth={s.tool === 'note' ? 1.5 : 1} /></button>
      </div>
    </div>
  );
}

let seenThisSession = false;

/** Shown when the Canvas opens on a phone: recommends a bigger screen, lets the user continue. */
export function MobileIntro() {
  const s = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(!seenThisSession && !s.settings.hideMobileHint);
  const [never, setNever] = useState(false);
  if (!open) return null;
  const close = () => { seenThisSession = true; if (never) s.setSettings((x) => { x.hideMobileHint = true; }); setOpen(false); };
  return (
    <Modal onClose={close} width={440}>
      <div className="m-intro">
        <span className="m-ic"><MonitorSmartphone size={24} strokeWidth={1.25} /></span>
        <h3>Canvas works best on a bigger screen</h3>
        <p className="sub">You can edit everything from your phone. Linking automations, moving groups and reading the whole map is easier on a tablet or a computer.</p>
        <div className="m-actions">
          <button className="btn dark" onClick={close}>Continue on mobile</button>
          <button className="btn" onClick={() => { close(); nav('/dashboard'); }}>Go to Dashboard</button>
        </div>
        <label className="row" style={{ marginTop: 14, fontSize: 13, gap: 10, cursor: 'pointer' }}><input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} />Don't show this again</label>
      </div>
    </Modal>
  );
}
