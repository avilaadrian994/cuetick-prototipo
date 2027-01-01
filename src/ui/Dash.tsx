import { useLayoutEffect, useRef } from 'react';

/** The one dashed line of the product, taken from the links in Figma: 6 on, 5 off, 1.5 px, round ends. Only its color changes. */
export const DASH = { strokeWidth: 1.5, strokeDasharray: '6 5', strokeLinecap: 'round' } as const;
const PERIOD = 11;

/**
 * Dashed outline of its parent, which must be positioned. CSS borders cannot draw this pattern nor round ends.
 * `out` is the free space between the parent and the line; without it the line runs along the inside of the edge.
 * Put it first, so that dots and handles stay on top. The color is `currentColor`, or `--dash` on the parent.
 */
export function Dash({ out }: { out?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = ref.current, box = svg?.parentElement, rect = svg?.firstElementChild as SVGRectElement | null;
    if (!svg || !box || !rect) return;
    const draw = () => {
      const c = getComputedStyle(box), w = box.offsetWidth, h = box.offsetHeight;
      if (!w || !h) return;
      const d = out === undefined ? -DASH.strokeWidth / 2 : out + DASH.strokeWidth / 2;
      const W = w + 2 * d, H = h + 2 * d;
      svg.style.left = `${-parseFloat(c.borderLeftWidth)}px`; svg.style.top = `${-parseFloat(c.borderTopWidth)}px`;
      const set = (k: string, v: number) => rect.setAttribute(k, String(v));
      set('x', -d); set('y', -d); set('width', W); set('height', H);
      set('rx', Math.max(0, Math.min(parseFloat(c.borderTopLeftRadius) + d, W / 2, H / 2)));
      // a whole number of dashes, so that the line closes without a short or double one
      set('pathLength', Math.max(1, Math.round(rect.getTotalLength() / PERIOD)) * PERIOD);
    };
    draw();
    const ro = new ResizeObserver(draw); ro.observe(box);
    return () => ro.disconnect();
  }, [out]);
  return <svg ref={ref} className="dash" aria-hidden><rect fill="none" {...DASH} /></svg>;
}
