import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';
import { useApp } from '../store/app';
import { KindIcon } from './icons';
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
  if (mobile) return (
    <>
      {editing && <button className="fab" aria-label="Add element" onClick={() => setOpen(true)}><Plus size={22} strokeWidth={1.5} /></button>}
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
      {addAcc && <AddAccountModal onClose={() => setAddAcc(false)} at={center()} />}
    </>
  );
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
