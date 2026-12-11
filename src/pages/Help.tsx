import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Compass, Wallet, Bot, CalendarDays, ChartLine, Send, ChevronDown, ChevronRight, CircleCheck, Circle, Play, MessageCircle, X } from 'lucide-react';
import { Topbar } from '../shell/Topbar';
import { Toasts } from '../ui/Toasts';
import { Modal } from '../ui/Modal';
import { useApp } from '../store/app';

const topics = [
  { i: Compass, t: 'Getting started', n: 6 }, { i: Wallet, t: 'Accounts and groups', n: 9 }, { i: Bot, t: 'Bots and signals', n: 11 },
  { i: CalendarDays, t: 'Calendars', n: 8 }, { i: ChartLine, t: 'Dashboard', n: 5 }, { i: Send, t: 'Telegram and Danger Zone', n: 7 },
];
const faq = [
  ['What is the difference between Edition and Action?', 'Edition is where you change the Canvas: changes stay as a draft until you press Apply. Action shows what is applied and lets you operate: send orders, connect accounts, start bots.'],
  ["Why can't I link a bot to this group?", 'A bot works on one platform, the one its package declares. Groups are homogeneous, so a bot for MT5 can only reach MT5 groups and accounts. A source can link a group header or some of its accounts, never both.'],
  ['What does Flatten do in a calendar rule?', 'It cancels pending orders and closes positions within its scope, including manual ones and those of other automations. Combine it with Block to keep the block after closing.'],
  ['Which time zone do calendars use?', 'The single zone in Settings → Time Zone. The Dashboard uses it too.'],
  ['How do I stop everything at once?', 'Open the red Danger Zone button at the bottom right: Disconnect all, Stop all, Disable all, and Close all with a double confirmation.'],
];
const guides = ['Link a bot to a group', 'Move an account to another group', 'Apply or discard changes', 'Add a rule to a calendar', 'Send an order from a Trade Station', 'Read the Realized PnL calendar', 'Connect Telegram', 'Install a new bot version'];
const tour = [
  ['Palette', 'Hover the rail on the left to add groups, accounts, bots, signals, calendars and trade stations.'],
  ['Canvas', 'Automations sit on the left, groups and accounts on the right. Drag nodes to arrange them.'],
  ['Links', 'In Edition, drag from the dot on the right of an automation and drop it on a group header or an account.'],
  ['Right panel', 'Select anything to see and edit it. With nothing selected you get the Overview.'],
  ['Apply', 'Changes stay in the draft. The pill at the top right lists them; Apply makes them live, Discard drops them.'],
];

export default function Help() {
  const s = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(0);
  const [write, setWrite] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const results = q ? [...guides.filter((g) => g.toLowerCase().includes(q.toLowerCase())).map((g) => ({ t: g, k: 'Guide' })), ...faq.filter(([a, b]) => (a + b).toLowerCase().includes(q.toLowerCase())).map(([a]) => ({ t: a, k: 'Question' }))] : [];
  const setup = [['tour', 'Take the Canvas tour'], ['account', 'Add your first MT5 account'], ['group', 'Create a group'], ['link', 'Link a bot, signal or calendar']];
  const done = setup.filter(([k]) => s.setupDone.includes(k)).length;
  return (
    <>
      <Topbar crumb="Help" />
      <div className="content">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 760px) 360px', gap: 24, padding: '36px 32px 80px', justifyContent: 'center' }}>
          <div>
            <h1 style={{ fontSize: 28, margin: '0 0 18px', fontWeight: 700 }}>How can we help?</h1>
            <div className="row card" style={{ padding: '0 14px', boxShadow: 'none' }}><Search size={17} strokeWidth={1} /><input className="input" style={{ border: 0, boxShadow: 'none', height: 46 }} placeholder="Search guides and questions" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button className="icon-btn" onClick={() => setQ('')}><X size={15} /></button>}</div>
            {q ? (
              <div style={{ marginTop: 22 }}>
                <div className="sec-title">{results.length} results for «{q}»</div>
                {results.map((r) => <div key={r.t} className="card row" style={{ padding: '14px 16px', marginBottom: 8, justifyContent: 'space-between', boxShadow: 'none' }}><span style={{ fontSize: 14, fontWeight: 500 }}>{r.t}</span><span className="help">{r.k}</span></div>)}
                {!results.length && <div className="card" style={{ padding: 24, textAlign: 'center' }}><div style={{ fontWeight: 500 }}>No results</div><p className="help">Try other words, or write to Alain. CueTick attaches a diagnostic.</p><button className="btn dark" onClick={() => setWrite(true)}><MessageCircle size={15} strokeWidth={1} />Write to Alain</button></div>}
              </div>
            ) : (
              <>
                <div className="sec-title" style={{ marginTop: 26 }}>Topics</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                  {topics.map(({ i: I, t, n }) => (
                    <button key={t} className="card" style={{ padding: 18, textAlign: 'left', cursor: 'pointer' }} onClick={() => setQ(t.split(' ')[0])}>
                      <span style={{ width: 34, height: 34, borderRadius: 8, background: '#DDFBFD', display: 'grid', placeItems: 'center', marginBottom: 14 }}><I size={17} strokeWidth={1} /></span>
                      <div style={{ fontWeight: 500, fontSize: 14 }}>{t}</div><div className="help" style={{ marginTop: 4 }}>{n} guides</div>
                    </button>
                  ))}
                </div>
                <div className="sec-title" style={{ marginTop: 26 }}>Common questions</div>
                <div className="card" style={{ padding: '4px 18px' }}>
                  {faq.map(([qq, a], i) => (
                    <div key={qq} style={{ borderTop: i ? '1px solid var(--line)' : 0 }}>
                      <button className="row" style={{ width: '100%', border: 0, background: 'none', padding: '14px 0', justifyContent: 'space-between', fontSize: 14, fontWeight: 500, textAlign: 'left' }} onClick={() => setOpen(open === i ? -1 : i)}>{qq}{open === i ? <ChevronDown size={16} strokeWidth={1} /> : <ChevronRight size={16} strokeWidth={1} />}</button>
                      {open === i && <p style={{ margin: '-4px 0 14px', fontSize: 13.5, color: 'var(--text2)', lineHeight: 1.55 }}>{a}</p>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          <div style={{ display: 'grid', gap: 14, alignContent: 'start', marginTop: 74 }}>
            <div className="card" style={{ padding: 18 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><b style={{ fontSize: 15 }}>Get set up</b><span className="help">{done} of {setup.length}</span></div>
              <div style={{ height: 4, borderRadius: 4, background: 'var(--soft2)', margin: '12px 0' }}><div style={{ height: 4, borderRadius: 4, background: 'var(--text)', width: `${(done / setup.length) * 100}%` }} /></div>
              {setup.map(([k, t]) => { const ok = s.setupDone.includes(k); return (
                <button key={k} className="row" style={{ border: 0, background: 'none', padding: '6px 0', fontSize: 13, width: '100%', color: ok ? 'var(--text2)' : 'var(--text)' }} onClick={() => { if (k === 'tour') setTourStep(0); else { s.completeSetup(k); nav('/canvas'); } }}>
                  {ok ? <CircleCheck size={16} color="var(--green)" strokeWidth={1.5} /> : <Circle size={16} strokeWidth={1} />}{t}
                </button>); })}
            </div>
            <div className="card" style={{ padding: 18 }}>
              <b style={{ fontSize: 15 }}>Canvas tour</b>
              <p className="help" style={{ color: 'var(--text2)' }}>Five steps: palette, canvas, links, right panel and overview. About 2 minutes.</p>
              <button className="btn" onClick={() => setTourStep(0)}><Play size={14} strokeWidth={1} />Start tour</button>
            </div>
            <div className="card" style={{ padding: 18 }}>
              <b style={{ fontSize: 15 }}>Still stuck?</b>
              <p className="help" style={{ color: 'var(--text2)' }}>Write to Alain. CueTick attaches a diagnostic so you don't have to explain your setup.</p>
              <button className="btn dark" onClick={() => setWrite(true)}><MessageCircle size={15} strokeWidth={1} />Write to Alain</button>
            </div>
          </div>
        </div>
        <Toasts />
      </div>
      {write && (
        <Modal onClose={() => setWrite(false)} width={520}>
          <h3>Write to Alain</h3>
          <p className="sub">He answers by email to {s.auth.email}.</p>
          <div className="field"><label>Message</label><textarea className="input" style={{ height: 120, padding: 12, resize: 'vertical' }} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="What were you trying to do?" autoFocus /></div>
          <div style={{ background: 'var(--soft2)', borderRadius: 8, padding: 12, fontSize: 12.5, color: 'var(--text2)' }}>
            <b style={{ color: 'var(--text)', fontWeight: 500 }}>Diagnostic attached</b>
            <div>{s.applied.accounts.length} accounts · {s.applied.groups.length} groups · {s.applied.automations.length} automations · Time zone {s.settings.tz} · Version 2.0.0-proto</div>
            <div>No passwords, tokens or balances are included.</div>
          </div>
          <div className="actions"><button className="btn" onClick={() => setWrite(false)}>Cancel</button><button className="btn dark" disabled={!msg.trim()} onClick={() => { setWrite(false); setMsg(''); s.toast({ tone: 'success', title: 'Message sent to Alain', detail: 'With the diagnostic attached.' }); }}>Send</button></div>
        </Modal>
      )}
      {tourStep !== null && (
        <Modal onClose={() => setTourStep(null)} width={440}>
          <div className="help">Step {tourStep + 1} of {tour.length}</div>
          <h3 style={{ marginTop: 6 }}>{tour[tourStep][0]}</h3>
          <p className="sub">{tour[tourStep][1]}</p>
          <div className="row" style={{ gap: 4 }}>{tour.map((_, i) => <span key={i} style={{ flex: 1, height: 3, borderRadius: 3, background: i <= tourStep ? 'var(--text)' : 'var(--line)' }} />)}</div>
          <div className="actions">
            {tourStep > 0 && <button className="btn" onClick={() => setTourStep(tourStep - 1)}>Back</button>}
            {tourStep < tour.length - 1 ? <button className="btn dark" onClick={() => setTourStep(tourStep + 1)}>Next</button>
              : <button className="btn dark" onClick={() => { setTourStep(null); s.completeSetup('tour'); nav('/canvas'); }}>Open the Canvas</button>}
          </div>
        </Modal>
      )}
    </>
  );
}
