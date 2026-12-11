import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';
import { useApp } from '../store/app';
import { KindIcon } from './icons';
import { AddAccountModal } from './AddAccountModal';
import type { AutoKind } from '../data/types';

const rows: { k: AutoKind | 'group' | 'account'; label: string }[] = [
  { k: 'group', label: 'Groups' }, { k: 'account', label: 'Accounts' }, { k: 'bot', label: 'Bots' },
  { k: 'signal', label: 'Signals' }, { k: 'calendar', label: 'Calendars' }, { k: 'station', label: 'Trade Stations' },
];

export function Palette() {
  const [open, setOpen] = useState(false);
  const [hov, setHov] = useState<string | null>(null);
  const [addAcc, setAddAcc] = useState(false);
  const rf = useReactFlow();
  const s = useApp();
  const editing = s.mode === 'edition';
  const center = () => {
    const el = document.querySelector('.cv') as HTMLElement;
    const r = el.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: r.left + r.width * 0.42, y: r.top + r.height * 0.4 });
    return { x: p.x + (Math.random() * 40 - 20), y: p.y + (Math.random() * 40 - 20) };
  };
  const add = (k: (typeof rows)[number]['k']) => {
    if (!editing) return;
    setOpen(false);
    if (k === 'account') { setAddAcc(true); return; }
    if (k === 'group') s.addGroup(center());
    else s.addAutomation(k, center());
    s.toast({ tone: 'info', title: `New ${rows.find((r) => r.k === k)!.label.toLowerCase().replace(/s$/, '')} added to the draft`, detail: 'Name it in the panel on the right and link it from its handle.' });
  };
  return (
    <div className="palette" onMouseEnter={() => setOpen(true)} onMouseLeave={() => { setOpen(false); setHov(null); }}>
      <div className="rail">
        {rows.map((r, i) => <button key={r.k} title={r.label} style={i === 0 ? { background: 'var(--soft)' } : undefined}><KindIcon kind={r.k} size={18} /></button>)}
      </div>
      {open && (
        <div className="over">
          {rows.map((r) => (
            <div key={r.k} className={`prow${hov === r.k ? ' hov' : ''}`} onMouseEnter={() => setHov(r.k)}>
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
      {addAcc && <AddAccountModal onClose={() => setAddAcc(false)} at={center()} />}
    </div>
  );
}
