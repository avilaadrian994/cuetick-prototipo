import { useEffect, useState } from 'react';
import { NavLink, useNavigate, useParams, useBlocker } from 'react-router-dom';
import { User, Lock, LogOut, Monitor, Smartphone, CircleCheck, RotateCcw } from 'lucide-react';
import { Topbar } from '../shell/Topbar';
import { Toasts } from '../ui/Toasts';
import { Modal } from '../ui/Modal';
import { useApp } from '../store/app';
import { PasswordInput, pwRules } from '../auth/PasswordInput';

export default function Profile() {
  const { tab = 'account' } = useParams();
  return (
    <>
      <Topbar crumb="Profile" sub={tab === 'security' ? 'Security' : 'Account'} />
      <div className="content">
        <div className="subnav-page">
          <nav className="subnav">
            <div className="sec-title" style={{ margin: '0 10px 10px' }}>Your account</div>
            <NavLink to="/profile/account" className={() => (tab === 'account' ? 'active' : '')}><User size={16} strokeWidth={tab === 'account' ? 1.5 : 1} />Account</NavLink>
            <NavLink to="/profile/security" className={() => (tab === 'security' ? 'active' : '')}><Lock size={16} strokeWidth={tab === 'security' ? 1.5 : 1} />Security</NavLink>
          </nav>
          <div style={{ padding: '12px 0 80px' }}>{tab === 'security' ? <Security /> : <Account />}</div>
        </div>
        <Toasts />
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
    <div style={{ maxWidth: 760 }}>
      <h2 className="page-h">Account</h2>
      <p className="page-p">Your name, photo and sign-in email. Your access to CueTick is granted by Alain.</p>
      <div className="card" style={{ padding: 20 }}>
        <div className="sec-title">Photo</div>
        <div className="row" style={{ gap: 14 }}><div className="avatar" style={{ width: 52, height: 52, background: '#E3F4F5', fontSize: 16 }}>{initials}</div><button className="btn" onClick={() => s.toast({ tone: 'info', title: 'Photo upload is not part of this prototype' })}>Upload photo</button><span className="help">PNG or JPG, up to 2 MB.</span></div>
        <div className="divider" />
        <div className="sec-title">Details</div>
        <div className="field" style={{ maxWidth: 420 }}><label>Full name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field" style={{ maxWidth: 420 }}><label>Sign-in email</label><input className="input" value={email} onChange={(e) => setEmail(e.target.value)} /><span className="help">Changing it asks for your password. We send a link to the new address to confirm it.</span></div>
        <div className="divider" />
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn" onClick={() => { s.signOut(); nav('/login'); }}><LogOut size={15} strokeWidth={1} />Sign out</button>
          {dirty && <div className="row"><button className="btn" onClick={() => { setName(s.auth.name); setEmail(s.auth.email); }}>Cancel</button><button className="btn dark" disabled={!name.trim() || !email.includes('@')} onClick={save}>Save changes</button></div>}
        </div>
      </div>
      <div className="card" style={{ padding: 20, marginTop: 16 }}>
        <div className="sec-title">Prototype</div>
        <p className="help" style={{ marginTop: 0 }}>Tools for testing: they are not part of the product.</p>
        <div className="row">
          <button className="btn" onClick={() => s.lock()}><Lock size={14} strokeWidth={1} />Lock session now</button>
          <button className="btn" onClick={() => { s.resetDemo(); s.toast({ tone: 'success', title: 'Demo data reset' }); }}><RotateCcw size={14} strokeWidth={1} />Reset demo data</button>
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
  const [err, setErr] = useState('');
  const [devices, setDevices] = useState([{ id: 1, i: Monitor, t: 'Chrome on macOS', d: 'Madrid · this device', now: true }, { id: 2, i: Smartphone, t: 'Safari on iPhone', d: 'Madrid · 2 hours ago', now: false }, { id: 3, i: Monitor, t: 'Edge on Windows', d: 'Valencia · 3 days ago', now: false }]);
  const rules = pwRules(pw, s.auth.email, s.auth.name);
  useEffect(() => setErr(''), [cur]);
  return (
    <div style={{ maxWidth: 760 }}>
      <h2 className="page-h">Security</h2>
      <p className="page-p">Your password and the devices signed in to CueTick.</p>
      <div className="card" style={{ padding: 20 }}>
        <div className="sec-title">Password</div>
        <div style={{ maxWidth: 420 }}>
          <div className="field"><label>Current password</label><PasswordInput value={cur} onChange={setCur} error={!!err} />{err && <span className="err">{err}</span>}</div>
          <div className="field"><label>New password</label><PasswordInput value={pw} onChange={setPw} />{pw && rules.map((r) => <div key={r.t} className={`rule${r.ok ? ' ok' : ''}`} style={{ display: 'flex', gap: 6, fontSize: 12, color: r.ok ? 'var(--green-d)' : 'var(--muted)' }}><CircleCheck size={13} strokeWidth={1.5} />{r.t}</div>)}</div>
          <div className="field"><label>Repeat new password</label><PasswordInput value={pw2} onChange={setPw2} error={!!pw2 && pw2 !== pw} /></div>
          <button className="btn dark" disabled={!cur || !rules.every((r) => r.ok) || pw !== pw2} onClick={() => { if (cur !== s.auth.password) { setErr('Wrong password.'); return; } s.setPassword(pw); setCur(''); setPw(''); setPw2(''); s.toast({ tone: 'success', title: 'Password changed', detail: 'Other devices were signed out.' }); setDevices((d) => d.filter((x) => x.now)); }}>Change password</button>
        </div>
        <div className="divider" />
        <div className="sec-title">Signed-in devices</div>
        {devices.map((d) => (
          <div key={d.id} className="row" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '10px 14px', marginBottom: 6 }}>
            <d.i size={18} strokeWidth={1} /><div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 500 }}>{d.t}</div><div className="help">{d.d}</div></div>
            {d.now ? <span className="pill-tag green">This device</span> : <button className="btn sm" onClick={() => setDevices(devices.filter((x) => x.id !== d.id))}>Sign out</button>}
          </div>
        ))}
        {devices.length > 1 && <button className="btn danger sm" style={{ marginTop: 6 }} onClick={() => setDevices(devices.filter((x) => x.now))}>Sign out all other devices</button>}
      </div>
    </div>
  );
}
