import { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useApp } from '../store/app';
import { groupPlatform, groupRunners } from '../store/logic';
import mt5 from '../assets/mt5.png';
import { StopFirst } from './StopFirst';

const STEPS = ['Connection', 'Validation', 'Where to place it'];
type Fail = { at: number; title: string; text: string };

/** What the broker would answer. Prototype only: a server without a dash does not exist, and a login with letters or the password "wrong" is rejected. */
const reply = (f: { login: string; server: string; password: string }): Fail | null =>
  !/^\S+-\S+$/.test(f.server.trim()) ? { at: 0, title: 'Server not found', text: 'No broker answers with this name. Go back and copy it as it appears in MetaTrader 5.' }
  : !/^\d+$/.test(f.login.trim()) || f.password === 'wrong' ? { at: 1, title: 'Invalid credentials', text: 'The broker rejected this login or password. Go back and check them.' } : null;

/** Three steps (R97). The account waits in the draft and connects on its own after Apply (R98). */
export function AddAccountModal({ onClose, at }: { onClose: () => void; at: { x: number; y: number } }) {
  const s = useApp();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ login: '', server: '', password: '' });
  const [show, setShow] = useState(false);
  /** Checks already answered: 3 is all of them */
  const [done, setDone] = useState(0);
  const [fail, setFail] = useState<Fail | null>(null);
  /** Null keeps the suggested name */
  const [typed, setTyped] = useState<string | null>(null);
  const [groupId, setGroupId] = useState('');
  const [stop, setStop] = useState<string[] | null>(null);
  const checking = step === 1 && done < 3 && !fail;

  useEffect(() => {
    if (!checking) return;
    const t = setTimeout(() => { const no = reply(f); if (no?.at === done) setFail(no); else setDone(done + 1); }, 700);
    return () => clearTimeout(t);
  }, [checking, done, f]);

  const name = typed ?? `${f.server.trim()} · ${f.login.trim()}`;
  const taken = s.draft.accounts.some((a) => a.name.trim().toLowerCase() === name.trim().toLowerCase());
  const nameError = taken ? 'Another account already uses this name.' : name.trim() ? undefined : 'Give the account a name.';
  const groups = s.draft.groups.filter((g) => ['Unknown', 'MT5'].includes(groupPlatform(s.draft, g.id)));
  const ready = step === 0 ? Object.values(f).every((x) => x.trim()) : step === 1 ? done === 3 : !nameError;
  const add = (ids: string[]) => {
    s.addAccount({ name: name.trim(), platform: 'MT5', path: '', login: f.login.trim(), server: f.server.trim(), groupId: groupId || null }, at, ids);
    s.toast({ tone: 'info', title: `${name.trim()} added to the draft`, detail: `It connects on its own when you press Apply.${ids.length ? ` ${ids.length === 1 ? 'The automation stops' : `The ${ids.length} automations stop`} then too.` : ''}` });
    onClose();
  };
  const next = () => {
    if (!ready) return;
    if (step === 0) { setDone(0); setFail(null); setStep(1); } else if (step === 1) setStep(2);
    else { const ids = groupId ? groupRunners(s.draft, s.runtime, [groupId]) : []; if (ids.length) setStop(ids); else add([]); }
  };
  if (stop) return <StopFirst verb="add" ids={stop} name={name.trim()} to={groupId} onClose={() => setStop(null)} onConfirm={() => add(stop)} />;

  const bad = (i: number) => (i === 1 ? step === 1 && !!fail : i === 2 && step === 2 && !!nameError);
  const field = (k: 'login' | 'server', label: string, ph: string) => (
    <div className="field"><label htmlFor={`aa-${k}`}>{label}</label><input id={`aa-${k}`} className="input filled" value={f[k]} placeholder={ph} autoComplete="off" autoFocus={k === 'login'} inputMode={k === 'login' ? 'numeric' : undefined} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
  );
  const place = (id: string, label: string, n?: number) => (
    <button key={id} type="button" role="radio" aria-checked={groupId === id} className={`pk-row plc${groupId === id ? ' on' : ''}`} onClick={() => setGroupId(id)}><b>{label}</b>{n !== undefined && <span>{n} account{n === 1 ? '' : 's'}</span>}{groupId === id && <Check size={16} strokeWidth={1.25} />}</button>
  );
  return (
    <Modal onClose={onClose} width={560} className="pk aa">
      <h3>Add an account</h3>
      <ol className="stepper">
        {STEPS.map((t, i) => (
          <li key={t} className={bad(i) ? 'now bad' : i === step ? 'now' : i < step ? 'ok' : ''} aria-current={i === step ? 'step' : undefined}>
            <i>{bad(i) ? '!' : i < step ? <Check size={14} strokeWidth={1.75} /> : i + 1}</i>
            <span><small>{bad(i) ? 'Needs attention' : `Step ${i + 1}`}</small><b>{t}</b></span>
          </li>
        ))}
      </ol>
      <form className="aa-body" onSubmit={(e) => { e.preventDefault(); next(); }}>
        {step === 0 && (
          <>
            <div className="field"><label>Platform</label>
              <div className="plat" role="radiogroup" aria-label="Platform">
                <button type="button" role="radio" aria-checked className="on"><img src={mt5} alt="" width={22} height={22} />MetaTrader 5</button>
                <button type="button" role="radio" aria-checked={false} disabled><svg width="22" height="14" viewBox="0 0 22 14" aria-hidden><path fill="#FF8A5F" d="M0 .42h4.78l8.42 8.61h.19V4.82H9.09V.42H22v4.4h-4.3v8.76H8.85L0 4.97V.42ZM0 9.27h4.54v4.31H0V9.27Z" /></svg>NinjaTrader 8<em>Coming soon</em></button>
              </div>
            </div>
            <div className="two">{field('login', 'Login', '10458377')}{field('server', 'Server', 'Broker-Server')}</div>
            <div className="field"><label htmlFor="aa-pw">Password</label>
              <div className="in-wrap"><input id="aa-pw" className="input filled" style={{ paddingRight: 40 }} type={show ? 'text' : 'password'} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
                <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <Eye size={16} strokeWidth={1} /> : <EyeOff size={16} strokeWidth={1} />}</button></div>
            </div>
          </>
        )}
        {step === 1 && (done === 3 ? (
          <div role="status"><div className="pk-row aa-ok"><i><Check size={13} strokeWidth={1.5} /></i>Connection verified</div><p className="tx">CueTick will try to connect when you click Apply.</p></div>
        ) : (
          <>
            <ul className="pk-steps round" aria-live="polite">
              {['Server found', 'Login and password accepted', 'Account data received'].map((t, i) => {
                const st = fail?.at === i ? 'bad' : i < done ? 'ok' : i === done && !fail ? 'now' : '';
                return <li key={t} className={st}><i>{st === 'ok' ? <Check size={13} strokeWidth={1.5} /> : st === 'bad' ? <X size={13} strokeWidth={1.5} /> : st === 'now' ? <u /> : <s />}</i>{st === 'bad' ? (i ? 'Login and password rejected' : 'Server not found') : t}{!i && st && <span>{f.server.trim()}</span>}</li>;
              })}
            </ul>
            {fail && <div className="box red" role="alert"><b>{fail.title}</b><p>{fail.text}</p></div>}
          </>
        ))}
        {step === 2 && (
          <>
            <div className="field"><label htmlFor="aa-name">Name</label><input id="aa-name" className={`input filled${nameError ? ' error' : ''}`} value={name} autoComplete="off" autoFocus onFocus={(e) => e.target.select()} aria-invalid={!!nameError} onChange={(e) => setTyped(e.target.value)} />{nameError && <span className="err">{nameError}</span>}</div>
            <div className="pk-list" role="radiogroup" aria-label="Where to place it">{place('', 'Alone on the canvas')}{groups.map((g) => place(g.id, `In ${g.name}`, s.draft.accounts.filter((a) => a.groupId === g.id).length))}</div>
          </>
        )}
        <div className="actions">
          {step > 0 && <button type="button" className="btn plain" onClick={() => setStep(step - 1)}>Back</button>}
          <button type="button" className="btn plain" onClick={onClose}>Cancel</button>
          <button className="btn dark" disabled={!ready}>{step === 2 ? 'Add to canvas' : 'Continue'}</button>
        </div>
      </form>
    </Modal>
  );
}
