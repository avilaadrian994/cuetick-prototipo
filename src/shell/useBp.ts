import { useEffect, useState } from 'react';

export type Bp = 'desk' | 'tab' | 'phone' | 'land';

const q = {
  land: '(max-height: 500px) and (max-width: 950px) and (orientation: landscape)',
  phone: '(max-width: 600px)',
  tab: '(max-width: 1194px)',
};

function read(): Bp {
  if (typeof window === 'undefined') return 'desk';
  if (window.matchMedia(q.land).matches) return 'land';
  if (window.matchMedia(q.phone).matches) return 'phone';
  if (window.matchMedia(q.tab).matches) return 'tab';
  return 'desk';
}

export function useBp(): Bp {
  const [bp, setBp] = useState<Bp>(read);
  useEffect(() => {
    const on = () => setBp(read());
    const mqs = Object.values(q).map((x) => window.matchMedia(x));
    mqs.forEach((m) => m.addEventListener('change', on));
    window.addEventListener('resize', on);
    return () => { mqs.forEach((m) => m.removeEventListener('change', on)); window.removeEventListener('resize', on); };
  }, []);
  return bp;
}
