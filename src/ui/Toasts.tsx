import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../store/app';

/** On a page that scrolls: keeps its messages at the top of what is on screen. Goes first inside `.content`. */
export const PageToasts = ({ children }: { children?: ReactNode }) => <div className="toast-pin"><Toasts />{children}</div>;

/** inline: rendered inside the Canvas floating stack, under the unapplied-changes bar and on the same centre. */
export function Toasts({ top = 24, inline }: { top?: number; inline?: boolean }) {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismissToast);
  return (
    <div className={`toasts${inline ? ' inline' : ''}`} style={inline ? undefined : { top }}>
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          <div style={{ flex: 1 }}>
            <div className="t">{t.title}</div>
            {t.detail && <div className="d">{t.detail}</div>}
            {t.lines && (
              <div style={{ marginTop: 6, display: 'grid', gap: 2 }}>
                {t.lines.map((l, i) => (
                  <div key={i} className="d" style={{ color: l.tone === 'error' ? 'var(--red-d)' : undefined }}>{l.text}</div>
                ))}
              </div>
            )}
          </div>
          {t.action && <button className="toast-act" onClick={() => { dismiss(t.id); t.action!.run(); }}>{t.action.label}</button>}
          {t.tone !== 'mode' && <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => dismiss(t.id)} aria-label="Close"><X size={14} strokeWidth={1.5} /></button>}
        </div>
      ))}
    </div>
  );
}
