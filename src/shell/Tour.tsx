import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { create } from 'zustand';
import { useApp } from '../store/app';

export const useTour = create<{ step: number | null; start: () => void; go: (n: number | null) => void }>((set) => ({
  step: null,
  start: () => set({ step: 0 }),
  go: (n) => set({ step: n }),
}));

const STEPS: { to: string; t: string; d: string }[] = [
  { to: '/help', t: 'Welcome to Cuetick', d: 'A quick look at the places you will use most: the Dashboard, the Canvas, Settings and Help. It takes about two minutes and you can leave at any step.' },
  { to: '/dashboard', t: 'Your account at a glance', d: 'Pick one account at the top. Balance, equity, win rate and the rest update on their own, and the calendar and trades below follow the same account.' },
  { to: '/canvas', t: 'Set up what will happen', d: 'The Canvas holds your groups, accounts, bots, signals, calendars and trade stations. Work in Edition, then press Apply; switch to Action to operate.' },
  { to: '/settings/time-zone', t: 'Settings', d: 'Choose the time zone Cuetick uses for calendars and the Dashboard, and connect Telegram to get alerts and act from the chat.' },
  { to: '/help', t: 'Help and Danger Zone', d: 'Find guides and common questions here, or send feedback. The red button at the bottom right is the Danger Zone: it stops everything at once from any view.' },
];

export function TourOverlay() {
  const { step, go } = useTour();
  const nav = useNavigate();
  const complete = useApp((s) => s.completeSetup);
  useEffect(() => { if (step !== null) nav(STEPS[step].to); }, [step, nav]);
  if (step === null) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <div className="tour-veil">
      <div className="tour-card" role="dialog" aria-label={s.t}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="help" style={{ fontWeight: 500 }}>Step {step + 1} of {STEPS.length}</span>
          <button className="lnk-btn" onClick={() => go(null)}>Exit tour</button>
        </div>
        <div className="row" style={{ gap: 4, margin: '12px 0 14px' }}>{STEPS.map((_, i) => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= step ? 'var(--c-0e6170)' : 'var(--line)' }} />)}</div>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>{s.t}</div>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: 'var(--text2)' }}>{s.d}</p>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="btn" disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
          <button className="btn dark" onClick={() => { if (last) { go(null); complete('tour'); } else go(step + 1); }}>{last ? 'Finish' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
