import { NavLink } from 'react-router-dom';
import { ChartLine, Waypoints, Settings, CircleHelp, User } from 'lucide-react';

const ITEMS = [
  ['/dashboard', 'Dashboard', ChartLine], ['/canvas', 'Canvas', Waypoints], ['/settings', 'Settings', Settings],
  ['/help', 'Help', CircleHelp], ['/profile', 'Profile', User],
] as const;

/** Phone navigation: bottom tab bar (portrait) or left rail (landscape). */
export function TabBar({ rail }: { rail?: boolean }) {
  return (
    <nav className={rail ? 'tabbar rail' : 'tabbar'}>
      {ITEMS.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          {({ isActive }) => (<><span className="ind"><Icon size={20} strokeWidth={isActive ? 1.5 : 1} /></span><span className="lb">{label}</span></>)}
        </NavLink>
      ))}
    </nav>
  );
}
