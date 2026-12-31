import { Copy } from 'lucide-react';
import { useApp } from '../store/app';
import { autoErrors, autoPlatform, autoState, platLabel } from '../store/logic';
import type { Automation, Config } from '../data/types';
import { seedConfig } from '../data/seed';
import { Activity, Head, Label, Rows, Sec, State, Targets, TextField, lastTrade } from './parts';

export function SignalPanel({ a, cfg, editing, nameError, upd }: { a: Automation; cfg: Config; editing: boolean; nameError?: string; upd: (fn: (x: Automation) => void) => void }) {
  const s = useApp();
  const st = autoState(cfg, s.runtime, a.id);
  const plat = autoPlatform(cfg, a);
  const unknown = plat === 'Unknown';
  const err = autoErrors(a, s.packages);
  const seeded = seedConfig.automations.find((x) => x.id === a.id)?.name;
  const got = s.tickets.filter((t) => t.origin === 'signal' && t.originName && [a.name, seeded].includes(t.originName));
  const isNew = !s.applied.automations.some((x) => x.id === a.id);
  const url = `https://hooks.cuetick.app/s/${a.id}`;
  const state = (
    <State st={st}>
      <span className={unknown ? 'tip sw' : undefined} tabIndex={unknown ? 0 : undefined}>
        <button className={`switch${st === 'enabled' ? ' on' : ''}`} role="switch" aria-checked={st === 'enabled'} aria-label="Enabled" disabled={unknown && st !== 'enabled'} onClick={() => s.setWanted([a.id], st === 'enabled' ? 'disabled' : 'enabled')} />
        {unknown && <span className="tip-box" role="tooltip">Link it to an account or group first</span>}
      </span>
    </State>
  );
  const link = (
    <div className="field">
      {editing ? <Label>URL</Label> : <label className="lbl-row">URL<span className="opt">HTTP POST</span></label>}
      <div className="url"><span title={isNew ? undefined : url}>{isNew ? 'Available after Apply' : url}</span>
        <button className="icon-btn" title="Copy URL" aria-label="Copy URL" disabled={isNew} onClick={() => { navigator.clipboard?.writeText(url).catch(() => {}); s.toast({ tone: 'success', title: 'URL copied' }); }}><Copy size={16} strokeWidth={1} /></button>
      </div>
    </div>
  );
  return (
    <>
      <Head k="Signal" name={a.name} />
      {editing ? (
        <>
          <Sec title="General">
            <TextField label="Name" value={a.name} error={nameError} onCommit={(v) => upd((x) => { x.name = v; })} />
            <Rows rows={[['Platform', platLabel(plat), 'It comes from the accounts this signal is linked to.']]} />
            <div className="field" style={{ marginTop: 9 }}><Label>Input</Label><select className="input filled" aria-label="Input" defaultValue="HTTP"><option>HTTP</option></select></div>
          </Sec>
          {state}
          <Sec title="HTTP settings">
            {link}
            <TextField label="Sign" optional secret tip="Six digits. If you set it, each signal must carry the same value in meta.sign." value={a.sign ?? ''} error={err.sign} onCommit={(v) => upd((x) => { x.sign = v.trim(); })} />
            <TextField label="Response timeout (s)" tip="How long the sender waits for an answer, from 0 to 15 seconds. After that Cuetick answers 202 and keeps working." value={String(a.timeout ?? 2)} error={err.timeout} onCommit={(v) => upd((x) => { x.timeout = num(v); })} />
          </Sec>
        </>
      ) : (
        <>
          {state}
          <Activity rows={[['Last received', lastTrade(got)], ['Received today', a.id === 'sig-tv' ? 12 : got.length]]} />
          <Sec title="HTTP">{link}</Sec>
        </>
      )}
      <Targets id={a.id} cfg={cfg} />
    </>
  );
}
/** A number when it is one; otherwise the text as typed, so that its error can be shown. */
const num = (v: string) => (v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v);
