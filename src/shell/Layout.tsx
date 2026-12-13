import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { DangerZone } from './DangerZone';
import { useApp } from '../store/app';
import { LockScreen } from '../auth/LockScreen';
import { TourOverlay } from './Tour';

const IDLE_MS = 15 * 60_000;

export function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  const status = useApp((s) => s.auth.status);
  const lock = useApp((s) => s.lock);
  useEffect(() => {
    let t = setTimeout(lock, IDLE_MS);
    const reset = () => { clearTimeout(t); t = setTimeout(lock, IDLE_MS); };
    const ev = ['mousemove', 'keydown', 'mousedown', 'wheel'];
    ev.forEach((e) => window.addEventListener(e, reset));
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, reset)); };
  }, [lock]);
  return (
    <div className={`shell${collapsed ? ' collapsed' : ''}`}>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      <main className="main" style={{ position: 'relative' }}>
        <Outlet />
        <DangerZone />
      </main>
      <TourOverlay />
      {status === 'locked' && <LockScreen />}
    </div>
  );
}
