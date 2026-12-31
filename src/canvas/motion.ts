import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { Mode } from '../store/app';

/** Motion of the change between Edition and Action. The canvas itself never moves. */
export const MODE_MS = 280;
const EASE = 'cubic-bezier(.2, 0, 0, 1)';
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Keeps an element mounted while it leaves. `cls` is empty until the first change, so nothing moves when the page opens. */
export function usePresence(on: boolean) {
  const [last, setLast] = useState(on);
  const [cls, setCls] = useState('');
  if (last !== on) { setLast(on); setCls(on ? 'entering' : still() ? '' : 'leaving'); }
  useEffect(() => {
    if (!cls) return;
    const t = setTimeout(() => setCls(''), MODE_MS);
    return () => clearTimeout(t);
  }, [cls]);
  return { shown: on || cls === 'leaving', cls };
}

/** The right-hand card: the new content fades in while the card goes from its old height to the new one. */
export function useModeFade(col: RefObject<HTMLElement | null>, mode: Mode, docked: boolean) {
  const last = useRef({ mode, h: 0 });
  const running = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const el = col.current?.firstElementChild as HTMLElement | null | undefined;
    if (last.current.mode !== mode) {
      last.current.mode = mode;
      const from = last.current.h;
      running.current.forEach((a) => a.cancel()); running.current = [];
      if (el && !still()) {
        const parts = [...el.children].filter((c) => !c.matches('.collapse-btn'));
        running.current = parts.map((c) => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MODE_MS, easing: 'ease-out' }));
        const to = el.offsetHeight;
        // with Calendar preview open the height decides who gets the room, so it is not animated
        if (!docked && from && Math.abs(from - to) > 2) running.current.push(el.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: MODE_MS, easing: EASE }));
      }
    }
  }, [col, mode, docked]);
  // remember the height on screen, also when the card grows by itself or the change is interrupted
  useEffect(() => {
    const el = col.current?.firstElementChild as HTMLElement | null | undefined; if (!el) return;
    const ro = new ResizeObserver(() => { last.current.h = el.offsetHeight; });
    ro.observe(el);
    return () => ro.disconnect();
  });
}
