import { useEffect, useRef } from 'react';
import { CreditCard, Wrench, X } from 'lucide-react';

/** Product notices only (R57). What happens on the canvas goes to Needs attention, in the Overview. */
const items = [
  { i: CreditCard, t: 'Your subscription ends in 7 days', d: 'Renew it to keep using Cuetick.', at: '2 h ago' },
  { i: Wrench, t: 'Scheduled maintenance', d: 'Cuetick will be offline on Sunday from 02:00 to 02:30.', at: '1 d ago' },
];

export function Notifications({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { const box = ref.current?.parentElement; if (box && !box.contains(e.target as Node)) onClose(); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const t = setTimeout(() => window.addEventListener('mousedown', h));
    window.addEventListener('keydown', k);
    return () => { clearTimeout(t); window.removeEventListener('mousedown', h); window.removeEventListener('keydown', k); };
  }, [onClose]);
  return (
    <div ref={ref} className="notifs" role="dialog" aria-label="Notifications">
      <div className="nt-hd"><b>Notifications</b><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={18} strokeWidth={1} /></button></div>
      {items.map(({ i: I, t, d, at }) => (
        <div key={t} className="nt"><I size={16} strokeWidth={1} /><div><div className="t">{t}</div><div className="d">{d}</div></div><span className="d">{at}</span></div>
      ))}
    </div>
  );
}
