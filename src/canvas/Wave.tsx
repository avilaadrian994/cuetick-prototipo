import { useRef } from 'react';
import type { Mode } from '../store/app';
import { useActionWave } from './motion';

/** The wave that crosses the canvas on entering Action. It only draws: clicks go through it. */
export function Wave({ mode }: { mode: Mode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useActionWave(ref, mode);
  return <canvas ref={ref} className="wave" aria-hidden />;
}
