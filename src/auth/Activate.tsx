import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CircleCheck, Clock } from 'lucide-react';
import { useApp } from '../store/app';
import { PasswordInput, pwRules } from './PasswordInput';
import { AuthFrame } from './Login';

export function Activate() {
  const s = useApp();
  const nav = useNavigate();
  const [q] = useSearchParams();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const email = s.auth.email;
  if (q.get('expired')) return (
    <AuthFrame note={<><b>Prototype.</b> <Link to="/invite">See a valid invitation</Link>.</>}>
      <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--amber-bg)', display: 'grid', placeItems: 'center', marginBottom: 14 }}><Clock size={20} strokeWidth={1} color="var(--amber)" /></div>
      <h1>This invitation has expired</h1>
      <p className="desc">Invitations work for 7 days. Ask Alain to send you a new one; it reaches the same email.</p>
      <a className="btn dark block" style={{ textDecoration: 'none' }} href="mailto:alain@example.com?subject=New CueTick invitation">Ask Alain for a new invitation</a>
      <p style={{ textAlign: 'center', marginTop: 16 }}><Link to="/login" className="lnk">I already have access</Link></p>
    </AuthFrame>
  );
  const rules = pwRules(pw, email, s.auth.name);
  const ok = rules.every((r) => r.ok) && pw === pw2;
  return (
    <AuthFrame note={<><b>Prototype.</b> Any password that meets the rules works and becomes your sign-in password.</>}>
      <h1>Activate your access</h1>
      <p className="desc">Alain invited you to CueTick. Create a password to start using it.</p>
      <div className="field"><label>Email</label><input className="input" readOnly value={email} /><span className="help">This is the address your invitation was sent to.</span></div>
      <div className="field"><label>Password</label><PasswordInput value={pw} onChange={setPw} autoFocus />
        <div>{rules.map((r) => <div key={r.t} className={`rule${r.ok ? ' ok' : ''}`}><CircleCheck size={13} strokeWidth={1.5} />{r.t}</div>)}</div>
      </div>
      <div className="field"><label>Repeat password</label><PasswordInput value={pw2} onChange={setPw2} error={!!pw2 && pw2 !== pw} />{pw2 && pw2 !== pw && <span className="err">Passwords do not match.</span>}</div>
      <button className="btn dark block" disabled={!ok} onClick={() => { s.setPassword(pw); s.signIn(email, pw); nav('/help'); s.toast({ tone: 'success', title: 'Welcome to CueTick', detail: 'Start with the Canvas tour.' }); }}>Activate access</button>
    </AuthFrame>
  );
}
