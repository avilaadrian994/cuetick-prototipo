import { schedule } from '../store/rules';
import { useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { Globe, Send, SunMoon, Sun, Moon, Monitor } from 'lucide-react';
import { Tip } from '../ui/Tip';
import { Topbar } from '../shell/Topbar';
import { PageToasts } from '../ui/Toasts';
import { Modal } from '../ui/Modal';
import { useApp } from '../store/app';
import { PasswordInput } from '../auth/PasswordInput';

const ZONES = [['Europe/Madrid', 'UTC+01:00'], ['Europe/London', 'UTC+00:00'], ['America/New_York', 'UTC−05:00'], ['America/Mexico_City', 'UTC−06:00'], ['Asia/Tokyo', 'UTC+09:00'], ['UTC', 'UTC+00:00']];

export default function Settings() {
  const { tab = 'time-zone' } = useParams();
  return (
    <>
      <Topbar crumb="Settings" sub={tab === 'telegram' ? 'Telegram' : tab === 'appearance' ? 'Appearance' : 'Time Zone'} />
      <div className="content">
        <PageToasts />
        <div className="subnav-page">
          <nav className="subnav">
            <div className="sec-title" style={{ margin: '0 10px 10px' }}>General</div>
            <NavLink to="/settings/time-zone" className={() => (tab === 'time-zone' ? 'active' : '')}><Globe size={16} strokeWidth={tab === 'time-zone' ? 1.5 : 1} />Time Zone</NavLink>
            <NavLink to="/settings/appearance" className={() => (tab === 'appearance' ? 'active' : '')}><SunMoon size={16} strokeWidth={tab === 'appearance' ? 1.5 : 1} />Appearance</NavLink>
            <div className="sec-title" style={{ margin: '18px 10px 10px' }}>Channels</div>
            <NavLink to="/settings/telegram" className={() => (tab === 'telegram' ? 'active' : '')}><Send size={16} strokeWidth={tab === 'telegram' ? 1.5 : 1} />Telegram</NavLink>
          </nav>
          <div style={{ padding: '12px 0 80px' }}>{tab === 'telegram' ? <Telegram /> : tab === 'appearance' ? <Appearance /> : <TimeZone />}</div>
        </div>
      </div>
    </>
  );
}

function TimeZone() {
  const s = useApp();
  const [pending, setPending] = useState<string | null>(null);
  const cur = ZONES.find((z) => z[0] === s.settings.tz) ?? ZONES[0];
  const rules = s.applied.automations.filter((a) => a.kind === 'calendar').flatMap((c) => (c.rules ?? []).map((r) => ({ c, r })));
  return (
    <div className="sheet">
      <div className="field">
        <label className="lbl-row">Time zone<Tip>Cuetick uses one time zone. Calendar rules run at these local times, and the Dashboard dates its days and trades with it.</Tip></label>
        <select className="input" value={s.settings.tz} onChange={(e) => setPending(e.target.value)}>
          {ZONES.map(([z, o]) => <option key={z} value={z}>({o}) {z}</option>)}
        </select>
      </div>
      {pending && (
        <Modal onClose={() => setPending(null)} width={520}>
          <h3>Change to {pending}?</h3>
          <p className="sub">Calendar rules keep their local times, so they will run at a different moment than today ({cur[1]} to {ZONES.find((z) => z[0] === pending)?.[1]}). The Dashboard regroups past days by the new local dates.</p>
          {rules.length ? <div className="sec-title" style={{ marginTop: 4 }}>Affected rules</div> : <p className="help">No calendar rules are affected.</p>}
          {rules.map(({ c, r }) => <div key={r.id} className="kv" style={{ borderBottom: '1px solid var(--line)' }}><span>{c.name} · {r.name}</span><span>{schedule(r).join(' ')}</span></div>)}
          <div className="actions"><button className="btn" onClick={() => setPending(null)}>Cancel</button><button className="btn dark" onClick={() => { s.setSettings((x) => { x.tz = pending; }); s.toast({ tone: 'success', title: 'Time zone changed', detail: `${pending}. Calendars and Dashboard now use it.` }); setPending(null); }}>Change time zone</button></div>
        </Modal>
      )}
    </div>
  );
}

function Telegram() {
  const s = useApp();
  const tg = s.settings.telegram;
  const [token, setToken] = useState(tg.token || '7482113901:AAH-prototype-token-4mQx');
  const [chat, setChat] = useState(tg.chatId || '-1002345678901');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [mask, setMask] = useState(0); // bump to hide both values again
  const connect = async () => {
    setErr('');
    if (!/^\d+:[\w-]{10,}$/.test(token)) { setErr('This does not look like a bot token from @BotFather.'); return; }
    setBusy(true); await new Promise((r) => setTimeout(r, 1200)); setBusy(false);
    s.setSettings((x) => { x.telegram = { token, chatId: chat, connected: true }; });
    setMask((m) => m + 1);
    s.toast({ tone: 'success', title: 'Telegram connected', detail: 'Send /ping in the chat to check it.' });
  };
  const disconnect = () => { s.setSettings((x) => { x.telegram.connected = false; }); setMask((m) => m + 1); s.toast({ tone: 'info', title: 'Telegram disconnected', detail: 'Alerts and commands are paused. The configuration is kept.' }); };
  return (
    <div className="sheet">
      <div className="field"><label className="lbl-row">Bot token<Tip>Create a bot with @BotFather in Telegram and paste the token it gives you.</Tip></label><PasswordInput key={`t${mask}`} value={token} onChange={setToken} error={!!err} disabled={tg.connected} />{err && <span className="err">{err}</span>}</div>
      <div className="field"><label className="lbl-row">Bot chat ID<Tip>Your chat, group or supergroup. In groups, only the owner and admins can use the buttons.</Tip></label><PasswordInput key={`c${mask}`} value={chat} onChange={setChat} disabled={tg.connected} /></div>
      <div style={{ marginTop: 20 }}>
        {tg.connected ? <button className="btn danger" onClick={disconnect}>Disconnect</button>
          : <button className="btn dark" onClick={connect} disabled={busy || !token || !chat}>{busy ? 'Connecting…' : 'Connect'}</button>}
      </div>
    </div>
  );
}

function Appearance() {
  const s = useApp();
  const cur = s.settings.theme ?? 'light';
  const opts = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'System', Monitor]] as const;
  return (
    <div className="sheet">
      <div className="appearance">
        {opts.map(([k, label, I]) => (
          <button key={k} className={`ap-card${cur === k ? ' on' : ''}`} aria-pressed={cur === k} onClick={() => s.setSettings((x) => { x.theme = k; })}>
            <span className={`ap-prev ap-${k}`}><span /><span /><span /></span>
            <span className="row" style={{ gap: 8, fontSize: 13.5, fontWeight: 500 }}><I size={16} strokeWidth={cur === k ? 1.5 : 1} />{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
