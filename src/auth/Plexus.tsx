import { useEffect, useRef } from 'react';

/* Fondo de Autenticación (D26): red plexus sutil, nodos que derivan despacio y
   líneas que aparecen o se desvanecen según la distancia. Zona central libre
   para el formulario. Con reduced motion queda estático. */
export function Plexus() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, raf = 0;
    type P = { x: number; y: number; vx: number; vy: number; r: number };
    let pts: P[] = [];
    const free = (x: number, y: number) => Math.abs(x - w / 2) < 300 && Math.abs(y - h / 2) < 300;
    const seed = () => {
      const dpr = window.devicePixelRatio || 1;
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 9500);
      pts = [];
      while (pts.length < n) {
        const x = Math.random() * w, y = Math.random() * h;
        if (free(x, y)) continue;
        const a = Math.random() * Math.PI * 2, s = 0.05 + Math.random() * 0.12;
        pts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 1.2 + Math.random() * 1.4 });
      }
    };
    const MAX = 165;
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d > MAX) continue;
          ctx.strokeStyle = `rgba(55,73,79,${0.16 * (1 - d / MAX)})`;
          ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
      }
      for (const p of pts) {
        ctx.fillStyle = 'rgba(55,73,79,0.28)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    };
    const step = () => {
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -20 || p.x > w + 20) p.vx *= -1;
        if (p.y < -20 || p.y > h + 20) p.vy *= -1;
        // los nodos no entran en la zona del formulario
        if (free(p.x, p.y)) { p.vx *= -1; p.vy *= -1; p.x += p.vx * 2; p.y += p.vy * 2; }
      }
      draw();
      raf = requestAnimationFrame(step);
    };
    seed();
    if (still) draw(); else raf = requestAnimationFrame(step);
    const ro = new ResizeObserver(() => { seed(); if (still) draw(); });
    ro.observe(cv);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="plexus" aria-hidden="true" />;
}
