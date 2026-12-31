import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, X } from 'lucide-react';
import { useViewport } from '@xyflow/react';
import { useApp } from '../store/app';
import { targetName } from '../store/logic';
import { destOf, parseNum, setDest } from '../store/station';
import type { Config, Destination, Link, Rounding } from '../data/types';

const MODES = ['Mirror', 'Multiplier', 'Proportional'] as const;
const ROUND: [Rounding, string][] = [['Skip', 'Skip if it needs rounding'], ['Down', 'Use the next lower volume allowed'], ['Nearest', 'Use the closest volume allowed'], ['Up', 'Use the next higher volume allowed']];

/** Volume mode of one link of a Trade Station, beside its label (R106 to R108). Edition waits for Apply; Action saves now, for the next orders. */
export function VolumeWindow({ l, cfg, editing, small, onClose }: { l: Link; cfg: Config; editing: boolean; small: boolean; onClose: () => void }) {
  const s = useApp();
  const a = cfg.automations.find((x) => x.id === l.source)!;
  const cur = destOf(a, l.target);
  const [mode, setMode] = useState(cur.mode);
  const [factor, setFactor] = useState(String(cur.factor));
  const [base, setBase] = useState(cur.base);
  const [cap, setCap] = useState(cur.capital.toLocaleString('en-US'));
  const [rounding, setRounding] = useState(cur.rounding);
  const [tried, setTried] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  const vp = useViewport();
  const f = parseNum(factor), c = parseNum(cap);
  const fErr = mode === 'Multiplier' && !(f && f > 0) ? 'Enter a number above 0.' : undefined;
  const cErr = mode === 'Proportional' && !(c && c > 0) ? 'Enter an amount above 0.' : undefined;

  // Beside the label: above it, or below when it does not fit, and always inside the canvas
  useLayoutEffect(() => {
    const el = ref.current; const lb = document.querySelector(`[data-vol="${l.id}"]`)?.getBoundingClientRect(); const cv = document.querySelector('.cv')?.getBoundingClientRect();
    if (small || !el || !lb || !cv) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const above = lb.top - cv.top - h - 10, below = lb.bottom - cv.top + 10;
    el.style.left = `${Math.max(12, Math.min(cv.width - w - 12, lb.left - cv.left + lb.width / 2 - w / 2))}px`;
    el.style.top = `${Math.max(12, above >= 12 ? above : Math.min(cv.height - h - 12, below))}px`;
    el.style.visibility = '';
  }, [vp.x, vp.y, vp.zoom, mode, l.id, small, fErr, cErr, tried]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.rnd .menu')) { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);

  const save = () => {
    if (fErr || cErr) { setTried(true); return; }
    const d: Destination = { targetKey: l.target, mode, factor: mode === 'Multiplier' ? f! : cur.factor, base, capital: mode === 'Proportional' ? c! : cur.capital, rounding };
    const put = (x: Config) => { const st = x.automations.find((y) => y.id === a.id); if (st) setDest(st, d); };
    const same = JSON.stringify(d) === JSON.stringify({ targetKey: l.target, mode: cur.mode, factor: cur.factor, base: cur.base, capital: cur.capital, rounding: cur.rounding });
    if (!same && editing) s.edit(put);
    if (!same && !editing) { s.patchLive(put); s.toast({ tone: 'success', title: 'Volume mode saved', detail: 'It applies to the next orders.' }); }
    onClose();
  };
  const form = (
    <form ref={ref} className={`volw${small ? ' m-sheet' : ''}`} role="dialog" aria-label="Volume mode" style={small ? undefined : { visibility: 'hidden' }} onSubmit={(e) => { e.preventDefault(); save(); }}>
      {small && <span className="grab" />}
      <div className="vw-hd"><b>{a.name} <ArrowRight size={13} strokeWidth={1.5} aria-label="to" /> {targetName(cfg, l.target)}</b><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={16} strokeWidth={1.25} /></button></div>
      <div className="sec-title">Volume mode</div>
      <div className="seg full tight">{MODES.map((m) => <button type="button" key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>)}</div>
      {mode === 'Mirror' && <p className="vw-tx">{l.target.startsWith('g:') ? 'Each account receives' : 'The account receives'} the volume of the order.</p>}
      {mode === 'Multiplier' && <div className="field"><label htmlFor="vw-f">Factor</label><input id="vw-f" className={`input filled${tried && fErr ? ' error' : ''}`} inputMode="decimal" autoComplete="off" value={factor} onChange={(e) => setFactor(e.target.value)} />{tried && fErr && <span className="err">{fErr}</span>}</div>}
      {mode === 'Proportional' && <div className="two">
        <div className="field"><label htmlFor="vw-b">Based on</label><select id="vw-b" className="input filled" value={base} onChange={(e) => setBase(e.target.value as typeof base)}><option>Balance</option><option>Equity</option></select></div>
        <div className="field"><label htmlFor="vw-c">Reference capital</label><div className="in-u"><input id="vw-c" className={`input filled${tried && cErr ? ' error' : ''}`} inputMode="decimal" autoComplete="off" value={cap} onChange={(e) => setCap(e.target.value)} onBlur={() => c && setCap(c.toLocaleString('en-US'))} /><span>USD</span></div>{tried && cErr && <span className="err">{cErr}</span>}</div>
      </div>}
      <div className="field"><label id="vw-r">Rounding</label><Round v={rounding} onPick={setRounding} /></div>
      <div className="two"><button type="button" className="btn h36" onClick={onClose}>Cancel</button><button className="btn dark h36">{editing ? 'Done' : 'Save'}</button></div>
    </form>
  );
  return small ? <div className="m-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>{form}</div> : form;
}

function Round({ v, onPick }: { v: Rounding; onPick: (v: Rounding) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', out, true);
    return () => window.removeEventListener('pointerdown', out, true);
  }, [open]);
  const key = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const l = [...box.current!.querySelectorAll<HTMLElement>('[role="option"]')]; const i = l.indexOf(document.activeElement as HTMLElement);
      l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus();
    }
  };
  return (
    <div className="rnd" ref={box} onKeyDown={key}>
      <button type="button" className={`input filled pick${open ? ' open' : ''}`} aria-haspopup="listbox" aria-expanded={open} aria-labelledby="vw-r" onClick={() => setOpen(!open)}>{v}<ChevronDown size={16} strokeWidth={1.25} /></button>
      {open && <div className="menu" role="listbox" aria-labelledby="vw-r">{ROUND.map(([k, d]) => <button type="button" key={k} role="option" aria-selected={k === v} onClick={() => { onPick(k); setOpen(false); }}><span><b>{k}</b><small>{d}</small></span>{k === v && <Check size={16} strokeWidth={1.25} />}</button>)}</div>}
    </div>
  );
}
