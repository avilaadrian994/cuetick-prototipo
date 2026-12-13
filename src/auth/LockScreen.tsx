import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { useApp } from '../store/app';
import { PasswordInput } from './PasswordInput';
import './auth.css';

export function LockScreen() {
  const s = useApp();
  const [pw, setPw] = useState(''); const [err, setErr] = useState(false);
  const initials = s.auth.name.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="scrim" style={{ background: 'rgba(252,252,252,.72)', backdropFilter: 'blur(14px)', zIndex: 300 }}>
      <form className="modal" style={{ width: 440, textAlign: 'center' }} onSubmit={(e) => { e.preventDefault(); if (!s.unlock(pw)) { setErr(true); setPw(''); } }}>
        <div className="avatar" style={{ width: 52, height: 52, margin: '0 auto 12px', background: 'var(--c-e3f4f5)', fontSize: 16 }}>{initials}</div>
        <h3 style={{ fontSize: 20 }}>Session locked</h3>
        <p className="sub">{s.auth.email} · locked after 15 minutes without activity. Enter your password to continue where you were.</p>
        <div className="field" style={{ textAlign: 'left' }}><label>Password</label><PasswordInput value={pw} onChange={(v) => { setPw(v); setErr(false); }} error={err} autoFocus />{err && <span className="err">Wrong password.</span>}</div>
        <div className="row" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '10px 12px', fontSize: 12, textAlign: 'left', color: 'var(--text2)' }}><CircleCheck size={15} color="var(--green)" />Your accounts, bots and calendars keep running while the session is locked.</div>
        <button className="btn dark block" style={{ marginTop: 16 }} disabled={!pw}>Unlock</button>
        <button type="button" className="lnk" style={{ marginTop: 14, color: 'var(--cyan-d)', fontWeight: 500, textDecoration: 'underline', background: 'none', border: 0 }} onClick={s.signOut}>Sign out</button>
      </form>
    </div>
  );
}
