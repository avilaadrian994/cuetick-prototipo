import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { Mode } from '../store/app';

/** Motion of the change between Edition and Action. The canvas itself never moves.
 *  To Action: fast, with a cartoon stretch and a bounce, then a wave crosses the canvas. Back to Edition: slow and plain. */
const FAST = 280, SLOW = 700;
const msFor = (mode: Mode) => (mode === 'action' ? FAST : SLOW);
const EASE = 'cubic-bezier(.2, 0, 0, 1)';
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Keeps an element mounted while it leaves. `cls` is empty until the first change, so nothing moves when the page opens. */
export function usePresence(on: boolean) {
  const [last, setLast] = useState(on);
  const [cls, setCls] = useState('');
  if (last !== on) { setLast(on); setCls(on ? 'entering' : still() ? '' : 'leaving'); }
  useEffect(() => {
    if (!cls) return;
    const t = setTimeout(() => setCls(''), cls === 'entering' ? SLOW : FAST);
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
        running.current = parts.map((c) => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: msFor(mode), easing: 'ease-out' }));
        const to = el.offsetHeight;
        // with Calendar preview open the height decides who gets the room, so it is not animated
        if (!docked && from && Math.abs(from - to) > 2) running.current.push(el.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: msFor(mode), easing: EASE }));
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

/** The cyan of the selector, from where it is on screen to the active button. */
export function runThumb(seg: HTMLElement, thumb: HTMLElement, mode: Mode, x1: number, w1: number) {
  const b = seg.getBoundingClientRect(), t = thumb.getBoundingClientRect();
  const x0 = t.left - b.left - seg.clientLeft, w0 = t.width;
  thumb.getAnimations().forEach((a) => a.cancel());
  if (still() || !w0 || Math.abs(x0 - x1) < 1) return;
  // left and right edges apart: the front arrives first and the back catches up
  const k = (offset: number, l: number, r: number, sy = 1, skew = 0): Keyframe => ({ offset, transform: `translateX(${l}px) scale(${(r - l) / w1}, ${sy}) skewX(${skew}deg)` });
  const r0 = x0 + w0, r1 = x1 + w1;
  if (mode === 'edition') { thumb.animate([k(0, x0, r0), k(1, x1, r1)], { duration: 1000, easing: 'cubic-bezier(.45, 0, .25, 1)' }); return; }
  thumb.animate([
    { ...k(0, x0, r0), easing: 'ease-out' },
    { ...k(.18, x0 - 5, r0 - 9, 1.08, 7), easing: 'cubic-bezier(.6, 0, .9, .6)' },
    { ...k(.33, x0 + (x1 - x0) * .3, r1 + 8, .7, -16), easing: 'linear' },
    { ...k(.42, x1 + 17, r1 + 8, 1.2, 5), easing: 'ease-out' },
    { ...k(.57, x1 - 8, r1 - 4, .9, -4), easing: 'ease-in-out' },
    { ...k(.72, x1 + 4, r1 + 3, 1.06, 2), easing: 'ease-in-out' },
    { ...k(.86, x1 - 2, r1 - 1, .98), easing: 'ease-in-out' },
    k(1, x1, r1),
  ], { duration: 700 });
  // the selector takes the hit
  seg.animate([{ translate: '0' }, { translate: '4px' }, { translate: '-2px' }, { translate: '1px' }, { translate: '0' }], { duration: 360, delay: LAND - 20, easing: 'ease-out' });
}

const LAND = 280, WAVE = 1500;
/** Share of the way covered at time t (0 to 1): it starts fast and slows down, like a ripple. `when` is its inverse. */
const reach = (t: number) => 1.5 * t - .5 * t * t;
const when = (r: number) => 1.5 - Math.sqrt(2.25 - 2 * Math.min(1, r));

/** Entering Action: a light blue wave leaves the selector when the cyan lands and stops at the edges of the canvas.
 *  Each active element lights up as the wave goes over it (`--hit`); `data-live` keeps them running while in Action. */
export function useActionWave(canvas: RefObject<HTMLCanvasElement | null>, mode: Mode) {
  const last = useRef<Mode | null>(null);
  useLayoutEffect(() => {
    const c = canvas.current; const cv = c?.parentElement; if (!c || !cv) return;
    const entering = last.current === 'edition' && mode === 'action';
    last.current = mode;
    if (mode === 'edition') { delete cv.dataset.live; return; }
    if (!entering || still()) { cv.dataset.live = ''; return; }
    const box = cv.getBoundingClientRect();
    const btn = cv.querySelector('.mseg button:last-of-type')?.getBoundingClientRect();
    const x = btn ? btn.left + btn.width / 2 - box.left : box.width / 2, y = btn ? btn.top + btn.height / 2 - box.top : box.height;
    const R = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
    const hits = [...cv.querySelectorAll<HTMLElement>('.an, .ar, .sn')];
    const at = hits.map((e) => { const r = (e.querySelector('.ic, .tdot') ?? e).getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - box.left - x, r.top + r.height / 2 - box.top - y); });
    hits.forEach((e, i) => e.style.setProperty('--hit', `${Math.round(LAND + WAVE * when(at[i] / R))}ms`));
    cv.dataset.live = ''; cv.dataset.wave = '';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = box.width * dpr; c.height = box.height * dpr;
    const g = c.getContext('2d')!; g.scale(dpr, dpr);
    const dark = document.documentElement.dataset.theme === 'dark';
    const [soft, crest] = dark ? ['148,249,255', '148,249,255'] : ['94,232,245', '0,193,209'];
    // each crest: how far behind the front it goes, its width and its strength
    const crests = [[0, 74, 1], [66, 52, .6], [118, 38, .35]];
    const t0 = performance.now(); let raf = 0;
    const draw = (now: number) => {
      const t = (now - t0 - LAND) / WAVE;
      g.clearRect(0, 0, box.width, box.height);
      if (t >= 1) return;
      if (t > 0) {
        const front = reach(t) * R;
        const fade = Math.min(1, t * 12) * (1 - .55 * t) * Math.min(1, (1 - t) * 6);
        for (const [behind, w, a] of crests) {
          const r = front - behind; if (r <= 0) continue;
          const inner = Math.max(0, r - w);
          const grad = g.createRadialGradient(x, y, inner, x, y, r + 4);
          const s = fade * a * (dark ? .75 : .8);
          grad.addColorStop(0, `rgba(${soft},0)`); grad.addColorStop(.72, `rgba(${soft},${.32 * s})`); grad.addColorStop(.93, `rgba(${crest},${.5 * s})`); grad.addColorStop(1, `rgba(${crest},0)`);
          g.fillStyle = grad; g.beginPath(); g.arc(x, y, r + 4, 0, Math.PI * 2); if (inner) { g.moveTo(x + inner, y); g.arc(x, y, inner, 0, Math.PI * 2, true); } g.fill();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    // once it is over, an element that starts later lights up at once
    const clear = () => { delete cv.dataset.wave; hits.forEach((e) => e.style.removeProperty('--hit')); };
    const end = setTimeout(clear, LAND + WAVE + 700);
    return () => { cancelAnimationFrame(raf); clearTimeout(end); clear(); g.clearRect(0, 0, box.width, box.height); };
  }, [canvas, mode]);
}
