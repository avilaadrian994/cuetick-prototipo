import { useEffect, useRef, useState } from 'react';
import { useNodes, useViewport } from '@xyflow/react';
import { ArrowUp, CheckCircle2, Trash2, X } from 'lucide-react';
import { useApp } from '../store/app';
import type { CommentThread } from '../store/app';

const initials = (n: string) => n.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase();
const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

/** Figma-style comments, simplified: pins on the canvas (attached to a node when dropped on one),
 *  a card with the thread, reply, resolve and delete. Pins keep their size at any zoom. */
export function Comments() {
  const s = useApp();
  const vp = useViewport();
  const nodes = useNodes();
  const toScreen = (c: { x: number; y: number; nodeId?: string }) => {
    const n = c.nodeId ? nodes.find((x) => x.id === c.nodeId) : undefined;
    const fx = (n?.position.x ?? 0) + c.x;
    const fy = (n?.position.y ?? 0) + c.y;
    return { left: fx * vp.zoom + vp.x, top: fy * vp.zoom + vp.y };
  };
  const visible = s.comments.filter((c) => !c.resolved && (!c.nodeId || nodes.some((n) => n.id === c.nodeId)));
  const open = visible.find((c) => c.id === s.openComment);
  return (
    <div className="cmt-layer">
      {visible.map((c) => {
        const p = toScreen(c);
        return (
          <button key={c.id} className={`cmt-pin${s.openComment === c.id ? ' on' : ''}`} style={p} aria-label={`Comment by ${c.msgs[0].author}`}
            onClick={() => s.setOpenComment(s.openComment === c.id ? null : c.id)}>
            <span className="av">{initials(c.msgs[0].author)}</span>
            {c.msgs.length > 1 && <span className="n">{c.msgs.length}</span>}
          </button>
        );
      })}
      {s.commentDraft && (
        <>
          <span className="cmt-pin draft" style={toScreen(s.commentDraft)}><span className="av">{initials(s.auth.name)}</span></span>
          <Card at={toScreen(s.commentDraft)}>
            <Composer autoFocus placeholder="Add a comment" onSend={(text) => s.addComment({ ...s.commentDraft!, text })} onCancel={() => s.setCommentDraft(null)} />
          </Card>
        </>
      )}
      {open && <Card at={toScreen(open)}><ThreadView c={open} /></Card>}
    </div>
  );
}

function Card({ at, children }: { at: { left: number; top: number }; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.left + 44, top: at.top - 36 });
  useEffect(() => {
    const el = ref.current; const box = el?.parentElement?.getBoundingClientRect(); if (!el || !box) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    let left = at.left + 44, top = at.top - 36;
    if (left + w > box.width - 16) left = at.left - w - 12;
    top = Math.max(16, Math.min(top, box.height - h - 16));
    setPos({ left, top });
  }, [at.left, at.top]);
  return <div ref={ref} className="cmt-card" style={pos} onMouseDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>{children}</div>;
}

function ThreadView({ c }: { c: CommentThread }) {
  const s = useApp();
  return (
    <>
      <div className="cmt-hd">
        <b>Comment</b>
        <button className="icon-btn" title="Resolve" onClick={() => { s.resolveComment(c.id, true); s.toast({ tone: 'success', title: 'Comment resolved' }); }}><CheckCircle2 size={17} strokeWidth={1} /></button>
        <button className="icon-btn" title="Delete thread" onClick={() => s.deleteComment(c.id)}><Trash2 size={17} strokeWidth={1} /></button>
        <button className="icon-btn" title="Close" onClick={() => s.setOpenComment(null)}><X size={17} strokeWidth={1} /></button>
      </div>
      <div className="cmt-msgs">
        {c.msgs.map((m) => (
          <div key={m.id} className="cmt-msg">
            <span className="av">{initials(m.author)}</span>
            <div><div className="who"><b>{m.author}</b><span>{ago(m.at)}</span></div><p>{m.text}</p></div>
          </div>
        ))}
      </div>
      <Composer placeholder="Reply" onSend={(t) => s.replyComment(c.id, t)} onCancel={() => s.setOpenComment(null)} />
    </>
  );
}

function Composer({ placeholder, onSend, onCancel, autoFocus }: { placeholder: string; onSend: (t: string) => void; onCancel: () => void; autoFocus?: boolean }) {
  const [t, setT] = useState('');
  const send = () => { if (t.trim()) { onSend(t.trim()); setT(''); } };
  return (
    <div className="cmt-comp">
      <textarea rows={1} autoFocus={autoFocus} value={t} placeholder={placeholder} onChange={(e) => setT(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }} />
      <button className="send" disabled={!t.trim()} aria-label="Post" onClick={send}><ArrowUp size={16} strokeWidth={1.5} /></button>
    </div>
  );
}
