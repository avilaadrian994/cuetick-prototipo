import { useEffect, useRef } from 'react';

const items = [
  { tone: 'amber', t: 'live-scalp is disconnected', d: 'MT5 terminal not responding · 09:12' },
  { tone: 'green', t: 'XAU Replicator opened XAUUSD Sell 0.50', d: 'ftmo-01, ftmo-02, ftmo-03 · 09:42' },
  { tone: 'green', t: 'TradingView alerts delivered a signal', d: '3 of 3 accounts · 08:30' },
  { tone: 'gray', t: 'High-impact news blocked new orders', d: 'NFP rule · Fri 14:15 to 14:45' },
];

export function Notifications({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { const box = ref.current?.parentElement; if (box && !box.contains(e.target as Node)) onClose(); };
    setTimeout(() => window.addEventListener('mousedown', h));
    return () => window.removeEventListener('mousedown', h);
  }, [onClose]);
  return (
    <div ref={ref} className="menu" style={{ right: 0, top: 42, width: 340, padding: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 14, margin: '2px 4px 8px' }}>Notifications</div>
      {items.map((n, i) => (
        <div key={i} className="row" style={{ alignItems: 'flex-start', padding: '8px 4px', borderTop: i ? '1px solid var(--line)' : 0 }}>
          <span className={`dot ${n.tone}`} style={{ marginTop: 6 }} />
          <div><div style={{ fontSize: 13, fontWeight: 500 }}>{n.t}</div><div className="help">{n.d}</div></div>
        </div>
      ))}
    </div>
  );
}
