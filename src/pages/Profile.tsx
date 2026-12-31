import { useEffect, useState } from 'react';
import { NavLink, useNavigate, useParams, useBlocker } from 'react-router-dom';
import { User, Lock, LogOut } from 'lucide-react';
import { Tip } from '../ui/Tip';
import { Topbar } from '../shell/Topbar';
import { PageToasts } from '../ui/Toasts';
import { Modal } from '../ui/Modal';
import { useApp } from '../store/app';
import { PasswordInput, pwRules } from '../auth/PasswordInput';

export default function Profile() {
  const { tab = 'information' } = useParams();
  const sec = tab === 'security' ? 'security' : 'information';
  return (
    <>
      <Topbar crumb="Profile" sub={sec === 'security' ? 'Security' : 'Information'} />
      <div className="content">
        <PageToasts />
        <div className="subnav-page">
          <nav className="subnav">
            <NavLink to="/profile/information" className={() => (sec === 'information' ? 'active' : '')}><User size={16} strokeWidth={sec === 'information' ? 1.5 : 1} />Information</NavLink>
            <NavLink to="/profile/security" className={() => (sec === 'security' ? 'active' : '')}><Lock size={16} strokeWidth={sec === 'security' ? 1.5 : 1} />Security</NavLink>
          </nav>
          <div style={{ padding: '12px 0 80px' }}>{sec === 'security' ? <Security /> : <Account />}</div>
        </div>
      </div>
    </>
  );
}

function Account() {
  const s = useApp();
  const nav = useNavigate();
  const [name, setName] = useState(s.auth.name);
  const [email, setEmail] = useState(s.auth.email);
  const [confirm, setConfirm] = useState(false);
  const [pw, setPw] = useState(''); const [pwErr, setPwErr] = useState(false);
  const dirty = name !== s.auth.name || email !== s.auth.email;
  const blocker = useBlocker(dirty);
  const initials = name.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase();
  const save = () => {
    if (email !== s.auth.email) { setConfirm(true); return; }
    s.setProfile(name, email); s.toast({ tone: 'success', title: 'Profile saved' });
  };
  return (
    <div>
      <div className="sheet">
        <div className="row" style={{ gap: 14, marginBottom: 18 }}><div className="avatar" style={{ width: 52, height: 52, background: 'var(--c-e3f4f5)', fontSize: 16 }}>{initials}</div><button className="btn" onClick={() => s.toast({ tone: 'info', title: 'Photo upload is not part of this prototype' })}>Upload photo</button><Tip align="right">PNG or JPG, up to 2 MB. Square photos look best.</Tip></div>
        <div className="field"><label>Full name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label>Email</label><input className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 20 }}>
          <button className="btn" onClick={() => { s.signOut(); nav('/login'); }}><LogOut size={15} strokeWidth={1} />Sign out</button>
          {dirty && <div className="row"><button className="btn" onClick={() => { setName(s.auth.name); setEmail(s.auth.email); }}>Cancel</button><button className="btn dark" disabled={!name.trim() || !email.includes('@')} onClick={save}>Save changes</button></div>}
        </div>
      </div>
      {confirm && (
        <Modal onClose={() => setConfirm(false)}>
          <h3>Confirm with your password</h3>
          <p className="sub">We send a confirmation link to {email}. You keep signing in with {s.auth.email} until you open it.</p>
          <div className="field"><label>Password</label><PasswordInput value={pw} onChange={(v) => { setPw(v); setPwErr(false); }} error={pwErr} autoFocus />{pwErr && <span className="err">Wrong password.</span>}</div>
          <div className="actions"><button className="btn" onClick={() => setConfirm(false)}>Cancel</button><button className="btn dark" disabled={!pw} onClick={() => { if (pw !== s.auth.password) { setPwErr(true); return; } s.setProfile(name, email); setConfirm(false); s.toast({ tone: 'success', title: 'Check your new email', detail: `Open the link sent to ${email}.` }); }}>Confirm</button></div>
        </Modal>
      )}
      {blocker.state === 'blocked' && (
        <Modal onClose={() => blocker.reset?.()}>
          <h3>Leave without saving?</h3>
          <p className="sub">Your changes to the profile will be lost.</p>
          <div className="actions"><button className="btn" onClick={() => blocker.reset?.()}>Keep editing</button><button className="btn solid-red" onClick={() => blocker.proceed?.()}>Leave</button></div>
        </Modal>
      )}
    </div>
  );
}

function Security() {
  const s = useApp();
  const [cur, setCur] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(''); const [pwErr, setPwErr] = useState(false);
  const rules = pwRules(pw, s.auth.email, s.auth.name);
  useEffect(() => setErr(''), [cur]);
  return (
    <div className="sheet">
      <div className="field"><label>Current password</label><PasswordInput value={cur} onChange={setCur} error={!!err} />{err && <span className="err">{err}</span>}</div>
      <div className="field"><label className="lbl-row">New password<Tip>At least 12 characters, with letters and numbers. It can't contain your email or your name.</Tip></label><PasswordInput value={pw} onChange={(v) => { setPw(v); setPwErr(false); }} error={pwErr} />{pwErr && <span className="err">Use at least 12 characters, with letters and numbers, and not your email or name.</span>}</div>
      <div className="field"><label>Repeat new password</label><PasswordInput value={pw2} onChange={setPw2} error={!!pw2 && pw2 !== pw} /></div>
      <button className="btn dark" style={{ marginTop: 6 }} disabled={!cur || !pw || pw !== pw2} onClick={() => { if (!rules.every((r) => r.ok)) { setPwErr(true); return; } if (cur !== s.auth.password) { setErr('Wrong password.'); return; } s.setPassword(pw); setCur(''); setPw(''); setPw2(''); s.toast({ tone: 'success', title: 'Password changed', detail: 'Use it the next time you sign in.' }); }}>Change password</button>
    </div>
  );
}
