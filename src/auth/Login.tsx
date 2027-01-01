import { useEffect, useState } from 'react';
import { Plexus } from './Plexus';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CircleCheck, CircleAlert, Clock, Mail } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { useApp } from '../store/app';
import { PasswordInput, pwRules } from './PasswordInput';
import './auth.css';
import { Dash } from '../ui/Dash';

export function AuthFrame({ children, note }: { children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="auth">
      <Plexus />
      <Logo size={30} />
      <div className="acard">{children}</div>
      <div className="foot">Cuetick · Access by invitation</div>
      {note && <div className="proto-note"><Dash />{note}</div>}
    </div>
  );
}

const ProtoNote = () => (
  <>
    <b>Prototype.</b> Password: <code>cuetick2026</code> (or the one you set). Five wrong tries lock sign-in for 5 minutes.
    Also try <Link to="/invite">the invitation</Link> and <Link to="/invite?expired=1">an expired one</Link>.
  </>
);

export function Login() {
  const s = useApp();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [email, setEmail] = useState(s.auth.email);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [now, setNow] = useState(Date.now());
  const locked = s.auth.lockUntil > now;
  useEffect(() => { if (!locked) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [locked]);
  if (s.auth.status !== 'out') { setTimeout(() => nav(loc.state?.from ?? '/canvas', { replace: true })); }
  const left = Math.max(0, Math.ceil((s.auth.lockUntil - now) / 1000));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) { setErr('Enter the email your invitation was sent to.'); return; }
    const r = s.signIn(email, pw);
    if (r === 'ok') nav(loc.state?.from ?? '/canvas', { replace: true });
    else if (r === 'bad') { setErr(`The email or password is not right. ${5 - useApp.getState().auth.failed} tries left before a 5 minute pause.`); setPw(''); }
    else { setErr(''); setNow(Date.now()); }
  };
  return (
    <AuthFrame note={<ProtoNote />}>
      <h1>Sign in to Cuetick</h1>
      {locked ? (
        <>
          <div className="alert" style={{ margin: '16px 0', background: 'var(--amber-bg)' }}><Clock size={16} color="var(--amber)" style={{ marginTop: 2 }} /><div><div className="t">Too many tries</div><div className="help" style={{ color: 'var(--text2)' }}>For your accounts' safety, sign-in is paused. Try again in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} or reset your password.</div></div></div>
          <button className="btn dark block" disabled>Sign in</button>
          <p style={{ textAlign: 'center', fontSize: 12.5, marginTop: 14 }}><Link to="/forgot" className="lnk">Reset password</Link></p>
          <p style={{ textAlign: 'center' }}><button className="lnk" style={{ fontSize: 11.5, color: 'var(--muted)' }} onClick={() => useApp.setState((st) => ({ auth: { ...st.auth, lockUntil: 0, failed: 0 } }))}>Prototype: skip the wait</button></p>
        </>
      ) : (
        <form onSubmit={submit} style={{ marginTop: 18 }}>
          {err && <div className="alert" style={{ background: 'var(--red-bg)', margin: '0 0 16px' }}><CircleAlert size={16} color="var(--red)" style={{ marginTop: 2 }} /><div className="t" style={{ fontSize: 12.5, fontWeight: 400 }}>{err}</div></div>}
          <div className="field"><label>Email</label><input className={`input${err ? ' error' : ''}`} value={email} onChange={(e) => setEmail(e.target.value)} type="email" /></div>
          <div className="field">
            <div className="row" style={{ justifyContent: 'space-between' }}><label>Password</label><Link to="/forgot" className="lnk">Forgot password?</Link></div>
            <PasswordInput value={pw} onChange={setPw} error={!!err} autoFocus />
          </div>
          <button className="btn dark block" style={{ marginTop: 6 }} disabled={!pw}>Sign in</button>
          <p style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--text2)', margin: '16px 0 0' }}>No access yet? <a className="lnk" href="mailto:alain@example.com">Ask Alain for an invitation</a></p>
        </form>
      )}
    </AuthFrame>
  );
}

export function Forgot() {
  const s = useApp();
  const nav = useNavigate();
  const [email, setEmail] = useState(s.auth.email);
  return (
    <AuthFrame>
      <h1>Reset your password</h1>
      <p className="desc">We send a link to your email. It works once and expires in 30 minutes.</p>
      <form onSubmit={(e) => { e.preventDefault(); nav('/check-email', { state: { email } }); }}>
        <div className="field"><label>Email</label><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></div>
        <button className="btn dark block" disabled={!email.includes('@')}>Send reset link</button>
      </form>
      <p style={{ textAlign: 'center', marginTop: 16 }}><Link to="/login" className="lnk">Back to sign in</Link></p>
    </AuthFrame>
  );
}

export function CheckEmail() {
  const loc = useLocation() as { state?: { email?: string } };
  const [sent, setSent] = useState(false);
  return (
    <AuthFrame note={<><b>Prototype.</b> There is no real email. Use the button below to open the link you would receive.</>}>
      <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--soft2)', display: 'grid', placeItems: 'center', marginBottom: 14 }}><Mail size={20} strokeWidth={1} /></div>
      <h1>Check your email</h1>
      <p className="desc">If {loc.state?.email ?? 'that address'} has access, a reset link is on its way. Look in spam if it does not arrive in a few minutes.</p>
      <Link to="/reset" className="btn dark block" style={{ textDecoration: 'none' }}>Open the link from the email</Link>
      <p style={{ textAlign: 'center', marginTop: 16, fontSize: 12.5, color: 'var(--text2)' }}>
        {sent ? 'Sent again.' : <>Nothing yet? <button className="lnk" onClick={() => setSent(true)}>Send again</button></>}
      </p>
    </AuthFrame>
  );
}

export function ResetPassword() {
  const s = useApp();
  const nav = useNavigate();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const rules = pwRules(pw, s.auth.email, s.auth.name);
  const ok = rules.every((r) => r.ok) && pw === pw2;
  return (
    <AuthFrame>
      <h1>Choose a new password</h1>
      <p className="desc">For {s.auth.email}. Other devices are signed out.</p>
      <div className="field"><label>New password</label><PasswordInput value={pw} onChange={setPw} autoFocus />
        <div>{rules.map((r) => <div key={r.t} className={`rule${r.ok ? ' ok' : ''}`}><CircleCheck size={13} strokeWidth={1.5} />{r.t}</div>)}</div>
      </div>
      <div className="field"><label>Repeat password</label><PasswordInput value={pw2} onChange={setPw2} error={!!pw2 && pw2 !== pw} />{pw2 && pw2 !== pw && <span className="err">Passwords do not match.</span>}</div>
      <button className="btn dark block" disabled={!ok} onClick={() => { s.setPassword(pw); s.signIn(s.auth.email, pw); s.toast({ tone: 'success', title: 'Password changed', detail: 'You are signed in.' }); nav('/canvas'); }}>Save and sign in</button>
    </AuthFrame>
  );
}
