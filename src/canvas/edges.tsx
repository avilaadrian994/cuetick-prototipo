import { BaseEdge, EdgeLabelRenderer } from '@xyflow/react';
import { SlidersHorizontal } from 'lucide-react';
import { DASH } from '../ui/Dash';
import type { EdgeProps, ConnectionLineComponentProps } from '@xyflow/react';

export type LinkData = { state: 'normal' | 'new' | 'removed' | 'conflict'; rel: boolean; dim: boolean;
  /** Only links of a Trade Station carry their volume mode (D30) */
  vol?: { text: string; tone: 'on' | 'mid' | 'off'; open: boolean; name: string; onOpen: () => void } };

/** Bezier handle to handle with horizontal exit/entry (Figma edge rule). */
/** Radius of the target dot: the link stops at its edge so the dot stays on top of the line. */
export const dotR = (handleId?: string | null) => (handleId?.startsWith('g:') ? 10 : 6);

export function LinkEdge({ id, sourceX, sourceY, targetX: tx, targetY, targetHandleId, data, selected }: EdgeProps & { data?: LinkData }) {
  const targetX = tx - dotR(targetHandleId);
  const dx = Math.max(50, Math.abs(targetX - sourceX) / 2);
  const path = `M ${sourceX} ${sourceY} C ${sourceX + dx} ${sourceY}, ${targetX - dx} ${targetY}, ${targetX} ${targetY}`;
  // The label sits on the curve, a little further along the longer the link climbs or drops, so that labels of neighbour links do not overlap
  const t = 0.5 + Math.min(0.12, Math.abs(targetY - sourceY) / 2400), u = 1 - t;
  const at = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  const vol = data?.vol;
  const st = data?.state ?? 'normal';
  let stroke = 'var(--c-cad5d9)';
  let dashed = false;
  if (data?.rel || selected) stroke = 'var(--c-32454b)';
  if (st === 'new') { stroke = selected ? 'var(--c-8a5208)' : 'var(--c-c27a12)'; dashed = true; }
  if (st === 'removed') { stroke = 'var(--c-d14343)'; dashed = true; }
  if (st === 'conflict') stroke = 'var(--c-ff5c6c)';
  return (
    <>
      <BaseEdge id={id} path={path} style={{ stroke, strokeWidth: selected ? 2 : 1.5, strokeLinecap: 'round', ...(dashed && DASH), opacity: data?.dim ? 0.25 : st === 'removed' ? 0.55 : 1, transition: 'opacity .15s' }} />
      {vol && <EdgeLabelRenderer>
        <button className={`vol-tag nodrag nopan ${vol.open ? 'open' : vol.tone}`} data-vol={id} aria-label={`Volume mode of ${vol.name}: ${vol.text}`} aria-expanded={vol.open}
          style={{ transform: `translate(-50%, -50%) translate(${at(sourceX, sourceX + dx, targetX - dx, targetX)}px, ${at(sourceY, sourceY, targetY, targetY)}px)`, opacity: data?.dim ? 0.25 : 1 }}
          onClick={(e) => { e.stopPropagation(); vol.onOpen(); }}><SlidersHorizontal size={14} strokeWidth={1.25} />{vol.text}</button>
      </EdgeLabelRenderer>}
    </>
  );
}

export const edgeTypes = { link: LinkEdge };

/**
 * Connection line while dragging a link. When a target is in reach it snaps to that target's
 * dot (left edge, vertical center of its hit area), not to the center of the card or row.
 */
export function SnapConnectionLine({ fromX, fromY, toX, toY, toNode, toHandle, connectionStatus }: ConnectionLineComponentProps) {
  let x = toX, y = toY;
  if (toNode && toHandle) {
    // While connecting, toHandle.x / y hold the center of the target hit area in flow coordinates.
    // Its dot sits on the left edge of that area.
    x = toHandle.x - toHandle.width / 2 - dotR(toHandle.id);
    y = toHandle.y;
  }
  const dx = Math.max(50, Math.abs(x - fromX) / 2);
  const d = `M ${fromX} ${fromY} C ${fromX + dx} ${fromY}, ${x - dx} ${y}, ${x} ${y}`;
  const stroke = connectionStatus === 'invalid' ? 'var(--c-d14343)' : 'var(--c-1f9d55)';
  return (
    <g>
      <path d={d} fill="none" stroke={stroke} strokeWidth={1.5} strokeLinecap="round" />
    </g>
  );
}
