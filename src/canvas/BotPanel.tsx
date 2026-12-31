import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../store/app';
import { autoErrors, autoState, findPkg, platLabel } from '../store/logic';
import type { Automation, Config } from '../data/types';
import { seedConfig } from '../data/seed';
import { Modal } from '../ui/Modal';
import { BotPackages } from './BotPackages';
import { Activity, Head, Label, Rows, Sec, State, Targets, TextField, clock, lastTrade, reachCount } from './parts';

export function BotPanel({ a, cfg, editing, nameError, upd }: { a: Automation; cfg: Config; editing: boolean; nameError?: string; upd: (fn: (x: Automation) => void) => void }) {
  const s = useApp();
  const [pick, setPick] = useState(false);
  const [log, setLog] = useState(false);
  const st = autoState(cfg, s.runtime, a.id);
  const pkg = findPkg(s.packages, a);
  const err = autoErrors(a, s.packages);
  const pkgName = a.pkg ? `${a.pkg} · ${a.version}` : null;
  const live = s.applied.automations.find((x) => x.id === a.id);
  const mustStop = editing && s.runtime.automations[a.id] === 'running' && live && (live.version !== a.version || live.pkg !== a.pkg);
  const state = (
    <State st={st}>
      {st === 'running'
        ? <button className="btn danger" onClick={() => s.setWanted([a.id], 'stopped')}>Stop</button>
        : <button className="btn" disabled={!pkg} onClick={() => { s.setWanted([a.id], 'running'); if (!editing) { const n = reachCount(cfg, a.id); s.toast({ tone: 'success', title: `${a.name} started`, detail: `${a.executionMode} on ${n} account${n === 1 ? '' : 's'}.` }); } }}>Start</button>}
    </State>
  );
  const seeded = seedConfig.automations.find((x) => x.id === a.id)?.name;
  const sent = s.tickets.filter((t) => t.origin === 'bot' && t.originName && [a.name, seeded].includes(t.originName));
  const since = s.since[a.id];
  const [opened] = useState(() => Date.now());
  const end = since ?? opened;
  const seg = <T extends string>(label: string, all: readonly T[], value: T | undefined, set: (v: T) => void) => (
    <div className="field"><Label>{label}</Label><div className="seg full" role="group" aria-label={label}>{all.map((m) => <button key={m} className={value === m ? 'on' : ''} aria-pressed={value === m} onClick={() => set(m)}>{m}</button>)}</div></div>
  );
  return (
    <>
      <Head k="Bot" name={a.name} />
      {editing ? (
        <>
          <Sec title="General">
            <TextField label="Name" value={a.name} error={nameError} onCommit={(v) => upd((x) => { x.name = v; })} />
            <div className="field">
              <Label tip="The code this bot runs. Choose, install or uninstall versions in Bot packages.">Bot Package</Label>
              <button className={`input filled pick${pkgName ? '' : ' empty'}${err.version ? ' error' : ''}`} aria-label="Bot Package" onClick={() => setPick(true)}><span>{pkgName ?? 'Select package'}</span><ChevronRight size={16} strokeWidth={1.25} /></button>
              {err.version && <span className="err">{err.version}</span>}
            </div>
            <Rows rows={[['Platform', platLabel(a.platform ?? 'Unknown'), 'Declared by the package. The bot only reaches accounts on this platform.'], ['Runtime', pkg?.runtime ?? '-', 'The Python version the package runs on.']]} />
            {mustStop && <div className="box amber"><b>Stop the bot before you apply</b><p>{live.name} is running on {live.version}. Stop it in Action, then click Apply.</p></div>}
          </Sec>
          {state}
          <Sec title="Execution">
            {seg('Execution Mode', ['Dry Run', 'Live'] as const, a.executionMode, (v) => upd((x) => { x.executionMode = v; }))}
            {seg('Trade Management', ['Own trades', 'All trades'] as const, a.tradeManagement, (v) => upd((x) => { x.tradeManagement = v; }))}
          </Sec>
          {pkg && (
            <Sec title="Parameters">
              {pkg.unsupported
                ? <div className="box red"><b>The form could not be built</b><p>parameters.schema.json · {pkg.unsupported} Install a fixed version to edit the parameters.</p></div>
                : <div className="params">{pkg.params.map((p) => {
                  const v = a.params?.[p.key] ?? p.def; const set = (n: string | number | boolean) => upd((x) => { x.params = { ...x.params, [p.key]: n }; });
                  if (p.type === 'bool') return <div key={p.key} className="kv wide"><span>{p.label}</span><button className={`switch${v ? ' on' : ''}`} role="switch" aria-checked={!!v} aria-label={p.label} onClick={() => set(!v)} /></div>;
                  if (p.type === 'enum') return <div key={p.key} className="field wide"><Label>{p.label}</Label><select className="input filled" aria-label={p.label} value={String(v)} onChange={(e) => set(e.target.value)}>{p.options!.map((o) => <option key={o}>{o}</option>)}</select></div>;
                  const show = typeof v === 'number' && p.step ? v.toFixed(p.step) : String(v);
                  return <TextField key={p.key} label={p.label} value={show} error={err[p.key]} onCommit={(t) => set(t.trim() !== '' && Number.isFinite(Number(t)) ? Number(t) : t)} />;
                })}</div>}
            </Sec>
          )}
        </>
      ) : (
        <>
          {st === 'failed' && (
            <div className="failed-box">
              <div className="box red"><b>Stopped by an unhandled error</b><p>The bot raised an exception in on_signal(). A rejected order that the bot handles does not make it fail.</p></div>
              <button className="btn" onClick={() => setLog(true)}>View log</button>
            </div>
          )}
          <Sec title="General"><Rows rows={[['Platform', platLabel(a.platform ?? 'Unknown')], ['Bot Package', pkgName ?? '-'], ['Mode', a.executionMode]]} /></Sec>
          {state}
          <Activity rows={[
            [a.executionMode === 'Live' ? 'Last order' : 'Last simulation', sent.length ? lastTrade(sent) : a.id === 'bot-swing' ? 'BUY XAU/USD · 09:40' : '-'],
            [st === 'running' ? 'Running since' : 'Stopped at', since ? clock(since) : '-'],
          ]} />
        </>
      )}
      <Targets id={a.id} cfg={cfg} />
      {pick && <BotPackages a={a} upd={upd} onClose={() => setPick(false)} />}
      {log && (
        <Modal onClose={() => setLog(false)} width={560}>
          <h3>{a.name} log</h3>
          <pre className="log">{[
            `${clock(end - 180_000)}  INFO   ${pkgName} running in ${a.executionMode}`,
            `${clock(end - 60_000)}  INFO   on_signal() XAU/USD`,
            `${clock(end)}  ERROR  Unhandled exception in on_signal()`,
            '         File "main.py", line 84, in on_signal',
            "         KeyError: 'stop_loss'",
            `${clock(end)}  INFO   Bot stopped`,
          ].join('\n')}</pre>
          <div className="actions"><button className="btn dark" onClick={() => setLog(false)}>Close</button></div>
        </Modal>
      )}
    </>
  );
}
