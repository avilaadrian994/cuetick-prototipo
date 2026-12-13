import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useApp } from '../store/app';
import { groupPlatform } from '../store/logic';
import type { Platform } from '../data/types';

export function AddAccountModal({ onClose, at }: { onClose: () => void; at: { x: number; y: number } }) {
  const s = useApp();
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ name: '', platform: 'MT5' as Platform, path: 'C:/MT5/terminal64.exe', login: '', server: '', password: '', portable: false, groupId: '' as string });
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const up = (k: keyof typeof f, v: string | boolean) => setF({ ...f, [k]: v });

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Give it a name.';
    else if (s.draft.accounts.some((a) => a.name.toLowerCase() === f.name.trim().toLowerCase())) e.name = 'Another account already uses this name.';
    if (f.platform === 'MT5' && !f.path.trim()) e.path = 'The path to the terminal is required.';
    if (!f.login.trim()) e.login = 'Required.';
    if (!f.server.trim()) e.server = 'Required.';
    setErr(e);
    return !Object.keys(e).length;
  };
  const next = async () => {
    if (step === 1) {
      if (!validate()) return;
      setStep(2); setChecking(true);
      await new Promise((r) => setTimeout(r, 1200));
      setChecking(false);
    } else if (step === 2) setStep(3);
    else {
      s.addAccount({ name: f.name.trim(), platform: f.platform, path: f.path, login: f.login, server: f.server, groupId: f.groupId || null }, at);
      s.toast({ tone: 'info', title: `${f.name} added to the draft`, detail: 'Apply to save it, then connect it from the panel.' });
      onClose();
    }
  };
  const groups = s.draft.groups.filter((g) => { const p = groupPlatform(s.draft, g.id); return p === 'Unknown' || p === f.platform; });
  const steps = ['Account data', 'Validation', 'Where to place it'];
  return (
    <Modal onClose={onClose} width={520}>
      <h3>Add an account</h3>
      <div className="row" style={{ gap: 6, margin: '12px 0 20px' }}>
        {steps.map((t, i) => (
          <div key={t} className="row" style={{ gap: 6, flex: 1 }}>
            <span style={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, background: step > i + 1 ? 'var(--green)' : step === i + 1 ? 'var(--text)' : 'var(--soft2)', color: step >= i + 1 ? 'var(--c-ffffff)' : 'var(--muted)' }}>{step > i + 1 ? <Check size={12} /> : i + 1}</span>
            <span style={{ fontSize: 12, fontWeight: step === i + 1 ? 500 : 400, color: step === i + 1 ? 'var(--text)' : 'var(--muted)' }}>{t}</span>
            {i < 2 && <span style={{ flex: 1, height: 1, background: 'var(--line)' }} />}
          </div>
        ))}
      </div>
      {step === 1 && (
        <>
          <div className="field"><label>Name</label><input className={`input${err.name ? ' error' : ''}`} value={f.name} onChange={(e) => up('name', e.target.value)} placeholder="e.g. live-gold" autoFocus />{err.name && <span className="err">{err.name}</span>}</div>
          <div className="field"><label>Platform</label>
            <div className="seg full">{(['MT5', 'OANDA'] as Platform[]).map((p) => <button key={p} className={f.platform === p ? 'on' : ''} onClick={() => up('platform', p)}>{p === 'MT5' ? 'MetaTrader 5' : 'OANDA'}</button>)}</div>
          </div>
          {f.platform === 'MT5' && <div className="field"><label>Terminal path</label><input className={`input${err.path ? ' error' : ''}`} value={f.path} onChange={(e) => up('path', e.target.value)} />{err.path && <span className="err">{err.path}</span>}</div>}
          <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
            <div className="field" style={{ flex: 1 }}><label>{f.platform === 'MT5' ? 'Login' : 'Account ID'}</label><input className={`input${err.login ? ' error' : ''}`} value={f.login} onChange={(e) => up('login', e.target.value)} />{err.login && <span className="err">{err.login}</span>}</div>
            <div className="field" style={{ flex: 1 }}><label>{f.platform === 'MT5' ? 'Server' : 'Environment'}</label><input className={`input${err.server ? ' error' : ''}`} value={f.server} onChange={(e) => up('server', e.target.value)} placeholder={f.platform === 'MT5' ? 'Broker-Server' : 'v20-Live'} />{err.server && <span className="err">{err.server}</span>}</div>
          </div>
          <div className="field"><label>Password</label><input className="input" type="password" value={f.password} onChange={(e) => up('password', e.target.value)} placeholder="Only if the terminal asks for it" /></div>
          {f.platform === 'MT5' && <label className="row" style={{ fontSize: 13 }}><button className={`switch${f.portable ? ' on' : ''}`} onClick={() => up('portable', !f.portable)} /> Portable mode</label>}
        </>
      )}
      {step === 2 && (
        <div style={{ display: 'grid', gap: 8 }}>
          {['Terminal found at the path', 'Login and server answer', 'Name is unique in the workspace'].map((t, i) => (
            <div key={t} className="row" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '12px 14px', fontSize: 13 }}>
              {checking && i > 0 ? <Loader2 size={16} className="spin" /> : <Check size={16} color="var(--green)" />}{t}
            </div>
          ))}
          <p className="help">{checking ? 'Checking the data…' : 'Everything looks right. The account will start disconnected; connect it after Apply.'}</p>
        </div>
      )}
      {step === 3 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <label className="row" style={{ border: '1px solid var(--line2)', borderRadius: 10, padding: 12, fontSize: 13 }}>
            <input type="radio" checked={!f.groupId} onChange={() => up('groupId', '')} /> Alone on the canvas
          </label>
          {groups.map((g) => (
            <label key={g.id} className="row" style={{ border: '1px solid var(--line2)', borderRadius: 10, padding: 12, fontSize: 13 }}>
              <input type="radio" checked={f.groupId === g.id} onChange={() => up('groupId', g.id)} /> In {g.name}
              <span className="help" style={{ marginLeft: 'auto' }}>{s.draft.accounts.filter((a) => a.groupId === g.id).length} accounts</span>
            </label>
          ))}
          <p className="help">Only groups of the same platform are shown: groups are homogeneous.</p>
        </div>
      )}
      <div className="actions">
        {step > 1 && <button className="btn" onClick={() => setStep(step - 1)} disabled={checking}>Back</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn dark" onClick={next} disabled={checking}>{step === 3 ? 'Add to canvas' : 'Continue'}</button>
      </div>
    </Modal>
  );
}
