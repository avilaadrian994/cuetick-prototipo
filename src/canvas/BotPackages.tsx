import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Minus, Plus, Trash2, X } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';
import { useApp } from '../store/app';
import { autoState, kindLabel, samePkg } from '../store/logic';
import { folders } from '../data/seed';
import type { Automation, Package } from '../data/types';
import { Modal } from '../ui/Modal';

const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Versions are chosen, installed and uninstalled here. What is installed is not part of the draft: Discard and Remove keep it (R79). */
export function BotPackages({ a, upd, onClose }: { a: Automation; upd: (fn: (x: Automation) => void) => void; onClose: () => void }) {
  const s = useApp();
  const [view, setView] = useState<'list' | 'install' | { gone: Package }>('list');
  const back = () => setView('list');
  const choose = (p: Package) => {
    if (samePkg(p, a)) return;
    upd((x) => {
      x.pkg = p.name; x.version = p.version; x.platform = p.platform;
      // same parameters keep their value; the rest start with the default of the new schema
      x.params = Object.fromEntries(p.params.map((q) => [q.key, x.params?.[q.key] ?? q.def]));
    });
  };
  /** Bots that need this version, in the live configuration or in the draft. */
  const users = (p: Package) => {
    const m = new Map<string, Automation>();
    [...s.applied.automations, ...s.draft.automations].forEach((b) => { if (samePkg(p, b)) m.set(b.id, s.draft.automations.find((x) => x.id === b.id) ?? b); });
    return [...m.values()];
  };
  if (view === 'install') return <Install onBack={back} onClose={onClose} onDone={(p) => { s.installPkg(p); choose(p); back(); }} />;
  if (typeof view === 'object') return <Uninstall p={view.gone} users={users(view.gone)} onBack={back} onClose={onClose} onDone={() => { s.uninstallPkg(view.gone); back(); }} />;
  return (
    <Modal onClose={onClose} width={560} className="pk">
      <h3>Bot packages</h3><p className="sub">{a.name}</p>
      <div className="pk-hd"><span className="sec-title">Installed</span><button className="btn" onClick={() => setView('install')}><Plus size={16} strokeWidth={1} />Install</button></div>
      <div className="pk-list">
        {s.packages.map((p) => {
          const on = samePkg(p, a); const u = users(p).map((x) => x.name);
          return (
            <div key={`${p.name}${p.version}`} className={`pk-row${on ? ' on' : ''}`}>
              <button className="ch" aria-pressed={on} onClick={() => choose(p)}><b>{p.name} · {p.version}</b><span>Installed {day(p.at)} · {u.length ? `Used by ${u.join(', ')}` : 'Not in use'}</span></button>
              {on && <Check size={16} strokeWidth={1.5} />}
              <button className="icon-btn" title="Uninstall" aria-label={`Uninstall ${p.name} ${p.version}`} onClick={() => setView({ gone: p })}><Trash2 size={16} strokeWidth={1} /></button>
            </div>
          );
        })}
        {!s.packages.length && <p className="none">No packages installed yet</p>}
      </div>
      <div className="actions"><button className="btn dark" onClick={onClose}>Done</button></div>
    </Modal>
  );
}

function Uninstall({ p, users, onBack, onClose, onDone }: { p: Package; users: Automation[]; onBack: () => void; onClose: () => void; onDone: () => void }) {
  const s = useApp(); const rf = useReactFlow();
  const names = users.map((u) => u.name).join(', ');
  return (
    <Modal onClose={onClose} width={560} className="pk">
      <h3>Uninstall {p.name} {p.version}?</h3><p className="sub">Bot packages</p>
      {users.length ? (
        <>
          <div className="box amber"><b>This version is in use</b><p>{names} {users.length === 1 ? 'uses' : 'use'} {p.version}. Change {users.length === 1 ? 'its' : 'their'} version and apply before uninstalling it.</p></div>
          <div className="pk-list">{users.map((u) => (
            <div key={u.id} className="pk-row"><div className="ch"><b>{u.name}</b><span>{kindLabel[u.kind]} · {u.platform} · {cap(autoState(s.applied, s.runtime, u.id))}</span></div>
              {s.draft.automations.some((x) => x.id === u.id) && <button className="lnk" onClick={() => { onClose(); s.select({ kind: 'node', id: u.id }); rf.fitView({ nodes: [{ id: u.id }], minZoom: rf.getZoom(), maxZoom: rf.getZoom(), duration: 500 }); }}>Show on canvas</button>}
            </div>
          ))}</div>
        </>
      ) : <p className="tx">No bot or draft uses this version. To use it again, install it from its project folder.</p>}
      <div className="actions"><button className="btn" onClick={onBack}>Cancel</button><button className="btn dark" disabled={!!users.length} onClick={onDone}>Uninstall</button></div>
    </Modal>
  );
}
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);

const steps = ['Python project found', 'parameters.schema.json is valid', 'Parameters form can be built'];
/** The browser cannot open a folder of the server, so the prototype offers sample folders. */
function Install({ onBack, onClose, onDone }: { onBack: () => void; onClose: () => void; onDone: (p: Package) => void }) {
  const packages = useApp((s) => s.packages);
  const [dir, setDir] = useState<(typeof folders)[number] | null>(null);
  const [step, setStep] = useState(0);
  const [bad, setBad] = useState(false);
  const [tries, setTries] = useState(0);
  const done = useRef(onDone); done.current = onDone;
  const twice = dir && packages.some((p) => samePkg(p, { pkg: dir.pkg.name, version: dir.pkg.version }));
  useEffect(() => {
    if (!dir || bad || twice) return;
    const t = setTimeout(() => {
      if (step === 1 && dir.error && tries === 0) setBad(true);
      else if (step === steps.length) done.current({ ...dir.pkg, at: Date.now() });
      else setStep(step + 1);
    }, step === steps.length ? 300 : 700);
    return () => clearTimeout(t);
  }, [dir, step, bad, tries, twice]);
  const start = (d: typeof dir) => { setDir(d); setStep(0); setBad(false); setTries(0); };
  return (
    <Modal onClose={onClose} width={560} className="pk">
      <h3>Install a version</h3><p className="sub">Bot packages</p>
      {!dir ? (
        <>
          <div className="lbl">Choose the project folder</div>
          <div className="pk-list">{folders.map((d) => <div className="pk-row" key={d.path}><button className="ch" onClick={() => start(d)}><b>{d.path}</b></button></div>)}</div>
        </>
      ) : (
        <>
          <div><div className="lbl">Project folder</div><div className="pk-dir"><span>{dir.path}</span><button className="lnk" onClick={() => start(null)}>Change</button></div></div>
          {twice ? <div className="box amber"><b>This version is already installed</b><p>{dir.pkg.name} {dir.pkg.version} is in the list. Choose it there, or change the folder.</p></div> : (
            <>
              <ul className="pk-steps">{steps.map((t, i) => {
                const st = i < step ? 'ok' : i > step ? '' : bad ? 'bad' : 'now';
                return <li key={t} className={st}><i>{st === 'ok' ? <Check size={11} /> : st === 'bad' ? <X size={11} /> : st === 'now' ? <Loader2 size={11} className="spin" /> : <Minus size={9} />}</i>{t}{i === 0 && st === 'ok' && <span>main.py</span>}</li>;
              })}</ul>
              {bad && <div className="box red"><b>The parameters schema is not valid</b><p>{dir.error}</p></div>}
              <p className="help" style={{ margin: 0 }}>{bad ? 'The version is not installed. Fix the file and try again.' : 'Nothing changes on the canvas while it validates.'}</p>
            </>
          )}
        </>
      )}
      <div className="actions">
        <button className="btn" onClick={onBack}>{bad ? 'Close' : 'Cancel'}</button>
        {bad ? <button className="btn dark" onClick={() => { setTries(tries + 1); setBad(false); }}>Try again</button> : dir && !twice && <button className="btn dark" disabled>Installing...</button>}
      </div>
    </Modal>
  );
}
