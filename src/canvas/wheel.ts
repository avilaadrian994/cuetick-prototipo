import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';

export const ZOOM = { min: 0.3, max: 2 } as const;
const MAC = /Mac/.test(navigator.platform);
/** Events closer than this belong to the same gesture and keep its device. */
const GESTURE_MS = 250;

/**
 * Browsers do not say which device a wheel event comes from, so it is read from its shape. A mouse wheel turns in steps: whole lines
 * in Firefox, multiples of 120 in Chrome and Edge. A trackpad reports the pixels of the fingers, and its wheelDelta is -3 times those.
 * In doubt it is a trackpad: the canvas moves, and Cmd or Ctrl still zooms.
 */
export function isMouseWheel(e: WheelEvent) {
  if (e.deltaMode !== 0) return true; // read before the deltas: Firefox turns them into pixels otherwise
  const w = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
  return !e.deltaX && w !== 0 && w % 120 === 0 && w !== -3 * e.deltaY;
}

/**
 * Two fingers on the trackpad move the canvas, as in Figma; pinch, or Cmd / Ctrl with the wheel, zooms around the pointer. The wheel
 * of a mouse zooms too. It also works over the palette, the toolbar or the note pins, unless a list there can still scroll that way.
 */
export function useCanvasWheel(wrap: RefObject<HTMLElement | null>, rf: ReactFlowInstance) {
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    let mouse = false, last = -Infinity;
    const zoomAt = (x: number, y: number, to: number) => {
      const vp = rf.getViewport(), box = el.getBoundingClientRect();
      const px = x - box.left, py = y - box.top, zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, to));
      rf.setViewport({ zoom, x: px - ((px - vp.x) * zoom) / vp.zoom, y: py - ((py - vp.y) * zoom) / vp.zoom });
    };
    // Over the right column, the calendar preview or a modal the canvas stays still: the wheel only scrolls them.
    const off = (t: HTMLElement) => !!t.closest('.right-col, .cal-dock, .scrim');
    const onWheel = (e: WheelEvent) => {
      if (e.timeStamp - last > GESTURE_MS) mouse = isMouseWheel(e);
      last = e.timeStamp;
      const t = e.target as HTMLElement;
      if (off(t)) return;
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      let dx = e.deltaX * k, dy = e.deltaY * k;
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      const zooming = e.ctrlKey || e.metaKey;
      if (!zooming) for (let n: HTMLElement | null = t; n && n !== el; n = n.parentElement) {
        const cs = getComputedStyle(n);
        const canY = /(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1;
        const canX = /(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 1;
        if (canY && dy && (dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0)) return;
        if (canX && dx && (dx > 0 ? n.scrollLeft + n.clientWidth < n.scrollWidth - 1 : n.scrollLeft > 0)) return;
      }
      e.preventDefault(); e.stopPropagation();
      const vp = rf.getViewport();
      // A pinch arrives as Ctrl + wheel with very small steps on a Mac, so each one counts for more.
      if (zooming || (mouse && !e.shiftKey)) zoomAt(e.clientX, e.clientY, vp.zoom * Math.pow(2, -(dy || dx) * (e.ctrlKey && MAC && !mouse ? 0.02 : 0.002)));
      else rf.setViewport({ x: vp.x - dx, y: vp.y - dy, zoom: vp.zoom });
    };
    // Safari on a Mac reports the pinch with its own events. On a touch screen React Flow already handles it.
    type Gesture = Event & { scale: number; clientX: number; clientY: number };
    let from = 1;
    const onStart = (e: Event) => { if (off(e.target as HTMLElement)) return; e.preventDefault(); from = rf.getZoom(); };
    const onPinch = (e: Event) => { if (off(e.target as HTMLElement)) return; e.preventDefault(); const g = e as Gesture; zoomAt(g.clientX, g.clientY, from * g.scale); };
    const safari = navigator.maxTouchPoints === 0;
    // In the capture phase, before React Flow sees it
    el.addEventListener('wheel', onWheel, { passive: false, capture: true });
    if (safari) { el.addEventListener('gesturestart', onStart); el.addEventListener('gesturechange', onPinch); }
    return () => { el.removeEventListener('wheel', onWheel, true); el.removeEventListener('gesturestart', onStart); el.removeEventListener('gesturechange', onPinch); };
  }, [wrap, rf]);
}
