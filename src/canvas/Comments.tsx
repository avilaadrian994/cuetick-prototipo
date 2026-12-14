import { useEffect, useRef, useState } from 'react';
import { useNodes, useReactFlow, useViewport } from '@xyflow/react';
import { ArrowUp, Check, CheckCircle2, ChevronDown, ChevronUp, MessageSquare, RotateCcw, Trash2, X } from 'lucide-react';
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
  // Resolved threads show on the canvas only when the comments filter asks for them, or when one is opened from the list.
  const visible = s.comments.filter((c) => (!c.resolved || s.commentFilter !== 'open' || s.openComment === c.id) && (!c.nodeId || nodes.some((n) => n.id === c.nodeId)));
  const open = visible.find((c) => c.id === s.openComment);
  return (
    <div className="cmt-layer">
      {visible.map((c) => {
        const p = toScreen(c);
        return (
          <button key={c.id} className={`cmt-pin${s.openComment === c.id ? ' on' : ''}${c.resolved ? ' done' : ''}`} style={p} aria-label={`${c.resolved ? 'Resolved comment' : 'Comment'} by ${c.msgs[0].author}`}
            onClick={() => s.setOpenComment(s.openComment === c.id ? null : c.id)}>
            <span className="av">{initials(c.msgs[0].author)}</span>
            {c.resolved ? <span className="ok"><Check size={11} strokeWidth={2} /></span> : c.msgs.length > 1 && <span className="n">{c.msgs.length}</span>}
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
    // Keep the open thread clear of the right column (comments panel and inspector).
    const panel = document.querySelector('.right-col')?.getBoundingClientRect();
    const maxRight = panel && panel.left > box.left + box.width / 2 ? panel.left - box.left - 12 : box.width - 16;
    let left = at.left + 44, top = at.top - 36;
    if (left + w > maxRight) left = at.left - w - 12;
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
        <b>{c.resolved ? 'Resolved comment' : 'Comment'}</b>
        {c.resolved
          ? <button className="icon-btn" title="Reopen" onClick={() => { s.resolveComment(c.id, false); s.toast({ tone: 'info', title: 'Comment reopened' }); }}><RotateCcw size={17} strokeWidth={1} /></button>
          : <button className="icon-btn" title="Resolve" onClick={() => { s.resolveComment(c.id, true); s.toast({ tone: 'success', title: 'Comment resolved' }); }}><CheckCircle2 size={17} strokeWidth={1} /></button>}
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
      {c.resolved
        ? <div className="cmt-resolved"><CheckCircle2 size={14} strokeWidth={1.5} />Resolved by {c.resolvedBy ?? 'someone'} · {ago(c.resolvedAt ?? Date.now())}</div>
        : <Composer placeholder="Reply" onSend={(t) => s.replyComment(c.id, t)} onCancel={() => s.setOpenComment(null)} />}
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

/** Moves the canvas so a comment's pin sits left of centre (clear of the comments panel) and opens its thread. */
export function useFocusComment() {
  const s = useApp();
  const rf = useReactFlow();
  return (c: CommentThread) => {
    const n = c.nodeId ? rf.getInternalNode(c.nodeId) : undefined;
    const x = (n?.internals.positionAbsolute.x ?? 0) + c.x;
    const y = (n?.internals.positionAbsolute.y ?? 0) + c.y;
    const zoom = Math.max(rf.getZoom(), 0.9);
    const desk = window.innerWidth > 1194;
    // Desktop: the panel is on the right and the thread opens to the right of the pin. Tablet: the panel is at the bottom.
    rf.setCenter(x + (desk ? 230 / zoom : 150 / zoom), y + (desk ? 0 : window.innerHeight * 0.2 / zoom), { zoom, duration: 450 });
    s.setOpenComment(c.id);
  };
}

/** Right-hand panel shown while the Comment tool is on: every thread, newest activity first, with a filter
 *  for open, resolved (the history) or all comments. Clicking one centres it on the canvas and opens it. */
export function CommentsPanel() {
  const s = useApp();
  const focus = useFocusComment();
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(false); };
    window.addEventListener('mousedown', off);
    return () => window.removeEventListener('mousedown', off);
  }, [menu]);
  const cfg = s.mode === 'edition' ? s.draft : s.applied;
  const where = (id?: string) => {
    if (!id) return 'On the canvas';
    const n = cfg.groups.find((g) => g.id === id) ?? cfg.accounts.find((a) => a.id === id) ?? cfg.automations.find((a) => a.id === id);
    return n ? `On ${n.name}` : 'On a removed element';
  };
  const openN = s.comments.filter((c) => !c.resolved).length;
  const doneN = s.comments.length - openN;
  const filters = [
    { k: 'open' as const, label: 'Open', n: openN },
    { k: 'resolved' as const, label: 'Resolved', n: doneN },
    { k: 'all' as const, label: 'All comments', n: s.comments.length },
  ];
  const cur = filters.find((f) => f.k === s.commentFilter)!;
  const last = (c: CommentThread) => Math.max(c.msgs[c.msgs.length - 1].at, c.resolvedAt ?? 0);
  const list = s.comments
    .filter((c) => (s.commentFilter === 'all' ? true : s.commentFilter === 'resolved' ? c.resolved : !c.resolved))
    .sort((a, b) => last(b) - last(a));
  return (
    <div className="overview cpanel">
      <div className="cpanel-hd">
        <b>Comments</b>
        <div className="cfilter" ref={ref}>
          <button className={`cfilter-btn${menu ? ' open' : ''}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {cur.label}<span className="c">{cur.n}</span>{menu ? <ChevronUp size={15} strokeWidth={1} /> : <ChevronDown size={15} strokeWidth={1} />}
          </button>
          {menu && (
            <div className="tmenu" role="menu">
              {filters.map((f) => (
                <button key={f.k} role="menuitemradio" aria-checked={s.commentFilter === f.k} onClick={() => { s.setCommentFilter(f.k); setMenu(false); }}>
                  <span className="ck">{s.commentFilter === f.k && <Check size={14} strokeWidth={1.5} />}</span>
                  <span>{f.label}</span>
                  <kbd>{f.n}</kbd>
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="icon-btn" aria-label="Close comments" title="Close comments (Esc)" onClick={() => s.setTool('select')}><X size={18} strokeWidth={1} /></button>
      </div>
      <div className="cpanel-list">
        {list.map((c) => {
          const first = c.msgs[0];
          const replies = c.msgs.length - 1;
          return (
            <button key={c.id} className={`crow${s.openComment === c.id ? ' on' : ''}${c.resolved ? ' done' : ''}`} onClick={() => focus(c)}>
              <span className="av">{initials(first.author)}</span>
              <span className="t">
                <span className="who"><b>{first.author}</b><span>{ago(first.at)}</span></span>
                <span className="txt">{first.text}</span>
                <span className="meta">
                  {where(c.nodeId)}
                  {replies > 0 && ` · ${replies} ${replies === 1 ? 'reply' : 'replies'}`}
                </span>
                {c.resolved && <span className="res"><CheckCircle2 size={13} strokeWidth={1.5} />Resolved by {c.resolvedBy ?? 'someone'} · {ago(c.resolvedAt ?? Date.now())}</span>}
              </span>
            </button>
          );
        })}
        {!list.length && (
          <div className="cpanel-empty">
            <MessageSquare size={20} strokeWidth={1} />
            {s.commentFilter === 'resolved' ? 'No resolved comments yet. Resolved threads stay here as history.' : 'No comments yet. Click the canvas or an element to leave one.'}
          </div>
        )}
      </div>
    </div>
  );
}
