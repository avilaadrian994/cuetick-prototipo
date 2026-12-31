import type { ReactNode } from 'react';
import { useEffect } from 'react';

export function Modal({ children, onClose, width, className }: { children: ReactNode; onClose: () => void; width?: number; className?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${className ? ` ${className}` : ''}`} style={width ? { width } : undefined}>{children}</div>
    </div>
  );
}
