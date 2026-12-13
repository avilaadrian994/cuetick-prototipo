import { createMemoryRouter, Navigate, RouterProvider, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { lazy, Suspense, useEffect } from 'react';
import { Layout } from './shell/Layout';
import { useApp } from './store/app';
import { Login, Forgot, ResetPassword, CheckEmail } from './auth/Login';
import { Activate } from './auth/Activate';

const CanvasPage = lazy(() => import('./canvas/CanvasPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Settings = lazy(() => import('./pages/Settings'));
const Help = lazy(() => import('./pages/Help'));
const Profile = lazy(() => import('./pages/Profile'));

function Guard({ children }: { children: ReactNode }) {
  const status = useApp((s) => s.auth.status);
  const loc = useLocation();
  if (status === 'out') return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return <>{children}</>;
}

function useThemeSync() {
  const pref = useApp((s) => s.settings.theme ?? 'light');
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.setAttribute('data-theme', pref === 'system' ? (mq.matches ? 'dark' : 'light') : pref);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);
}

const S = ({ children }: { children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>;

const router = createMemoryRouter([
  { path: '/login', element: <Login /> },
  { path: '/forgot', element: <Forgot /> },
  { path: '/check-email', element: <CheckEmail /> },
  { path: '/reset', element: <ResetPassword /> },
  { path: '/invite', element: <Activate /> },
  {
    element: <Guard><Layout /></Guard>,
    children: [
      { path: '/canvas', element: <S><CanvasPage /></S> },
      { path: '/dashboard', element: <S><Dashboard /></S> },
      { path: '/settings/:tab?', element: <S><Settings /></S> },
      { path: '/help', element: <S><Help /></S> },
      { path: '/profile/:tab?', element: <S><Profile /></S> },
    ],
  },
  { path: '*', element: <Navigate to="/canvas" replace /> },
], { initialEntries: ['/canvas'] });

export default function App() {
  useThemeSync();
  return <RouterProvider router={router} />;
}
