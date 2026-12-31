import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Compass, Wallet, Bot, CalendarDays, ChartLine, Send, ChevronDown, ChevronRight, ChevronLeft, Play, X, Lightbulb, Bug, Paperclip, Info } from 'lucide-react';
import { Topbar } from '../shell/Topbar';
import { PageToasts } from '../ui/Toasts';
import { Modal } from '../ui/Modal';
import { useApp } from '../store/app';
import { useTour } from '../shell/Tour';

type Topic = { i: typeof Compass; t: string; guides: string[] };
const topics: Topic[] = [
  { i: Compass, t: 'Getting started', guides: ['Sign in for the first time', 'Find your way around Cuetick', 'Edition and Action', 'Apply or discard changes'] },
  { i: Wallet, t: 'Accounts and groups', guides: ['Add an account', 'Create a group of accounts', 'Move an account to another group', 'Reconnect an account', 'Match symbols between brokers'] },
  { i: Bot, t: 'Bots and signals', guides: ['Link a bot to a group', 'Start and stop a bot', 'Link a signal to an account', 'Install a new bot version'] },
  { i: CalendarDays, t: 'Calendars', guides: ['Add a rule to a calendar', 'Block new orders for a while', 'Flatten before the weekend'] },
  { i: ChartLine, t: 'Dashboard', guides: ['Read the Realized PnL calendar', 'Filter the Trades table', 'Understand Win Rate and Profit Factor'] },
  { i: Send, t: 'Telegram and Danger Zone', guides: ['Connect Telegram', 'Use Quick Zone in Telegram', 'Stop everything with the Danger Zone'] },
];
const faq = [
  ['What is the difference between Edition and Action?', 'Edition is where you change the Canvas: changes stay as a draft until you press Apply. Action shows what is applied and lets you operate: send orders, connect accounts and start bots right away. In Edition, connecting or starting something also waits for Apply.'],
  ["Why can't I link a bot to this group?", 'A bot works on one platform, the one its package declares. Groups are homogeneous, so a bot for MT5 can only reach MT5 groups and accounts. A source can link a group header or some of its accounts, never both.'],
  ['What does Flatten do in a calendar rule?', 'It cancels pending orders and closes positions within its scope, including manual ones and those of other automations. Combine it with Block to keep the block after closing.'],
  ['Which time zone do calendars use?', 'The single zone in Settings, Time Zone. The Dashboard uses it too.'],
  ['How much does each account trade from a Trade Station?', 'It depends on the volume mode, which you set in Edition on the label of each link. Mirror sends the same volume, Multiplier multiplies it, and Proportional adjusts it to the balance or equity of each account. In Action, New order shows the final volume for every account before you send it.'],
  ['How do I stop everything at once?', 'Open the red Danger Zone button at the bottom right: Stop all bots, Disable all signals or calendars, Disconnect all accounts and Close all trades. Each one asks you to confirm, and Close all trades also asks you to type CLOSE ALL.'],
];
const allGuides = topics.flatMap((t) => t.guides.map((g) => ({ g, topic: t.t })));

type View = { kind: 'home' } | { kind: 'topic'; topic: string } | { kind: 'guide'; guide: string; topic: string };
type Channel = 'suggest' | 'problem';

export default function Help() {
  const s = useApp();
  const nav = useNavigate();
  const startTour = useTour((x) => x.start);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(0);
  const [view, setView] = useState<View>({ kind: 'home' });
  const [channel, setChannel] = useState<Channel | null>(null);
  const [msg, setMsg] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  const results = q ? [...allGuides.filter(({ g }) => g.toLowerCase().includes(q.toLowerCase())).map(({ g, topic }) => ({ t: g, k: 'Guide', topic })), ...faq.filter(([a, b]) => (a + b).toLowerCase().includes(q.toLowerCase())).map(([a]) => ({ t: a, k: 'Question', topic: '' }))] : [];
  const openGuide = (guide: string, topic: string) => { setQ(''); setView({ kind: 'guide', guide, topic }); };
  const ch = channel === 'suggest'
    ? { title: 'Suggest something', ph: 'What would make Cuetick better for you?', done: 'Thanks for the suggestion' }
    : { title: 'Report a problem', ph: 'What happened, and what were you trying to do?', done: 'Problem reported' };
  const closeForm = () => { setChannel(null); setMsg(''); setFiles([]); };

  return (
    <>
      <Topbar crumb="Help" />
      <div className="content">
        <PageToasts />
        <div className="help-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 760px) 360px', gap: 16, padding: '36px 32px 80px', justifyContent: 'center' }}>
          <div>
            {view.kind === 'guide' ? <Guide v={view} back={(t) => setView(t ? { kind: 'topic', topic: t } : { kind: 'home' })} /> : (
              <>
                <h1 style={{ fontSize: 28, lineHeight: '34px', margin: '0 0 18px', fontWeight: 700 }}>How can we help?</h1>
                <div className="row card" style={{ padding: '0 14px', boxShadow: 'none' }}><Search size={17} strokeWidth={1} /><input className="input" style={{ border: 0, boxShadow: 'none', height: 46 }} placeholder="Search guides and questions" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button className="icon-btn" onClick={() => setQ('')}><X size={15} /></button>}</div>
                {q ? (
                  <div style={{ marginTop: 22 }}>
                    <div className="sec-title">{results.length} results for «{q}»</div>
                    {results.map((r) => <button key={r.t} className="card row" style={{ padding: '14px 16px', marginBottom: 8, justifyContent: 'space-between', boxShadow: 'none', width: '100%', cursor: 'pointer' }} onClick={() => { if (r.topic) return openGuide(r.t, r.topic); setQ(''); setView({ kind: 'home' }); setOpen(faq.findIndex(([a]) => a === r.t)); }}><span style={{ fontSize: 14, fontWeight: 500 }}>{r.t}</span><span className="help">{r.k}</span></button>)}
                    {!results.length && <div className="card" style={{ padding: 24, textAlign: 'center' }}><div style={{ fontWeight: 500 }}>No results</div><p className="help">Try other words, or tell us what you were looking for.</p><button className="btn dark" onClick={() => setChannel('problem')}><Bug size={15} strokeWidth={1} />Report a problem</button></div>}
                  </div>
                ) : view.kind === 'topic' ? (
                  <div style={{ marginTop: 26 }}>
                    <button className="lnk-btn row" style={{ gap: 6, color: 'var(--cyan-d)', fontSize: 13, marginBottom: 14 }} onClick={() => setView({ kind: 'home' })}><ChevronLeft size={14} />All topics</button>
                    <div className="sec-title">{view.topic}</div>
                    <div className="card" style={{ padding: '4px 18px' }}>
                      {topics.find((t) => t.t === view.topic)!.guides.map((g, i) => (
                        <button key={g} className="row" style={{ width: '100%', border: 0, borderTop: i ? '1px solid var(--line)' : 0, background: 'none', padding: '14px 0', justifyContent: 'space-between', fontSize: 14, fontWeight: 500, textAlign: 'left', cursor: 'pointer' }} onClick={() => openGuide(g, view.topic)}>{g}<ChevronRight size={16} strokeWidth={1} /></button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="sec-title" style={{ marginTop: 26 }}>Topics</div>
                    <div className="topics" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                      {topics.map(({ i: I, t, guides }) => (
                        <button key={t} className="card" style={{ padding: 18, textAlign: 'left', cursor: 'pointer' }} onClick={() => setView({ kind: 'topic', topic: t })}>
                          <span style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--c-ddfbfd)', display: 'grid', placeItems: 'center', marginBottom: 14 }}><I size={17} strokeWidth={1} /></span>
                          <div style={{ fontWeight: 500, fontSize: 14 }}>{t}</div><div className="help" style={{ marginTop: 4 }}>{guides.length} guides</div>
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
              </>
            )}
          </div>
          <div style={{ display: 'grid', gap: 14, alignContent: 'start', marginTop: view.kind === 'guide' ? 44 : 52 }}>
            {view.kind === 'guide' && view.guide === 'Link a bot to a group' ? (
              <>
                <div className="card" style={{ padding: 18 }}>
                  <b style={{ fontSize: 15 }}>In this guide</b>
                  {['Before you start', 'Steps', 'One group per account', 'Was this guide helpful?'].map((x) => <div key={x} style={{ fontSize: 14, color: 'var(--text2)', marginTop: 10 }}>{x}</div>)}
                </div>
                <div className="card" style={{ padding: 18 }}>
                  <b style={{ fontSize: 15 }}>Related guides</b>
                  {['Create a group of accounts', 'Start and stop a bot', 'Link a signal to an account'].map((x) => <button key={x} className="lnk-btn" style={{ display: 'block', fontSize: 14, color: 'var(--text2)', marginTop: 10, fontWeight: 400 }} onClick={() => openGuide(x, topics.find((t) => t.guides.includes(x))!.t)}>{x}</button>)}
                </div>
              </>
            ) : (
              <>
                <div className="card" style={{ padding: 18 }}>
                  <b style={{ fontSize: 15 }}>Cuetick tour</b>
                  <p className="help" style={{ color: 'var(--text2)' }}>Explore the Dashboard, Canvas and Settings in a few steps. About 2 minutes.</p>
                  <button className="btn" onClick={startTour}><Play size={14} strokeWidth={1} />Start tour</button>
                </div>
                <div className="card" style={{ padding: '18px 18px 8px' }}>
                  <b style={{ fontSize: 15 }}>Feedback</b>
                  {([['suggest', 'Suggest something', Lightbulb], ['problem', 'Report a problem', Bug]] as const).map(([k, t, I], i) => (
                    <button key={k} className="row" style={{ width: '100%', border: 0, borderTop: i ? '1px solid var(--line)' : 0, background: 'none', padding: '12px 0', gap: 12, fontSize: 14, textAlign: 'left', cursor: 'pointer' }} onClick={() => setChannel(k)}><I size={18} strokeWidth={1} /><span style={{ flex: 1 }}>{t}</span><ChevronRight size={16} strokeWidth={1} /></button>
                  ))}
                </div>
                <div className="card" style={{ padding: 18 }}>
                  <b style={{ fontSize: 15 }}>Prototype</b>
                  <p className="help" style={{ color: 'var(--text2)' }}>Only for reviewing the design. Everything here is sample data.</p>
                  <div style={{ display: 'grid', gap: 8 }}>
                    <button className="btn" onClick={() => { s.simulateIssues(); s.setMode('action'); s.setCanvasSearch(false); s.setTool('select'); s.setDzOpen(false); nav('/canvas'); }}>Show sample issues</button>
                    <button className="btn" onClick={() => { s.setOffline(!s.offline); if (!s.offline) s.setDzOpen(true); }}>{s.offline ? 'Go back online' : 'Simulate no connection'}</button>
                    <button className="btn" aria-pressed={s.broker === 'reject'} onClick={() => { s.setBroker('reject'); s.toast({ tone: 'info', title: 'The broker will reject one ticket', detail: 'Only in the next request you send from a Trade Station.' }); }}>Reject the next request</button>
                    <button className="btn" aria-pressed={s.broker === 'silent'} onClick={() => { s.setBroker('silent'); s.toast({ tone: 'info', title: 'The broker will take long to answer', detail: 'Only in the next request you send from a Trade Station.' }); }}>Delay the next request</button>
                    <button className="btn" onClick={() => { s.resetDemo(); s.toast({ tone: 'success', title: 'Sample data restored' }); }}>Restore sample data</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {channel && (
        <Modal onClose={closeForm} width={520}>
          <h3>{ch.title}</h3>
          <div className="field" style={{ marginTop: 14 }}><label>Message</label><textarea className="input" style={{ height: 120, padding: 12, resize: 'vertical' }} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={ch.ph} autoFocus /></div>
          <div className="field">
            <label>Attach files <span className="help">(optional)</span></label>
            <label className="btn" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}><Paperclip size={14} strokeWidth={1} />Add files<input type="file" multiple hidden onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? []).map((f) => f.name)])} /></label>
            {files.map((f) => <div key={f} className="row help" style={{ gap: 6 }}><Paperclip size={12} strokeWidth={1} />{f}<button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => setFiles(files.filter((x) => x !== f))}><X size={12} /></button></div>)}
          </div>
          <div className="actions"><button className="btn" onClick={closeForm}>Cancel</button><button className="btn dark" disabled={!msg.trim()} onClick={() => { closeForm(); s.toast({ tone: 'success', title: ch.done, detail: 'We answer by email.' }); }}>Send</button></div>
        </Modal>
      )}
    </>
  );
}

function Guide({ v, back }: { v: { guide: string; topic: string }; back: (topic?: string) => void }) {
  const [vote, setVote] = useState<'Yes' | 'No' | null>(null);
  const crumb = (
    <div className="row" style={{ gap: 6, fontSize: 13, marginBottom: 18 }}>
      <button className="lnk-btn row" style={{ gap: 4, color: 'var(--cyan-d)', fontSize: 13 }} onClick={() => back()}><ChevronLeft size={14} />All topics</button>
      <span className="help">/</span>
      <button className="lnk-btn" style={{ fontSize: 13, fontWeight: 400 }} onClick={() => back(v.topic)}>{v.topic}</button>
    </div>
  );
  if (v.guide !== 'Link a bot to a group') return (
    <div>{crumb}<h1 style={{ fontSize: 30, margin: '0 0 8px', fontWeight: 700 }}>{v.guide}</h1><p className="help">{v.topic}</p><div className="card" style={{ padding: 20, marginTop: 18 }}><p style={{ margin: 0, color: 'var(--text2)' }}>This guide is not written yet in the prototype. Open «Link a bot to a group» in Bots and signals to see a complete one.</p></div></div>
  );
  const steps = [
    ['Open the Canvas in Edition', 'Go to Canvas and make sure the switch between Edition and Action is on Edition.'],
    ['Add the bot', 'Drag Bot from the element palette on the left onto the Canvas, next to the group. On a phone, tap + and choose Bot. Give it a clear name and choose its Bot Package, which sets the platform it can reach.'],
    ['Connect the bot to the group', 'Drag from the bot’s handle to the group’s handle. While you drag, valid targets turn green; release over the group to create the link.'],
    ['Set what the bot trades', 'Select the bot. In the panel on the right, choose Dry Run or Live and fill in the parameters of the package, such as the lot size and the symbols. Check that every account in the group can trade them.'],
    ['Apply the changes', 'The card at the top of the Canvas counts your unapplied changes. Open it to review them and press Apply. Then switch to Action and press Start in the panel of the bot.'],
  ];
  return (
    <div>
      {crumb}
      <h1 style={{ fontSize: 30, margin: '0 0 8px', fontWeight: 700 }}>Link a bot to a group</h1>
      <div className="help" style={{ fontSize: 13 }}>Bots and signals  ·  4 min read  ·  Updated 10 Dec 2026</div>
      <p style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--text2)', margin: '20px 0' }}>A bot only trades on the accounts it is linked to. Linking it to a group is the quickest way to run it on every account in that group, and any account you add to the group later starts following the bot automatically.</p>
      <div style={{ background: 'var(--soft2)', borderRadius: 12, padding: '16px 20px' }}>
        <div className="sec-title" style={{ marginBottom: 8 }}>Before you start</div>
        {['The group already exists on the Canvas and has at least one connected account.', 'You know which symbols the bot should trade.', 'You are in Edition. Links can only be created there.'].map((b) => <div key={b} style={{ fontSize: 14, lineHeight: 1.5, marginTop: 4 }}>•  {b}</div>)}
      </div>
      <h2 style={{ fontSize: 20, margin: '26px 0 14px' }}>Steps</h2>
      {steps.map(([t, d], i) => (
        <div key={t} className="row" style={{ alignItems: 'flex-start', gap: 14, marginBottom: 16 }}>
          <span style={{ width: 28, height: 28, flex: 'none', borderRadius: 14, background: 'var(--c-e2f6f9)', color: 'var(--c-0e6170)', fontWeight: 700, fontSize: 13, display: 'grid', placeItems: 'center' }}>{i + 1}</span>
          <div><div style={{ fontWeight: 500, fontSize: 15 }}>{t}</div><div style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text2)', marginTop: 4 }}>{d}</div></div>
        </div>
      ))}
      <div className="card row" style={{ padding: '14px 16px', gap: 12, alignItems: 'flex-start', boxShadow: 'none', marginTop: 6 }}>
        <Info size={18} strokeWidth={1.25} color="var(--c-0e6170)" />
        <div><div style={{ fontWeight: 500, fontSize: 14 }}>An account can only belong to one group</div><div style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text2)', marginTop: 2 }}>If you need the bot on a single account outside the group, link it to that account instead. Removing an account from the group also stops the bot on it.</div></div>
      </div>
      <div className="row" style={{ gap: 10, marginTop: 24 }}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>{vote ? 'Thanks for your answer.' : 'Was this guide helpful?'}</span>
        {!vote && (['Yes', 'No'] as const).map((x) => <button key={x} className="btn sm" onClick={() => setVote(x)}>{x}</button>)}
      </div>
    </div>
  );
}
