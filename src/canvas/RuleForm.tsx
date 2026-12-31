import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, Plus, X } from 'lucide-react';
import { useApp } from '../store/app';
import { WEEK, clashOf, clashText, dated, iso, lasts, longDate, parseTime, stepsError, symbolsText, wallNow, wd } from '../store/rules';
import type { Automation, CalendarRule, RuleAction } from '../data/types';
import { Label } from './parts';

export const newRule = (now: Date): CalendarRule => ({ id: `r-${Date.now()}`, name: '', enabled: true, timing: 'range', weekly: false, days: [wd(now)], date: iso(now), endDate: iso(now), start: '14:00:00', end: '15:00:00', before: 900, after: 900, actions: [{ kind: 'Block new orders', symbols: [] }] });

const clockText = (d: Date) => d.toLocaleTimeString('en-GB');

/** Takes the place of the list inside the panel (R82). Cancel and Save rule stay in sight. */
export function RuleForm({ cal, rule, isNew, onClose, onSave }: { cal: Automation; rule: CalendarRule; isNew: boolean; onClose: () => void; onSave: (r: CalendarRule) => void }) {
  const { draft, settings } = useApp();
  const now = wallNow(settings.tz);
  const [f, setF] = useState<CalendarRule>(() => ({ ...newRule(now), ...rule }));
  const [clash, setClash] = useState<{ name: string; text: string } | null>(null);
  const [named, setNamed] = useState(false);
  const [adding, setAdding] = useState(false);
  const before = useRef<RuleAction[] | null>(null);
  // The form starts at its top, and the list comes back where it was
  useLayoutEffect(() => {
    const box = document.querySelector('.inspector'); if (!box) return;
    const top = box.scrollTop; box.scrollTop = 0;
    return () => { requestAnimationFrame(() => { if (!document.querySelector('.rule-form')) box.scrollTop = top; }); };
  }, []);
  useEffect(() => { if (clash) document.querySelector('.rule-form .box.red')?.scrollIntoView({ block: 'nearest' }); }, [clash]);
  const set = (p: Partial<CalendarRule>) => { setF((x) => ({ ...x, ...p })); setClash(null); };
  const setAct = (fn: (l: RuleAction[]) => void) => { const l = f.actions.map((x) => ({ ...x })); fn(l); set({ actions: l }); };
  // At a time holds one single Flatten; the other steps come back when leaving it
  const timing = (t: CalendarRule['timing']) => {
    if (t === f.timing) return;
    if (t === 'at') { before.current = f.actions; set({ timing: t, actions: [f.actions.find((x) => x.kind === 'Flatten') ?? { kind: 'Flatten', symbols: [] }] }); }
    else { set({ timing: t, ...(f.timing === 'at' && before.current ? { actions: before.current } : {}) }); }
  };
  const start = parseTime(f.start), end = parseTime(f.end);
  const weekly = f.timing === 'range' && f.weekly;
  const ready = !!start && (f.timing !== 'range' || !!end) && !!f.date && !!f.endDate;
  const full: CalendarRule | null = ready ? { ...f, name: f.name.trim(), start: start!, end: end ?? f.end, weekly } : null;
  const win = full && !weekly ? dated(full) : null;
  const name = !f.name.trim() ? 'A name is required.' : (cal.rules ?? []).some((r) => r.id !== rule.id && r.name.toLowerCase() === f.name.trim().toLowerCase()) ? 'Another rule already uses this name.' : undefined;
  const badTime = (v: string | null) => (v ? undefined : 'Use HH:MM:SS.');
  const window = !ready ? undefined : weekly ? (!f.days.length ? 'Choose at least one day.' : start === end ? 'The end must be different from the start.' : undefined)
    : f.timing === 'range' && win!.end <= win!.start ? 'The end must be after the start.' : f.timing === 'event' && win!.end <= win!.start ? 'Set a time before or after the event.' : undefined;
  const steps = !f.actions.length ? 'Add at least one action.' : stepsError(f.actions);
  const save = () => {
    const hit = clashOf(draft, cal, full!, now);
    if (hit) setClash({ name: hit.b.rule.name, text: clashText(hit) }); else onSave(full!);
  };
  const pair = (a: ReactNode, b: ReactNode) => <div className="two">{a}{b}</div>;
  const time = (label: string, k: 'start' | 'end') => <TimeField label={label} value={f[k]} error={badTime(parseTime(f[k]))} onChange={(v) => set({ [k]: v })} />;
  return (
    <div className="sec rule-form">
      <div className="rf-hd">
        <button className="icon-btn" aria-label="Back to the rules" title="Back" onClick={onClose}><ArrowLeft size={16} strokeWidth={1.25} /></button>
        <b>{isNew ? 'New rule' : 'Edit rule'}</b><span>{f.enabled ? 'Enabled' : 'Disabled'}</span>
        <button className={`switch${f.enabled ? ' on' : ''}`} role="switch" aria-checked={f.enabled} aria-label="Rule enabled" onClick={() => set({ enabled: !f.enabled })} />
      </div>
      <div className="field"><Label>Name</Label><input className={`input filled${named && name ? ' error' : ''}`} aria-label="Rule name" value={f.name} placeholder="ECB rate decision" onBlur={() => setNamed(true)} onChange={(e) => set({ name: e.target.value })} />{named && name && <span className="err">{name}</span>}</div>
      <div className="field"><Label>Timing</Label><div className="seg full tight" role="group" aria-label="Timing">{([['range', 'Time range'], ['event', 'Around an event'], ['at', 'At a time']] as const).map(([k, l]) => <button key={k} className={f.timing === k ? 'on' : ''} aria-pressed={f.timing === k} onClick={() => timing(k)}>{l}</button>)}</div></div>
      {f.timing === 'range' && (
        <>
          <div className="kv rf-rep"><span>Repeat weekly</span><button className={`switch${f.weekly ? ' on' : ''}`} role="switch" aria-checked={f.weekly} aria-label="Repeat weekly" onClick={() => set({ weekly: !f.weekly })} /></div>
          {f.weekly
            ? <div className="days" role="group" aria-label="Days">{WEEK.map((d) => <button key={d} className={f.days.includes(d) ? 'on' : ''} aria-pressed={f.days.includes(d)} onClick={() => set({ days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] })}>{d}</button>)}</div>
            : pair(<DateField label="Start date" value={f.date!} onChange={(v) => set({ date: v, ...(f.endDate! < v ? { endDate: v } : {}) })} />, <DateField label="End date" value={f.endDate!} onChange={(v) => set({ endDate: v })} />)}
          {pair(time('Start time', 'start'), time('End time', 'end'))}
        </>
      )}
      {f.timing === 'at' && pair(<DateField label="Date" value={f.date!} onChange={(v) => set({ date: v })} />, time('Time', 'start'))}
      {f.timing === 'event' && (
        <>
          {pair(<DateField label="Date" value={f.date!} onChange={(v) => set({ date: v })} />, time('Event time', 'start'))}
          {pair(<Margin label="Before" value={f.before!} onChange={(v) => set({ before: v })} />, <Margin label="After" value={f.after!} onChange={(v) => set({ after: v })} />)}
          <div className="rf-win"><span>Window</span><b>{win ? `${clockText(win.start)}-${clockText(win.end)}` : '-'}</b><span>{win ? lasts(+win.end - +win.start) : ''}</span></div>
        </>
      )}
      {window && <p className="err rf-err">{window}</p>}
      <div className="rf-acts">
        <div className="rf-ahd"><div className="sec-title">Actions</div>
          {f.timing !== 'at' && <button className="btn" aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={16} strokeWidth={1.25} />Add action</button>}
          {adding && <><div className="veil" onClick={() => setAdding(false)} /><div className="menu" role="menu">{(['Flatten', 'Block new orders', 'Block all trades'] as const).map((k) => <button key={k} role="menuitem" onClick={() => { setAdding(false); setAct((l) => { if (k === 'Flatten') l.unshift({ kind: k, symbols: [] }); else l.push({ kind: k, symbols: [] }); }); }}>{k}</button>)}</div></>}
        </div>
        {f.actions.map((a, i) => (
          <div className="step" key={`${a.kind}${i}`}>
            <div className="st-hd"><span>{i + 1}</span><b>{a.kind}</b>
              {f.timing !== 'at' && <>
                <button className="icon-btn" aria-label={`Move ${a.kind} up`} disabled={!i} onClick={() => setAct((l) => { [l[i - 1], l[i]] = [l[i], l[i - 1]]; })}><ArrowUp size={16} strokeWidth={1.25} /></button>
                <button className="icon-btn" aria-label={`Move ${a.kind} down`} disabled={i === f.actions.length - 1} onClick={() => setAct((l) => { [l[i + 1], l[i]] = [l[i], l[i + 1]]; })}><ArrowDown size={16} strokeWidth={1.25} /></button>
                <button className="icon-btn" aria-label={`Remove ${a.kind}`} onClick={() => setAct((l) => { l.splice(i, 1); })}><X size={16} strokeWidth={1.25} /></button>
              </>}
            </div>
            <Symbols value={a.symbols} label={`Instruments of ${a.kind}`} onChange={(v) => setAct((l) => { l[i].symbols = v; })} />
          </div>
        ))}
        {steps && <p className="err" style={{ margin: '8px 0 0' }}>{steps}</p>}
        {clash && <div className="box red" role="alert"><b>Can't save · conflicts with {clash.name}</b><p>{clash.text}</p></div>}
      </div>
      <div className="rf-foot"><button className="btn plain" onClick={onClose}>Cancel</button><button className="btn dark" disabled={!full || !!name || !!window || !!steps} onClick={save}>Save rule</button></div>
    </div>
  );
}

function TimeField({ label, value, error, onChange }: { label: string; value: string; error?: string; onChange: (v: string) => void }) {
  return <div className="field"><Label>{label}</Label><input className={`input filled${error ? ' error' : ''}`} aria-label={label} inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} onBlur={() => { const t = parseTime(value); if (t) onChange(t); }} />{error && <span className="err">{error}</span>}</div>;
}
/** The date reads the same in every browser; the picker is the browser's own. */
function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <div className="field"><Label>{label}</Label><div className="input filled date"><span>{longDate(value)}</span><input type="date" aria-label={label} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* not supported: the field still takes the keyboard */ } }} /></div></div>;
}
function Margin({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const m = Math.floor(value / 60), s = value % 60; const n = (v: string, max: number) => Math.min(max, Number(v.replace(/\D/g, '')) || 0);
  return (
    <div className="field"><Label>{label}</Label><div className="input filled margin">
      <input inputMode="numeric" aria-label={`${label}, minutes`} value={m} onChange={(e) => onChange(n(e.target.value, 999) * 60 + s)} /><span>min</span><i />
      <input inputMode="numeric" aria-label={`${label}, seconds`} value={String(s).padStart(2, '0')} onChange={(e) => onChange(m * 60 + n(e.target.value.slice(-2), 59))} /><span>sec</span>
    </div></div>
  );
}
function Symbols({ value, label, onChange }: { value: string[]; label: string; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const list = useApp((s) => s.draft.instruments);
  const pick = (x: string) => onChange(list.filter((i) => (i === x ? !value.includes(x) : value.includes(i))));
  const item = (t: string, on: boolean, go: () => void) => <button key={t} role="option" aria-selected={on} onClick={go}><i className={on ? 'on' : ''}>{on && <Check size={11} strokeWidth={2} />}</i>{t}</button>;
  return (
    <div className="syms">
      <button className="input" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}><span>{symbolsText(value)}</span><ChevronDown size={16} strokeWidth={1.25} style={{ transform: open ? 'rotate(180deg)' : undefined }} /></button>
      {open && <div role="listbox" aria-multiselectable="true" aria-label={label}>{item('All symbols', !value.length, () => { onChange([]); setOpen(false); })}{list.map((x) => item(x, value.includes(x), () => pick(x)))}</div>}
    </div>
  );
}
