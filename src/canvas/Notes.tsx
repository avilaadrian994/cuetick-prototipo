import { useEffect, useRef, useState } from 'react';
import { useNodes, useReactFlow, useViewport } from '@xyflow/react';
import { Check, ChevronDown, ChevronUp, CircleCheck, Pencil, StickyNote, Trash2, X } from 'lucide-react';
import { useApp } from '../store/app';
import type { Note } from '../store/app';
import { useBp } from '../shell/useBp';

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};
type At = { x: number; y: number; nodeId?: string };
const inFilter = (n: Note, f: 'open' | 'resolved' | 'all') => f === 'all' || (f === 'resolved') === !!n.resolvedAt;

/** Personal notes (R51, R52): pins on the canvas or on a node, saved at once in both modes, outside Apply and Discard.
 *  A pin on a node moves with it. When that node is removed the pin stays where the node was. */
export function Notes() {
  const s = useApp();
  const vp = useViewport();
  const bp = useBp();
  const sheet = bp === 'phone' || bp === 'land'; // there the note opens in the bottom sheet, see NoteSheet
  const nodes = useNodes();
  const toScreen = (c: At) => {
    const o = c.nodeId ? nodes.find((x) => x.id === c.nodeId)?.position ?? s.layout[c.nodeId] : undefined;
    return { left: ((o?.x ?? 0) + c.x) * vp.zoom + vp.x, top: ((o?.y ?? 0) + c.y) * vp.zoom + vp.y };
  };
  const visible = s.notes.filter((n) => inFilter(n, s.noteFilter) || s.openNote === n.id);
  const open = visible.find((n) => n.id === s.openNote);
  return (
    <div className="note-layer">
      {visible.map((n) => (
        <button key={n.id} className={`note-pin${s.openNote === n.id ? ' on' : ''}`} style={toScreen(n)} aria-label={`${n.resolvedAt ? 'Resolved note' : 'Note'}: ${n.text}`}
          onClick={() => s.setOpenNote(s.openNote === n.id ? null : n.id)}>
          <Dot />
          {n.resolvedAt && <span className="ok"><Check size={11} strokeWidth={2} /></span>}
        </button>
      ))}
      {s.noteDraft && (
        <>
          <span className="note-pin on" style={toScreen(s.noteDraft)}><Dot /></span>
          {!sheet && <Card at={toScreen(s.noteDraft)}><DraftEditor /></Card>}
        </>
      )}
      {open && !sheet && <Card key={open.id} at={toScreen(open)}><NoteView n={open} /></Card>}
    </div>
  );
}

function DraftEditor() {
  const s = useApp();
  return <Editor title="New note" onSave={(text) => s.addNote({ ...s.noteDraft!, text })} onCancel={() => s.setNoteDraft(null)} />;
}

/** Phone: the open note, or the new one, takes the place of the list in the bottom sheet (side panel in landscape). */
export function NoteSheet() {
  const s = useApp();
  const open = s.notes.find((n) => n.id === s.openNote);
  return <div className="overview note-sheet">{s.noteDraft ? <DraftEditor /> : open && <NoteView key={open.id} n={open} />}</div>;
}

const Dot = () => <span className="d"><StickyNote size={15} strokeWidth={1.5} /></span>;

function Card({ at, children }: { at: { left: number; top: number }; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.left + 44, top: at.top - 78 });
  useEffect(() => {
    const el = ref.current; const box = el?.parentElement?.getBoundingClientRect(); if (!el || !box) return;
    const fit = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      // Keep the open note clear of the right column (notes panel and inspector).
      const panel = document.querySelector('.right-col')?.getBoundingClientRect();
      const maxRight = panel && panel.left > box.left + box.width / 2 ? panel.left - box.left - 12 : box.width - 16;
      let left = at.left + 44;
      if (left + w > maxRight) left = at.left - w - 12;
      setPos({ left: Math.max(16, left), top: Math.max(16, Math.min(at.top - 78, box.height - h - 16)) });
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [at.left, at.top]);
  return <div ref={ref} className="note-card" style={pos} onMouseDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>{children}</div>;
}

function NoteView({ n }: { n: Note }) {
  const s = useApp();
  const [edit, setEdit] = useState(false);
  if (edit) return <Editor title="Edit note" text={n.text} onSave={(t) => { s.editNote(n.id, t); setEdit(false); }} onCancel={() => setEdit(false)} />;
  return (
    <>
      <div className="note-hd">
        <b>Note</b>
        {!n.resolvedAt && <button className="icon-btn" title="Resolve" aria-label="Resolve" onClick={() => s.resolveNote(n.id, true)}><CircleCheck size={17} strokeWidth={1} /></button>}
        <button className="icon-btn" title="Delete" aria-label="Delete" onClick={() => s.deleteNote(n.id)}><Trash2 size={17} strokeWidth={1} /></button>
        <button className="icon-btn" title="Close" aria-label="Close" onClick={() => s.setOpenNote(null)}><X size={17} strokeWidth={1} /></button>
      </div>
      <p className="note-txt">{n.text}</p>
      <div className="note-ft">
        <span className={n.resolvedAt ? 'res' : ''}>{n.resolvedAt ? `Resolved ${ago(n.resolvedAt).toLowerCase()}` : ago(n.at)}</span>
        {n.resolvedAt
          ? <button onClick={() => s.resolveNote(n.id, false)}>Reopen</button>
          : <button onClick={() => setEdit(true)}><Pencil size={15} strokeWidth={1.25} />Edit</button>}
      </div>
    </>
  );
}

function Editor({ title, text = '', onSave, onCancel }: { title: string; text?: string; onSave: (t: string) => void; onCancel: () => void }) {
  const [t, setT] = useState(text);
  const save = () => { if (t.trim()) onSave(t.trim()); };
  return (
    <>
      <div className="note-hd"><b>{title}</b><button className="icon-btn" title="Close" aria-label="Close" onClick={onCancel}><X size={17} strokeWidth={1} /></button></div>
      <div className="note-ed">
        <textarea autoFocus value={t} placeholder="Write a note" onChange={(e) => setT(e.target.value)} onFocus={(e) => e.target.setSelectionRange(t.length, t.length)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }} />
        <div className="row">
          <button className="btn" onClick={onCancel}>Cancel</button>
          <button className="btn dark" disabled={!t.trim()} onClick={save}>Save</button>
        </div>
      </div>
    </>
  );
}

/** Moves the canvas so a note's pin sits left of centre (clear of the notes panel) and opens it. */
function useFocusNote() {
  const s = useApp();
  const rf = useReactFlow();
  return (n: Note) => {
    const o = n.nodeId ? rf.getInternalNode(n.nodeId)?.internals.positionAbsolute ?? s.layout[n.nodeId] : undefined;
    const x = (o?.x ?? 0) + n.x, y = (o?.y ?? 0) + n.y;
    const zoom = Math.max(rf.getZoom(), 0.9);
    const w = window.innerWidth, h = window.innerHeight;
    const land = h <= 500 && w <= 950, phone = !land && w <= 600;
    const desk = w > 1194;
    // Desktop: the panel is on the right and the note opens to the right of the pin. Tablet and phone: the panel is at the bottom.
    rf.setCenter(x + (desk ? 230 : phone ? 0 : 150) / zoom, y + (desk || land ? 0 : phone ? h * 0.12 : h * 0.2) / zoom, { zoom, duration: 450 });
    s.setOpenNote(n.id);
  };
}

/** Takes the place of the Overview while the Notes tool is on: newest first, with a filter that always starts on Open. */
export function NotesPanel() {
  const s = useApp();
  const focus = useFocusNote();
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
    const n = id && (cfg.groups.find((g) => g.id === id) ?? cfg.accounts.find((a) => a.id === id) ?? cfg.automations.find((a) => a.id === id));
    return n ? `On ${n.name}` : 'On the canvas';
  };
  const filters = ([['open', 'Open'], ['resolved', 'Resolved'], ['all', 'All notes']] as const).map(([k, label]) => ({ k, label, n: s.notes.filter((x) => inFilter(x, k)).length }));
  const cur = filters.find((f) => f.k === s.noteFilter)!;
  const list = s.notes.filter((n) => inFilter(n, s.noteFilter)).sort((a, b) => b.at - a.at);
  return (
    <div className="overview cpanel">
      <div className="cpanel-hd">
        <b>Notes</b>
        <div className="cfilter" ref={ref}>
          <button className={`cfilter-btn${menu ? ' open' : ''}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {cur.label}<span className="c">{cur.n}</span>{menu ? <ChevronUp size={15} strokeWidth={1} /> : <ChevronDown size={15} strokeWidth={1} />}
          </button>
          {menu && (
            <div className="tmenu" role="menu">
              {filters.map((f) => (
                <button key={f.k} role="menuitemradio" aria-checked={s.noteFilter === f.k} className={s.noteFilter === f.k ? 'on' : ''} onClick={() => { s.setNoteFilter(f.k); setMenu(false); }}>
                  <span className="ck">{s.noteFilter === f.k && <Check size={14} strokeWidth={1.5} />}</span>
                  <span>{f.label}</span>
                  <kbd>{f.n}</kbd>
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="icon-btn" aria-label="Close notes" title="Close notes (Esc)" onClick={() => s.setTool('select')}><X size={18} strokeWidth={1} /></button>
      </div>
      <div className="cpanel-list">
        {list.map((n) => (
          <button key={n.id} className={`crow${s.openNote === n.id ? ' on' : ''}`} onClick={() => focus(n)}>
            <span className="txt">{n.text}</span>
            <span className="meta">{where(n.nodeId)} · {ago(n.at)}</span>
            {n.resolvedAt && <span className="res"><CircleCheck size={14} strokeWidth={1.5} />Resolved {ago(n.resolvedAt).toLowerCase()}</span>}
          </button>
        ))}
        {!list.length && (
          <div className="cpanel-empty">
            <StickyNote size={20} strokeWidth={1} />
            {s.noteFilter === 'resolved' ? 'No resolved notes yet.' : 'No notes yet. Click the canvas or an element to add one.'}
          </div>
        )}
      </div>
    </div>
  );
}
