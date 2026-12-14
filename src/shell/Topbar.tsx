import type { ReactNode } from 'react';
import { useState } from 'react';
import { Bell, Search } from 'lucide-react';
import { SearchPalette } from './SearchPalette';
import { Notifications } from './Notifications';

export function Topbar({ crumb, sub, right, search: withSearch, onSearch, searchOn }: { crumb: string; sub?: string; right?: ReactNode; search?: boolean; onSearch?: () => void; searchOn?: boolean }) {
  const [search, setSearch] = useState(false);
  const [bell, setBell] = useState(false);
  return (
    <header className="topbar">
      <div className="crumb">{crumb}{sub && (<><span className="sep">/</span><span className="sub">{sub}</span></>)}</div>
      <div style={{ flex: 1 }} />
      {right}
      {right && <div style={{ width: 1, height: 22, background: 'var(--line)' }} />}
      {withSearch && <button className={`icon-btn${searchOn ? ' on' : ''}`} onClick={() => (onSearch ? onSearch() : setSearch(true))} title="Search (Ctrl K)"><Search size={18} strokeWidth={1} /></button>}
      <div style={{ position: 'relative' }}>
        <button className={`icon-btn${bell ? ' on' : ''}`} onClick={() => setBell(!bell)} title="Notifications"><Bell size={18} strokeWidth={1} /></button>
        {bell && <Notifications onClose={() => setBell(false)} />}
      </div>
      {search && <SearchPalette onClose={() => setSearch(false)} />}
    </header>
  );
}
