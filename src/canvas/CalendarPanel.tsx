import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../store/app';
import { autoState } from '../store/logic';
import { calendarActivity, clashPlace, clashTime, offset, ruleClashes, ruleState, schedule, symbolsText, wallNow } from '../store/rules';
import type { Automation, CalendarRule, Config } from '../data/types';
import { Modal } from '../ui/Modal';
import { Activity, Head, Sec, State, Targets, TextField } from './parts';
import { RuleForm, newRule } from './RuleForm';

export function CalendarPanel({ a, cfg, editing, nameError, upd }: { a: Automation; cfg: Config; editing: boolean; nameError?: string; upd: (fn: (x: Automation) => void) => void }) {
  const s = useApp();
  const [form, setForm] = useState<CalendarRule | null>(null);
  const [gone, setGone] = useState<CalendarRule | null>(null);
  const st = autoState(cfg, s.runtime, a.id); const on = st === 'enabled';
  const now = wallNow(s.settings.tz);
  const rules = a.rules ?? [];
  const clashes = editing ? ruleClashes(cfg, now).filter((c) => c.a.cal.id === a.id || c.b.cal.id === a.id) : [];
  const bad = new Set(clashes.flatMap((c) => [c.a.rule.id, c.b.rule.id]));
  const toggle = (r: CalendarRule) => {
    const put = (x?: Automation) => { const y = x?.rules?.find((z) => z.id === r.id); if (y) y.enabled = !r.enabled; };
    if (editing) upd(put); // waits for Apply
    else s.patchLive((c) => put(c.automations.find((x) => x.id === a.id)));
  };
  if (form && editing) return (
    <>
      <Head k="Calendar" name={a.name} />
      <RuleForm key={form.id} cal={a} rule={form} isNew={!rules.some((r) => r.id === form.id)} onClose={() => setForm(null)}
        onSave={(r) => { upd((x) => { const l = x.rules ??= []; const i = l.findIndex((y) => y.id === r.id); if (i >= 0) l[i] = r; else l.push(r); }); setForm(null); }} />
    </>
  );
  const c = clashes[0]; const other = c && (c.a.cal.id === a.id ? c.b : c.a);
  return (
    <>
      <Head k="Calendar" name={a.name} />
      {c && other && (
        <>
          <div className="box red" style={{ marginTop: 20 }}><b>Can't apply · rule conflict</b><p>{c.type === 'modes' ? 'Two Block modes would overlap on the same account and instrument.' : c.type === 'twice' ? 'Two rules would flatten the same instrument at the same time.' : 'A Flatten would run while another rule blocks all trades.'} Your draft is kept so you can fix it.</p></div>
          <Sec title="Conflict">
            <dl className="clash">
              <dt>Rules</dt>{[c.a, c.b].map((x) => <dd key={x.rule.id}>{x.rule.name} ({x.cal.name}) · {x.rule.actions.map((y) => y.kind).join(', ')}</dd>)}
              <dt>{c.accounts.length === 1 ? 'Account' : 'Accounts'}</dt><dd>{clashPlace(c)}</dd>
              <dt>Instrument</dt><dd>{symbolsText(c.symbols)}</dd>
              <dt>Time</dt><dd>{clashTime(c)} ({offset(s.settings.tz)})</dd>
            </dl>
            <button className="btn h36" onClick={() => (other.cal.id === a.id ? setForm(other.rule) : s.select({ kind: 'node', id: other.cal.id }))}>Open {other.rule.name}</button>
          </Sec>
        </>
      )}
      {editing && <Sec title="General"><TextField label="Name" value={a.name} error={nameError} onCommit={(v) => upd((x) => { x.name = v; })} /></Sec>}
      <State st={st}><button className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label="Enabled" onClick={() => s.setWanted([a.id], on ? 'disabled' : 'enabled')} /></State>
      {!editing && <Activity rows={calendarActivity(rules, on, now)} />}
      <Sec title="Rules">
        <p className="tz">Times in {offset(s.settings.tz)} · <Link to="/settings">Settings</Link></p>
        {rules.map((r) => {
          const rs = ruleState(r, now, on);
          const text = <><span className="r-n"><b>{r.name}</b><span className={`r-s ${rs.toLowerCase()}`}>{rs}</span></span>{schedule(r).map((x) => <span key={x} className="r-t">{x}</span>)}{r.actions.map((x, i) => <span key={i} className="r-a">{x.kind}</span>)}</>;
          return (
            <div key={r.id} className={`rule${r.enabled ? '' : ' off'}${bad.has(r.id) ? ' bad' : ''}`}>
              {editing ? <button className="r-b" aria-label={`Edit ${r.name}`} onClick={() => setForm(r)}>{text}</button> : <div className="r-b">{text}</div>}
              <button className={`switch${r.enabled ? ' on' : ''}`} role="switch" aria-checked={r.enabled} aria-label={`${r.name} enabled`} onClick={() => toggle(r)} />
              {editing && <button className="icon-btn r-x" aria-label={`Remove ${r.name}`} title="Remove" onClick={() => setGone(r)}><Trash2 size={16} strokeWidth={1.25} /></button>}
            </div>
          );
        })}
        {!rules.length && <p className="none">No rules yet</p>}
        {editing && <button className="btn wide" onClick={() => setForm(newRule(now))}><Plus size={16} strokeWidth={1.25} />Add rule</button>}
      </Sec>
      <Targets id={a.id} cfg={cfg} />
      {gone && (
        <Modal onClose={() => setGone(null)} width={560} className="pk">
          <h3>Remove {gone.name}?</h3><p className="sub">{a.name}</p>
          <p className="tx">This rule stops acting when you apply the changes.</p>
          <div className="actions"><button className="btn plain" onClick={() => setGone(null)}>Cancel</button><button className="btn dark" onClick={() => { upd((x) => { x.rules = x.rules!.filter((r) => r.id !== gone.id); }); setGone(null); }}>Remove</button></div>
        </Modal>
      )}
    </>
  );
}
