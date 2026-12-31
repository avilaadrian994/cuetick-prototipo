import { useLayoutEffect, useRef, useState } from 'react';
import { useEdges, useNodes, useReactFlow, useViewport } from '@xyflow/react';

const W = 220, H = 140, PAD = 8;
type Box = { x: number; y: number; w: number; h: number };

/** Canvas minimap (R53): neutral shapes, no states and no notes. Click centres that point, dragging pans; the zoom never changes. */
export function Minimap() {
  const rf = useReactFlow();
  const nodes = useNodes();
  const edges = useEdges();
  const vp = useViewport();
  const svg = useRef<SVGSVGElement>(null);
  const [[cw, ch], setSize] = useState([1, 1]);
  useLayoutEffect(() => {
    const el = svg.current?.closest('.cv'); if (!el) return;
    const read = () => setSize([el.clientWidth, el.clientHeight]);
    read();
    const ro = new ResizeObserver(read); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // While dragging, the scale stays fixed so the map does not move under the pointer.
  const [drag, setDrag] = useState<{ box: Box; dx: number; dy: number } | null>(null);

  const view: Box = { x: -vp.x / vp.zoom, y: -vp.y / vp.zoom, w: cw / vp.zoom, h: ch / vp.zoom };
  const boxes = nodes.map((n) => ({ id: n.id, auto: n.type === 'auto', x: n.position.x, y: n.position.y, w: n.measured?.width ?? 228, h: n.measured?.height ?? 80 }));
  const all: Box[] = [view, ...boxes];
  const x0 = Math.min(...all.map((b) => b.x)), y0 = Math.min(...all.map((b) => b.y));
  const box = drag?.box ?? { x: x0, y: y0, w: Math.max(...all.map((b) => b.x + b.w)) - x0, h: Math.max(...all.map((b) => b.y + b.h)) - y0 };
  const k = Math.min((W - PAD * 2) / box.w, (H - PAD * 2) / box.h);
  const ox = (W - box.w * k) / 2 - box.x * k, oy = (H - box.h * k) / 2 - box.y * k;
  const r = (b: Box) => ({ x: b.x * k + ox, y: b.y * k + oy, width: b.w * k, height: b.h * k });
  const v = r(view);

  const handleAt = (nodeId: string, handleId: string | null | undefined, side: 'source' | 'target') => {
    const n = rf.getInternalNode(nodeId); if (!n) return null;
    const hb = n.internals.handleBounds?.[side]?.find((h) => h.id === handleId);
    const p = n.internals.positionAbsolute;
    if (!hb) return null;
    return { x: (p.x + hb.x + (side === 'source' ? hb.width : 0)) * k + ox, y: (p.y + hb.y + hb.height / 2) * k + oy };
  };
  const flowAt = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    return { x: (e.clientX - b.left - ox) / k, y: (e.clientY - b.top - oy) / k };
  };
  const centre = (x: number, y: number) => rf.setViewport({ x: cw / 2 - x * vp.zoom, y: ch / 2 - y * vp.zoom, zoom: vp.zoom });
  return (
    <svg ref={svg} className={`minimap${drag ? ' drag' : ''}`} width={W} height={H} role="img" aria-label="Canvas minimap"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = flowAt(e);
        let c = { x: view.x + view.w / 2, y: view.y + view.h / 2 };
        const inside = p.x >= view.x && p.x <= view.x + view.w && p.y >= view.y && p.y <= view.y + view.h;
        if (!inside) { c = p; centre(p.x, p.y); }
        setDrag({ box, dx: c.x - p.x, dy: c.y - p.y });
      }}
      onPointerMove={(e) => { if (!drag) return; const p = flowAt(e); centre(p.x + drag.dx, p.y + drag.dy); }}
      onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
      {edges.filter((e) => !e.id.startsWith('rm-')).map((e) => {
        const a = handleAt(e.source, e.sourceHandle, 'source'), b = handleAt(e.target, e.targetHandle, 'target');
        if (!a || !b) return null;
        const d = Math.abs(b.x - a.x) / 2;
        return <path key={e.id} className="l" d={`M${a.x} ${a.y}C${a.x + d} ${a.y} ${b.x - d} ${b.y} ${b.x} ${b.y}`} />;
      })}
      {boxes.map((b) => { const q = r(b); return <rect key={b.id} className="n" {...q} rx={b.auto ? q.height / 2 : 3} />; })}
      <path className="m" fillRule="evenodd" d={`M0 0H${W}V${H}H0ZM${v.x} ${v.y}V${v.y + v.height}H${v.x + v.width}V${v.y}Z`} />
      <rect className="v" {...v} rx={4} />
    </svg>
  );
}
