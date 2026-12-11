import { useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { Globe, Send, Clock } from 'lucide-react';
import { Topbar } from '../shell/Topbar';
import { Toasts } from '../ui/Toasts';
import { Modal } from '../ui/Modal';
import { useApp } from '../store/app';
import { PasswordInput } from '../auth/PasswordInput';

const ZONES = [['Europe/Madrid', 'UTC+01:00'], ['Europe/London', 'UTC+00:00'], ['America/New_York', 'UTC−05:00'], ['America/Mexico_City', 'UTC−06:00'], ['Asia/Tokyo', 'UTC+09:00'], ['UTC', 'UTC+00:00']];

export default function Settings() {
  const { tab = 'time-zone' } = useParams();
  return (
    <>
      <Topbar crumb="Settings" sub={tab === 'telegram' ? 'Telegram' : 'Time Zone'} />
      <div className="content">
        <div className="subnav-page">
          <nav className="subnav">
            <div className="sec-title" style={{ margin: '0 10px 10px' }}>General</div>
            <NavLink to="/settings/time-zone" className={() => (tab === 'time-zone' ? 'active' : '')}><Globe size={16} strokeWidth={tab === 'time-zone' ? 1.5 : 1} />Time Zone</NavLink>
            <div className="sec-title" style={{ margin: '18px 10px 10px' }}>Channels</div>
            <NavLink to="/settings/telegram" className={() => (tab === 'telegram' ? 'active' : '')}><Send size={16} strokeWidth={tab === 'telegram' ? 1.5 : 1} />Telegram</NavLink>
          </nav>
          <div style={{ padding: '12px 0 80px' }}>{tab === 'telegram' ? <Telegram /> : <TimeZone />}</div>
        </div>
        <Toasts />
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
    <div style={{ maxWidth: 760 }}>
      <h2 className="page-h">Time Zone</h2>
      <p className="page-p">CueTick uses a single time zone. Calendar rules in the Canvas run at these local times, and the Dashboard dates the Balance Curve and the Realized PnL days with it.</p>
      <div className="card" style={{ padding: 20 }}>
        <div className="sec-title">Time zone</div>
        <select className="input" style={{ maxWidth: 420 }} value={s.settings.tz} onChange={(e) => setPending(e.target.value)}>
          {ZONES.map(([z, o]) => <option key={z} value={z}>({o}) {z}</option>)}
        </select>
        <div className="help row" style={{ marginTop: 8 }}><Clock size={13} strokeWidth={1} />Local time now: {new Date().toLocaleString('en-GB', { timeZone: s.settings.tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
        <div className="divider" />
        <div className="sec-title">Uses this time zone</div>
        <div className="row" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 6 }}><b style={{ width: 120, fontWeight: 500 }}>Calendars</b>{s.applied.automations.filter((a) => a.kind === 'calendar').length} calendars with {rules.length} rules run at these local times.</div>
        <div className="row" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '10px 14px', fontSize: 13 }}><b style={{ width: 120, fontWeight: 500 }}>Dashboard</b>Balance Curve dates, Realized PnL days and trade times.</div>
        <div className="divider" />
        <p className="help" style={{ margin: 0 }}>When you change the time zone, rules keep their local times in the new zone, and the Dashboard regroups past days by the new local dates. You review the affected rules before confirming.</p>
      </div>
      {pending && (
        <Modal onClose={() => setPending(null)} width={520}>
          <h3>Change to {pending}?</h3>
          <p className="sub">These rules keep their local times, so they will run at a different moment than today ({cur[1]} → {ZONES.find((z) => z[0] === pending)?.[1]}).</p>
          {rules.map(({ c, r }) => <div key={r.id} className="kv" style={{ borderBottom: '1px solid var(--line)' }}><span>{c.name} · {r.name}</span><span>{r.days.join(', ')} {r.start}{r.timing !== 'at' && ` to ${r.end}`}</span></div>)}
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
  const connect = async () => {
    setErr('');
    if (!/^\d+:[\w-]{10,}$/.test(token)) { setErr('This does not look like a bot token from @BotFather.'); return; }
    setBusy(true); await new Promise((r) => setTimeout(r, 1200)); setBusy(false);
    s.setSettings((x) => { x.telegram = { token, chatId: chat, connected: true }; });
    s.toast({ tone: 'success', title: 'Telegram connected', detail: 'CueTick sent «Pong» to the chat.' });
  };
  const items = [['Alerts', 'Account connection changes, signal results, bot activity and failures, calendar actions and Trade Station results. An order to several accounts arrives as one message with the result per account.'], ['Quick Zone', 'The Danger Zone actions: Accounts, Bots, Signals, Calendars and Trades. Trades shows the tickets to review before closing.'], ['Accounts', 'Accounts by group, Ungrouped included, with Refresh and connect or disconnect.'], ['Calendars', 'Turn calendars and rules on or off, and add, edit or delete rules.'], ['Ping', 'Replies Pong to check that CueTick answers in this chat.']];
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="row"><h2 className="page-h" style={{ margin: 0 }}>Telegram</h2><span className={`pill-tag ${tg.connected ? 'green' : ''}`}>{tg.connected ? 'Connected' : 'Not connected'}</span></div>
      <p className="page-p" style={{ marginTop: 10 }}>Get CueTick alerts in one Telegram chat and act from it with Quick Zone, Accounts, Calendars and Ping. Commands act on the applied configuration, even while a draft is open in Edition.</p>
      <div className="card" style={{ padding: 20 }}>
        <div className="sec-title">Chat</div>
        <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
          <div className="field" style={{ flex: 1 }}><label>Bot token</label><PasswordInput value={token} onChange={setToken} error={!!err} /><span className={err ? 'err' : 'help'}>{err || 'From @BotFather, after you create your bot.'}</span></div>
          <div className="field" style={{ flex: 1 }}><label>Bot chat ID</label><input className="input" value={chat} onChange={(e) => setChat(e.target.value)} disabled={tg.connected} /><span className="help">Your chat, group or supergroup. In groups, only the owner and admins can use the buttons.</span></div>
        </div>
        {tg.connected ? (
          <div className="row"><button className="btn" onClick={() => s.toast({ tone: 'success', title: 'Pong', detail: 'CueTick answered in the chat.' })}>Send Ping</button><button className="btn danger" onClick={() => { s.setSettings((x) => { x.telegram.connected = false; }); s.toast({ tone: 'info', title: 'Telegram disconnected', detail: 'Alerts and commands are paused. The configuration is kept.' }); }}>Disconnect</button></div>
        ) : <button className="btn dark" onClick={connect} disabled={busy || !token || !chat}>{busy ? 'Connecting…' : 'Connect'}</button>}
        <div className="divider" />
        <div className="sec-title">What you get in Telegram</div>
        {items.map(([t, d]) => <div key={t} className="row" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 6, alignItems: 'flex-start' }}><b style={{ width: 120, flex: 'none', fontWeight: 500 }}>{t}</b><span style={{ color: 'var(--text2)' }}>{d}</span></div>)}
      </div>
    </div>
  );
}
