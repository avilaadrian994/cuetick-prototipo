import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useApp } from '../store/app';
import { accountsOf, kindLabel, reachedAccounts, splitKey, targetName } from '../store/logic';
import { Tip } from '../ui/Tip';
import type { Config, Ticket } from '../data/types';

/* Pieces shared by every panel of the Inspector */

export function Sec({ title, children, first }: { title: string; children: ReactNode; first?: boolean }) {
  return <div className="sec" style={first ? { borderTop: 0, paddingTop: 0, marginTop: 18 } : undefined}><div className="sec-title">{title}</div>{children}</div>;
}

/** Only the kind and the name (R68): the state lives in its own section. */
export function Head({ k, name, status }: { k: string; name: string; status?: ReactNode }) {
  return <div className="ihead"><div className="k">{k}</div><div className="n">{name}</div>{status && <div className="s">{status}</div>}</div>;
}

export const Label = ({ children, tip, optional }: { children: ReactNode; tip?: string; optional?: boolean }) => (
  <label className="lbl-row">{children}{optional && <span className="opt">Optional</span>}{tip && <Tip>{tip}</Tip>}</label>
);

export function TextField({ label, value, onCommit, error, help, tip, optional, mono, readOnly, type, secret }: { label: string; value: string; onCommit?: (v: string) => void; error?: string; help?: string; tip?: string; optional?: boolean; mono?: boolean; readOnly?: boolean; type?: string; secret?: boolean }) {
  const [v, setV] = useState(value);
  const [show, setShow] = useState(false);
  useEffect(() => setV(value), [value]);
  const commit = () => { if (v !== value) onCommit?.(v); };
  return (
    <div className="field">
      <Label tip={tip} optional={optional}>{label}</Label>
      <div className="in-wrap">
        <input className={`input filled${error ? ' error' : ''}${secret && !show ? ' secret' : ''}`} aria-label={label} aria-invalid={!!error} autoComplete="off" style={mono ? { fontFamily: 'ui-monospace, monospace', fontSize: 12.5 } : secret ? { paddingRight: 40 } : undefined} value={v} readOnly={readOnly} type={type}
          onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        {secret && <button type="button" className="icon-btn" aria-label={show ? `Hide ${label}` : `Show ${label}`} onClick={() => setShow(!show)}>{show ? <Eye size={16} strokeWidth={1} /> : <EyeOff size={16} strokeWidth={1} />}</button>}
      </div>
      {error ? <span className="err">{error}</span> : help && <span className="help">{help}</span>}
    </div>
  );
}

const DOT: Record<string, string> = { connected: 'green', running: 'green', enabled: 'green', connecting: 'amber', reconnecting: 'amber', failed: 'red' };
/** State with its control beside it (R69). */
export function State({ st, label, children }: { st: string; label?: string; children: ReactNode }) {
  return <Sec title="State"><div className="state"><span className={`dot ${DOT[st] ?? 'gray'}`} /><b>{label ?? st[0].toUpperCase() + st.slice(1)}</b>{children}</div></Sec>;
}

export const Rows = ({ rows }: { rows: [string, ReactNode, string?][] }) => (
  <>{rows.map(([k, v, tip]) => <div className="kv" key={k}><span className="lbl-row">{k}{tip && <Tip>{tip}</Tip>}</span><span>{v}</span></div>)}</>
);
/** What happened today, only in Action and read only (R71). */
export const Activity = ({ rows }: { rows: [string, ReactNode][] }) => <Sec title="Activity"><Rows rows={rows} /></Sec>;

/** Time of day; with the date when it was not today. */
export function clock(at: number) {
  const d = new Date(at); const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${t}`;
}
export function lastTrade(ts: Ticket[]) {
  const t = [...ts].sort((a, b) => b.at - a.at)[0];
  return t ? `${t.side.toUpperCase()} ${t.instrument} · ${clock(t.at)}` : '-';
}

/** Accounts an automation reaches and how; also in Calendar preview. */
export function targetRows(cfg: Config, id: string) {
  return cfg.links.filter((l) => l.source === id).flatMap((l) => {
    const [t, tid] = splitKey(l.target); const accs = accountsOf(cfg, l.target);
    if (t === 'g' && !accs.length) return [{ k: l.id, id: tid, name: targetName(cfg, l.target), via: 'No accounts yet' }];
    return accs.map((a) => ({ k: `${l.id}${a.id}`, id: a.id, name: a.name, via: t === 'g' ? `via ${targetName(cfg, l.target)}` : 'Direct' }));
  });
}
/** Always open (R70). */
export function Targets({ id, cfg }: { id: string; cfg: Config }) {
  const select = useApp((s) => s.select);
  const rows = targetRows(cfg, id);
  return (
    <Sec title="Targets">
      {rows.map((r) => <button key={r.k} className="kv reach" onClick={() => select({ kind: 'node', id: r.id })}><span>{r.name}</span><span>{r.via}</span></button>)}
      {!rows.length && <p className="none">No targets yet</p>}
    </Sec>
  );
}

/** Automations that reach a group or an account (R72). */
export function Sources({ target, cfg, kinds }: { target: string; cfg: Config; /** Show what each source is; a group is always reached directly */ kinds?: boolean }) {
  const select = useApp((s) => s.select);
  const [t, id] = splitKey(target);
  const group = t === 'a' ? cfg.accounts.find((a) => a.id === id)?.groupId : null;
  const rows = cfg.links.filter((l) => l.target === target || (group && l.target === `g:${group}`)).flatMap((l) => {
    const au = cfg.automations.find((a) => a.id === l.source);
    return au ? [{ k: l.id, id: au.id, name: au.name, via: kinds ? kindLabel[au.kind] : l.target === target ? 'Direct' : `via ${targetName(cfg, l.target)}` }] : [];
  });
  return (
    <Sec title="Sources">
      {rows.map((r) => <button key={r.k} className="kv reach" onClick={() => select({ kind: 'node', id: r.id })}><span>{r.name}</span><span>{r.via}</span></button>)}
      {!rows.length && <p className="none">No sources yet</p>}
    </Sec>
  );
}

export const reachCount = (cfg: Config, id: string) => reachedAccounts(cfg, id).length;
