import { NavLink } from 'react-router-dom';
import { ChartLine, Waypoints, Settings, CircleHelp, PanelLeft, User, ChevronRight } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { useApp } from '../store/app';

export function Sidebar({ collapsed, onToggle, fixed }: { collapsed: boolean; onToggle: () => void; fixed?: boolean }) {
  const name = useApp((s) => s.auth.name);
  const item = (to: string, label: string, Icon: typeof Settings) => (
    <NavLink to={to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} title={label}>
      {({ isActive }) => (<><Icon size={18} strokeWidth={isActive ? 1.5 : 1} />{!collapsed && label}</>)}
    </NavLink>
  );
  return (
    <aside className="sidebar" style={collapsed ? { padding: '22px 12px 20px' } : undefined}>
      <div className="brand">
        {collapsed ? (fixed ? <span style={{ display: 'grid', placeItems: 'center', width: 34 }}><Logo size={26} mark /></span> : <button className="icon-btn" onClick={onToggle} title="Expand"><Logo size={26} mark /></button>) : <Logo size={28} />}
        {!collapsed && <button className="icon-btn" onClick={onToggle} title="Collapse sidebar"><PanelLeft size={18} strokeWidth={1} /></button>}
      </div>
      {!collapsed && <div className="side-label">WORKSPACE</div>}
      {item('/dashboard', 'Dashboard', ChartLine)}
      {item('/canvas', 'Canvas', Waypoints)}
      <div className="side-spacer" />
      {item('/settings', 'Settings', Settings)}
      {item('/help', 'Help', CircleHelp)}
      <NavLink to="/profile" className={({ isActive }) => `me${isActive ? ' active' : ''}`} style={{ marginTop: 12, ...(collapsed ? { padding: 8, justifyContent: 'center' } : {}) }} title="Profile">
        <span className="avatar"><User size={15} strokeWidth={1} color="var(--c-3a4448)" /></span>
        {!collapsed && (
          <>
            <span style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}>Profile</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
            </span>
            <ChevronRight size={16} strokeWidth={1} />
          </>
        )}
      </NavLink>
    </aside>
  );
}
