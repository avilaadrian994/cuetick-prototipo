import { BaseEdge } from '@xyflow/react';
import type { EdgeProps } from '@xyflow/react';

export type LinkData = { state: 'normal' | 'new' | 'removed' | 'conflict'; rel: boolean; dim: boolean };

/** Bezier handle to handle with horizontal exit/entry (Figma edge rule). */
export function LinkEdge({ id, sourceX, sourceY, targetX, targetY, data, selected }: EdgeProps & { data?: LinkData }) {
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
