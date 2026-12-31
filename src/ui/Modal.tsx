import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';

export function Modal({ children, onClose, width, className }: { children: ReactNode; onClose: () => void; width?: number; className?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  // on the shell, so that the veil covers the top bar and the toolbar too
  return createPortal(
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${className ? ` ${className}` : ''}`} style={width ? { width } : undefined}>{children}</div>
    </div>,
    document.querySelector('.shell') ?? document.body,
  );
}
