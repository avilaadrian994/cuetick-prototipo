import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useApp } from '../store/app';
import { kindLabel } from '../store/logic';

export function SearchPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const draft = useApp((s) => s.draft);
  const select = useApp((s) => s.select);
  const nav = useNavigate();
  const items = useMemo(() => {
    const all = [
      ...draft.groups.map((g) => ({ id: g.id, name: g.name, kind: 'Group', to: '/canvas' })),
      ...draft.accounts.map((a) => ({ id: a.id, name: a.name, kind: `Account · ${a.platform}`, to: '/canvas' })),
      ...draft.automations.map((a) => ({ id: a.id, name: a.name, kind: kindLabel[a.kind], to: '/canvas' })),
      { id: 'p-dash', name: 'Dashboard', kind: 'Page', to: '/dashboard' },
      { id: 'p-tz', name: 'Time Zone', kind: 'Settings', to: '/settings/time-zone' },
      { id: 'p-tg', name: 'Telegram', kind: 'Settings', to: '/settings/telegram' },
      { id: 'p-help', name: 'Help', kind: 'Page', to: '/help' },
      { id: 'p-prof', name: 'Profile', kind: 'Page', to: '/profile' },
    ];
    return all.filter((x) => x.name.toLowerCase().includes(q.toLowerCase())).slice(0, 9);
  }, [q, draft]);
  const go = (x: (typeof items)[number]) => {
    if (!x.id.startsWith('p-')) select({ kind: 'node', id: x.id });
    nav(x.to);
    onClose();
  };
  return (
    <div className="scrim" style={{ alignItems: 'start', paddingTop: 120 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ padding: 8, width: 520 }}>
        <div className="row" style={{ padding: '4px 10px' }}>
          <Search size={16} strokeWidth={1} />
          <input autoFocus className="input" style={{ border: 0, boxShadow: 'none' }} placeholder="Search accounts, groups, automations, pages" value={q}
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && items[0]) go(items[0]); if (e.key === 'Escape') onClose(); }} />
        </div>
        <div className="divider" style={{ margin: '4px 0' }} />
        {items.map((x) => (
          <button key={x.id} className="nav-item" style={{ justifyContent: 'space-between' }} onClick={() => go(x)}>
            <span>{x.name}</span><span className="help">{x.kind}</span>
          </button>
        ))}
        {!items.length && <div className="help" style={{ padding: 12 }}>No results for «{q}».</div>}
      </div>
    </div>
  );
}
