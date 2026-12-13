import type { ReactNode } from 'react';
import { Info } from 'lucide-react';

/** Info icon with a white tooltip on hover or focus. */
export function Tip({ children, align = 'left', size = 14 }: { children: ReactNode; align?: 'left' | 'right'; size?: number }) {
  return (
    <span className={`tip tip-${align}`} tabIndex={0}>
      <Info size={size} strokeWidth={1} />
      <span className="tip-box" role="tooltip">{children}</span>
    </span>
  );
}
