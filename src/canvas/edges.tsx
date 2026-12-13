import { BaseEdge } from '@xyflow/react';
import type { EdgeProps, ConnectionLineComponentProps } from '@xyflow/react';

export type LinkData = { state: 'normal' | 'new' | 'removed' | 'conflict'; rel: boolean; dim: boolean };

/** Bezier handle to handle with horizontal exit/entry (Figma edge rule). */
/** Radius of the target dot: the link stops at its edge so the dot stays on top of the line. */
export const dotR = (handleId?: string | null) => (handleId?.startsWith('g:') ? 10 : 6);

export function LinkEdge({ id, sourceX, sourceY, targetX: tx, targetY, targetHandleId, data, selected }: EdgeProps & { data?: LinkData }) {
  const targetX = tx - dotR(targetHandleId);
  const dx = Math.max(50, Math.abs(targetX - sourceX) / 2);
  const path = `M ${sourceX} ${sourceY} C ${sourceX + dx} ${sourceY}, ${targetX - dx} ${targetY}, ${targetX} ${targetY}`;
  const st = data?.state ?? 'normal';
  let stroke = 'var(--c-cad5d9)';
  let dash: string | undefined;
  if (data?.rel || selected) stroke = 'var(--c-32454b)';
  if (st === 'new') { stroke = selected ? 'var(--c-8a5208)' : 'var(--c-c27a12)'; dash = '5 4'; }
  if (st === 'removed') { stroke = 'var(--c-d14343)'; dash = '4 4'; }
  if (st === 'conflict') stroke = 'var(--c-ff5c6c)';
  return (
    <>
      <BaseEdge id={id} path={path} style={{ stroke, strokeWidth: selected ? 2 : 1.5, strokeDasharray: dash, strokeLinecap: 'round', opacity: data?.dim ? 0.25 : st === 'removed' ? 0.55 : 1, transition: 'opacity .15s' }} />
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
