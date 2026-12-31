import { useState } from 'react';
import type { ReactNode } from 'react';
import { Copy, Plus, Trash2, X, Loader2, Check } from 'lucide-react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useApp } from '../store/app';
import { accLabel, accState, accountsOf, autoState, groupPlatform, kindLabel, money, splitKey, targetName, targetPlatform } from '../store/logic';
import type { Account, Automation, CalendarRule, Config, Group, Link } from '../data/types';
import { Modal } from '../ui/Modal';
import { DeletePrompt } from './CanvasPage';
import { StationAction } from './StationAction';
import { BotPanel } from './BotPanel';
import { SignalPanel } from './SignalPanel';
import { Activity, Head, Rows, Sec, Sources, State, Targets, TextField, lastTrade } from './parts';

const stDot = (st?: string) => (st === 'connected' || st === 'running' || st === 'enabled' ? 'green' : st === 'reconnecting' || st === 'connecting' ? 'amber' : st === 'failed' ? 'red' : 'gray');

function dupName(cfg: Config, kind: 'group' | 'account' | Automation['kind'], id: string, name: string) {
  const n = name.trim().toLowerCase();
  if (!n) return 'A name is required.';
  if (kind === 'group') return cfg.groups.some((g) => g.id !== id && g.name.toLowerCase() === n) ? 'Another group already uses this name.' : undefined;
  if (kind === 'account') return cfg.accounts.some((g) => g.id !== id && g.name.toLowerCase() === n) ? 'Another account already uses this name.' : undefined;
  return cfg.automations.some((g) => g.kind === kind && g.id !== id && g.name.toLowerCase() === n) ? `Another ${kindLabel[kind].toLowerCase()} already uses this name.` : undefined;
}

export function Inspector({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const s = useApp();
  const sel = s.selection!;
  const editing = s.mode === 'edition';
  const cfg = editing ? s.draft : s.applied;
  const [del, setDel] = useState(false);
  let body: ReactNode = null;
  if (sel.kind === 'edge') {
    const l = cfg.links.find((x) => x.id === sel.id);
    body = l ? <LinkPanel l={l} cfg={cfg} editing={editing} /> : null;
  } else {
    const g = cfg.groups.find((x) => x.id === sel.id);
    const a = cfg.accounts.find((x) => x.id === sel.id);
    const au = cfg.automations.find((x) => x.id === sel.id);
    if (g) body = <GroupPanel g={g} cfg={cfg} editing={editing} />;
    else if (a) body = <AccountPanel a={a} cfg={cfg} editing={editing} />;
    else if (au) body = <AutoPanel a={au} cfg={cfg} editing={editing} />;
  }
  if (!body) return null;
  return (
    <div className={`inspector${collapsed ? ' collapsed' : ''}`} key={sel.id} style={{ position: 'relative' }}>
      <button className="icon-btn collapse-btn" style={{ position: 'absolute', right: 14, top: 14 }} aria-label={collapsed ? 'Expand' : 'Collapse'} title={collapsed ? 'Expand' : 'Collapse'} onClick={onToggle}>{collapsed ? <ChevronDown size={20} strokeWidth={1.25} /> : <ChevronUp size={20} strokeWidth={1.25} />}</button>
      <button className="icon-btn" style={{ position: 'absolute', right: 12, top: 12, width: 26, height: 26, display: 'none' }} onClick={() => s.select(null)}><X size={15} /></button>
      {body}
      {editing && !collapsed && sel.kind === 'node' && (
        <div className="sec">
          <button className="rm" onClick={() => setDel(true)}><Trash2 size={16} strokeWidth={1} />Remove</button>
        </div>
      )}
      {del && <DeletePrompt ids={[sel.id]} onClose={() => setDel(false)} />}
    </div>
  );
}

/* ---------------- Link ---------------- */
function LinkPanel({ l, cfg, editing }: { l: Link; cfg: Config; editing: boolean }) {
  const s = useApp();
  const src = cfg.automations.find((a) => a.id === l.source)!;
  const [t] = splitKey(l.target);
  const accs = accountsOf(cfg, l.target);
  return (
    <>
      <Head k="Link" name={`${src.name} → ${targetName(cfg, l.target)}`} />
      <Sec title="Scope">
        <div className="kv"><span>Source</span><span>{kindLabel[src.kind]} · {src.name}</span></div>
        <div className="kv"><span>Destination</span><span>{t === 'g' ? 'Group header' : 'Account'} · {targetName(cfg, l.target)}</span></div>
        <div className="kv"><span>Platform</span><span>{targetPlatform(cfg, l.target)}</span></div>
        {t === 'g' && <p className="help" style={{ margin: '6px 0 0' }}>A link to the header reaches every member, including accounts added later.</p>}
      </Sec>
      <Sec title={`Accounts · ${accs.length}`}>
        {accs.map((a) => <div key={a.id} className="kv"><span className="row"><span className={`dot ${stDot(accState(cfg, s.runtime, a.id))}`} />{a.name}</span><span>{a.server}</span></div>)}
        {!accs.length && <p className="help">The group is empty: zero recipients for now.</p>}
      </Sec>
      {editing && <div className="sec"><button className="rm" onClick={() => s.removeLink(l.id)}><Trash2 size={16} strokeWidth={1} />Remove</button></div>}
    </>
  );
}

/* ---------------- Account ---------------- */
function AccountPanel({ a, cfg, editing }: { a: Account; cfg: Config; editing: boolean }) {
  const s = useApp();
  const st = accState(cfg, s.runtime, a.id);
  const isNew = !s.applied.accounts.some((x) => x.id === a.id);
  const mine = s.tickets.filter((t) => t.accountId === a.id);
  const [symOpen, setSymOpen] = useState(false);
  const upd = (fn: (x: Account) => void) => s.edit((d) => fn(d.accounts.find((x) => x.id === a.id)!));
  const control = (
    <State st={st} label={accLabel[st]}>
      {st === 'disconnected'
        ? <button className="btn" disabled={isNew} title={isNew ? 'It connects on its own when you press Apply' : undefined} onClick={() => s.setWanted([a.id], 'connected')}>Connect</button>
        : <button className="btn danger" onClick={() => s.setWanted([a.id], 'disconnected')}>Disconnect</button>}
    </State>
  );
  return (
    <>
      <Head k="Account" name={a.name} />
      {editing ? (
        <>
          <Sec title="General">
            <TextField label="Name" value={a.name} error={dupName(cfg, 'account', a.id, a.name)} onCommit={(v) => upd((x) => { x.name = v; })} />
            <div className="field"><label>Group</label>
              <select className="input filled" value={a.groupId ?? ''} onChange={(e) => { const v = e.target.value || null; const gp = v ? groupPlatform(cfg, v) : 'Unknown'; if (v && gp !== 'Unknown' && gp !== a.platform) { s.toast({ tone: 'error', title: 'Groups are homogeneous', detail: `${a.name} is ${a.platform}; that group is ${gp}.` }); return; } s.moveAccount(a.id, v); }}>
                <option value="">No group</option>
                {cfg.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              <span className="help">You can also drag the account onto a group.</span>
            </div>
          </Sec>
          {control}
          <Sec title={a.platform === 'MT5' ? 'MT5 connection' : 'OANDA connection'}>
            {a.platform === 'MT5' && <TextField label="Terminal path" value={a.path} mono onCommit={(v) => upd((x) => { x.path = v; })} error={!a.path ? 'Required.' : undefined} />}
            <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}><TextField label="Login" value={a.login} onCommit={(v) => upd((x) => { x.login = v; })} /></div>
              <div style={{ flex: 1.3 }}><TextField label="Server" value={a.server} onCommit={(v) => upd((x) => { x.server = v; })} /></div>
            </div>
            <TextField label="Password" value="••••••••" type="password" help="Only used when the terminal asks for it." />
          </Sec>
        </>
      ) : (
        <>
          {control}
          <Activity rows={[['Last fill', lastTrade(mine.filter((t) => !t.pending))], ['Open positions', mine.filter((t) => !t.pending).length], ['Pending orders', mine.filter((t) => t.pending).length]]} />
          <Sec title="Connection"><Rows rows={[['Login', a.login], ['Server', a.server]]} /></Sec>
        </>
      )}
      <Sources target={`a:${a.id}`} cfg={cfg} />
      <Sec title={`Linked symbols · ${a.linkedSymbols.length}`}>
        {a.linkedSymbols.map((x, i) => (
          <div key={i} className="kv"><span>{x.instrument}</span><span className="row">{x.symbol}{editing && <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => upd((y) => { y.linkedSymbols.splice(i, 1); })}><X size={13} /></button>}</span></div>
        ))}
        <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setSymOpen(true)}><Plus size={14} strokeWidth={1.5} />Link symbol</button>
      </Sec>
      {symOpen && <SymbolModal onClose={() => setSymOpen(false)} onSave={(instrument, symbol) => {
        if (editing) upd((x) => { x.linkedSymbols.push({ instrument, symbol }); });
        else { s.edit((d) => { d.accounts.find((x) => x.id === a.id)!.linkedSymbols.push({ instrument, symbol }); }); useApp.setState((st) => ({ applied: { ...st.applied, accounts: st.applied.accounts.map((x) => x.id === a.id ? { ...x, linkedSymbols: [...x.linkedSymbols, { instrument, symbol }] } : x) } })); s.toast({ tone: 'success', title: `${instrument} → ${symbol} linked`, detail: `Used by ${a.name} from the next order.` }); }
      }} />}
    </>
  );
}

function SymbolModal({ onClose, onSave }: { onClose: () => void; onSave: (i: string, s: string) => void }) {
  const [i, setI] = useState('XAU/USD'); const [sym, setSym] = useState('');
  return (
    <Modal onClose={onClose} width={420}>
      <h3>Link a symbol</h3>
      <p className="sub">Map a shared instrument to the broker symbol this account uses.</p>
      <div className="field"><label>Instrument</label>
        <select className="input" value={i} onChange={(e) => setI(e.target.value)}>{['XAU/USD', 'EUR/USD', 'GBP/USD', 'NAS100', 'US30'].map((x) => <option key={x}>{x}</option>)}</select>
      </div>
      <div className="field"><label>Broker symbol</label><input className="input" value={sym} onChange={(e) => setSym(e.target.value)} placeholder="e.g. XAUUSD.a" autoFocus /></div>
      <div className="actions"><button className="btn" onClick={onClose}>Cancel</button><button className="btn dark" disabled={!sym.trim()} onClick={() => { onSave(i, sym.trim()); onClose(); }}>Link</button></div>
    </Modal>
  );
}

/* ---------------- Group ---------------- */
function GroupPanel({ g, cfg, editing }: { g: Group; cfg: Config; editing: boolean }) {
  const s = useApp();
  const members = cfg.accounts.filter((a) => a.groupId === g.id);
  const plat = groupPlatform(cfg, g.id);
  const [results, setResults] = useState<{ name: string; ok: boolean; why?: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const isNew = !s.applied.groups.some((x) => x.id === g.id);
  const off = members.filter((m) => accState(cfg, s.runtime, m.id) === 'disconnected' && s.applied.accounts.some((x) => x.id === m.id));
  const on = members.filter((m) => accState(cfg, s.runtime, m.id) !== 'disconnected');
  const all = async (connect: boolean) => {
    s.setWanted((connect ? off : on).map((m) => m.id), connect ? 'connected' : 'disconnected');
    if (editing) return; // waits for Apply, with no results
    setBusy(true); setResults(null);
    await new Promise((r) => setTimeout(r, connect ? 1700 : 500));
    setBusy(false);
    setResults(members.map((m) => ({ name: m.name, ok: true, why: connect ? 'Connected' : 'Disconnected' })));
  };
  const connected = members.filter((m) => accState(cfg, s.runtime, m.id) === 'connected').length;
  return (
    <>
      <Head k="Group" name={g.name} status={<span style={{ color: 'var(--text2)' }}>{members.length} accounts · {plat} · {connected}/{members.length} connected</span>} />
      {editing && (
        <Sec title="General">
          <TextField label="Name" value={g.name} error={dupName(cfg, 'group', g.id, g.name)} onCommit={(v) => s.edit((d) => { d.groups.find((x) => x.id === g.id)!.name = v; })} />
          <div className="kv"><span>Platform</span><span>{plat} <span className="help">· deduced</span></span></div>
          <button className="btn sm" style={{ marginTop: 10 }} onClick={() => s.duplicateGroup(g.id)}><Copy size={14} strokeWidth={1} />Duplicate group</button>
          <p className="help" style={{ marginTop: 6 }}>The copy keeps the links, not the accounts: an account belongs to one group only.</p>
        </Sec>
      )}
      <Sec title="Group connection">
        <div className="row" style={{ gap: 8 }}>
          <button className="btn green sm" disabled={busy || isNew || !off.length} onClick={() => all(true)}>{busy ? <Loader2 size={13} className="spin" /> : null}Connect all</button>
          <button className="btn danger sm" disabled={busy || isNew || !on.length} onClick={() => all(false)}>Disconnect all</button>
        </div>
        {!editing && results && <div style={{ marginTop: 10 }}>{results.map((r) => <div key={r.name} className="kv"><span className="row"><Check size={13} color="var(--green)" />{r.name}</span><span>{r.why}</span></div>)}</div>}
      </Sec>
      <Sec title={`Accounts · ${members.length}`}>
        {members.map((m) => (
          <button key={m.id} className="kv" style={{ width: '100%', border: 0, background: 'none', padding: '5px 0' }} onClick={() => s.select({ kind: 'node', id: m.id })}>
            <span className="row"><span className={`dot ${stDot(accState(cfg, s.runtime, m.id))}`} />{m.name}</span><span>{accState(cfg, s.runtime, m.id) === 'connected' ? money(m.balance, m.currency) : accLabel[accState(cfg, s.runtime, m.id)]}</span>
          </button>
        ))}
        {!members.length && <p className="help">Empty group. It keeps its links and has zero recipients. Drag accounts onto it.</p>}
      </Sec>
      <Sources target={`g:${g.id}`} cfg={cfg} />
      {!editing && (
        <Sec title="Result today">
          <div className="kv"><span>Realized PnL</span><span className="pos">+{(members.length * 412.5).toFixed(2)} USD</span></div>
          <div className="kv"><span>Trades</span><span>{members.length * 3}</span></div>
        </Sec>
      )}
    </>
  );
}

/* ---------------- Automations ---------------- */
function AutoPanel({ a, cfg, editing }: { a: Automation; cfg: Config; editing: boolean }) {
  const s = useApp();
  const st = autoState(cfg, s.runtime, a.id);
  const upd = (fn: (x: Automation) => void) => s.edit((d) => fn(d.automations.find((x) => x.id === a.id)!));
  const nameError = dupName(cfg, a.kind, a.id, a.name);
  if (a.kind === 'bot') return <BotPanel a={a} cfg={cfg} editing={editing} nameError={nameError} upd={upd} />;
  if (a.kind === 'signal') return <SignalPanel a={a} cfg={cfg} editing={editing} nameError={nameError} upd={upd} />;
  return (
    <>
      <Head k={kindLabel[a.kind]} name={a.name} />
      {editing && (
        <Sec title="General">
          <TextField label="Name" value={a.name} error={nameError} onCommit={(v) => upd((x) => { x.name = v; })} />
          {a.kind === 'station' && (
            <div className="field" style={{ marginTop: 4 }}><label>Volume unit</label>
              <div className="seg full">{(['Lots', 'Contracts'] as const).map((u) => <button key={u} className={a.unit === u ? 'on' : ''} onClick={() => upd((x) => { x.unit = u; })}>{u === 'Lots' ? 'Lots · CFD' : 'Contracts · Futures'}</button>)}</div>
            </div>
          )}
        </Sec>
      )}
      <State st={st}><button className={`switch${st === 'enabled' ? ' on' : ''}`} role="switch" aria-checked={st === 'enabled'} aria-label="Enabled" onClick={() => s.setWanted([a.id], st === 'enabled' ? 'disabled' : 'enabled')} /></State>
      {!editing && a.kind === 'calendar' && <Activity rows={calendarActivity(a.rules ?? [], st === 'enabled', s.settings.tz)} />}
      {a.kind === 'calendar' && <CalendarRules a={a} editing={editing} upd={upd} />}
      {editing && a.kind === 'station' && <StationDestinations a={a} cfg={cfg} upd={upd} />}
      {!editing && a.kind === 'station' && <StationAction a={a} cfg={cfg} enabled={st === 'enabled'} />}
      <Targets id={a.id} cfg={cfg} />
    </>
  );
}

/** Last and next time a rule acts, in the time zone of Settings. */
function calendarActivity(rules: CalendarRule[], enabled: boolean, tz: string): [string, string][] {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: tz })); const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const runs = rules.filter((r) => r.enabled).flatMap((r) => Array.from({ length: 15 }, (_, i) => i - 7).flatMap((off) => {
    const at = (t: string) => { const d = new Date(now); d.setDate(d.getDate() + off); const [h, m] = t.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
    const start = at(r.start); if (!r.days.includes(names[start.getDay()])) return [];
    const end = r.timing === 'at' ? start : at(r.end); if (end < start) end.setDate(end.getDate() + 1);
    return [{ r, start, end }];
  })).sort((a, b) => a.start.getTime() - b.start.getTime());
  const hm = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const when = (x: (typeof runs)[number] | undefined) => (x ? `${x.r.name} · ${x.start.toDateString() === now.toDateString() ? '' : `${names[x.start.getDay()]} `}${hm(x.start)}` : '-');
  const past = runs.filter((x) => x.start <= now); const active = enabled ? past.filter((x) => x.end > now).pop() : undefined;
  return [['Last triggered', when(past[past.length - 1])], ...(active ? [['Active until', hm(active.end)] as [string, string]] : []), ['Next trigger', enabled ? when(runs.find((x) => x.start > now)) : '-']];
}

function CalendarRules({ a, editing, upd }: { a: Automation; editing: boolean; upd: (fn: (x: Automation) => void) => void }) {
  const s = useApp();
  const [form, setForm] = useState<CalendarRule | null>(null);
  const rules = a.rules ?? [];
  const toggle = (r: CalendarRule) => {
    const enabled = !r.enabled;
    const put = (x?: Automation) => { const y = x?.rules?.find((z) => z.id === r.id); if (y) y.enabled = enabled; };
    if (editing) upd(put); // waits for Apply
    else s.patchLive((c) => put(c.automations.find((x) => x.id === a.id)));
  };
  const save = (r: CalendarRule) => {
    if (editing) upd((x) => { const i = x.rules!.findIndex((y) => y.id === r.id); if (i >= 0) x.rules![i] = r; else x.rules!.push(r); });
    else {
      const put = (c: Config) => ({ ...c, automations: c.automations.map((x) => { if (x.id !== a.id) return x; const rs = [...(x.rules ?? [])]; const i = rs.findIndex((y) => y.id === r.id); if (i >= 0) rs[i] = r; else rs.push(r); return { ...x, rules: rs }; }) });
      useApp.setState((st) => ({ applied: put(st.applied), draft: put(st.draft) }));
      s.toast({ tone: 'success', title: `Rule «${r.name}» saved`, detail: 'Save only changes this rule in the applied configuration.' });
    }
    setForm(null);
  };
  return (
    <Sec title={`Rules · ${rules.length}`}>
      <p className="help" style={{ marginTop: -4 }}>Times in {s.settings.tz} (Settings → Time Zone).</p>
      {rules.map((r) => (
        <div key={r.id} style={{ background: 'var(--soft2)', borderRadius: 8, padding: '10px 12px', marginBottom: 6 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <button style={{ border: 0, background: 'none', padding: 0, fontWeight: 500, fontSize: 13 }} onClick={() => setForm(r)}>{r.name}</button>
            <button className={`switch${r.enabled ? ' on' : ''}`} onClick={() => toggle(r)} title={r.enabled ? 'Disable rule' : 'Enable rule'} />
          </div>
          <div className="help" style={{ marginTop: 3 }}>{r.timing === 'at' ? `At ${r.start}` : `${r.start} to ${r.end}`} · {r.days.join(', ')}</div>
          <div className="help" style={{ color: 'var(--text2)' }}>{r.actions.join(' → ')}</div>
        </div>
      ))}
      <button className="btn sm" onClick={() => setForm({ id: `r-${Date.now()}`, name: '', enabled: false, timing: 'range', start: '14:00', end: '15:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], actions: ['Block · New orders'] })}><Plus size={14} strokeWidth={1.5} />Add rule</button>
      {form && <RuleModal rule={form} onClose={() => setForm(null)} onSave={save} editing={editing} />}
    </Sec>
  );
}

function RuleModal({ rule, onClose, onSave, editing }: { rule: CalendarRule; onClose: () => void; onSave: (r: CalendarRule) => void; editing: boolean }) {
  const [r, setR] = useState(rule);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const acts = ['Block · New orders', 'Block · All trades', 'Flatten'] as const;
  const conflict = r.actions.includes('Block · New orders') && r.actions.includes('Block · All trades') ? 'Block · New orders and Block · All trades disagree on modifications and closes.'
    : r.actions.includes('Block · All trades') && r.actions.includes('Flatten') && r.actions.indexOf('Flatten') > r.actions.indexOf('Block · All trades') ? 'Block · All trades before Flatten would stop the scheduled closes.' : '';
  return (
    <Modal onClose={onClose} width={500}>
      <h3>{rule.name ? `Rule «${rule.name}»` : 'New rule'}</h3>
      <p className="sub">{editing ? 'Changes stay in the draft until Apply.' : 'Save stores only this rule in the applied configuration.'}</p>
      <div className="field"><label>Name</label><input className="input" value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} autoFocus placeholder="e.g. ECB rate decision" /></div>
      <div className="field"><label>Timing</label><div className="seg full">{([['range', 'Time range'], ['event', 'Around an event'], ['at', 'At a time']] as const).map(([k, l]) => <button key={k} className={r.timing === k ? 'on' : ''} onClick={() => setR({ ...r, timing: k })}>{l}</button>)}</div></div>
      <div className="row" style={{ gap: 10 }}>
        <div className="field" style={{ flex: 1 }}><label>{r.timing === 'event' ? 'Event time' : r.timing === 'at' ? 'Time' : 'Start'}</label><input className="input" type="time" value={r.start} onChange={(e) => setR({ ...r, start: e.target.value })} /></div>
        {r.timing !== 'at' && <div className="field" style={{ flex: 1 }}><label>{r.timing === 'event' ? 'Window ends' : 'End'}</label><input className="input" type="time" value={r.end} onChange={(e) => setR({ ...r, end: e.target.value })} /></div>}
      </div>
      <div className="field"><label>Repeat weekly on</label>
        <div className="row" style={{ gap: 4 }}>{days.map((d) => <button key={d} className={`btn sm${r.days.includes(d) ? ' dark' : ''}`} onClick={() => setR({ ...r, days: r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d] })}>{d}</button>)}</div>
      </div>
      <div className="field"><label>Actions, in order</label>
        {r.actions.map((ac, i) => (
          <div key={i} className="row" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '6px 6px 6px 12px', fontSize: 13 }}>
            <span className="help">{i + 1}</span>{ac}<span className="help" style={{ marginLeft: 'auto' }}>All symbols</span>
            <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => setR({ ...r, actions: r.actions.filter((_, j) => j !== i) })}><X size={13} /></button>
          </div>
        ))}
        <div className="row" style={{ gap: 4 }}>{acts.map((ac) => <button key={ac} className="btn sm" onClick={() => setR({ ...r, actions: [...r.actions, ac] })}><Plus size={12} />{ac}</button>)}</div>
      </div>
      {conflict && <div className="box red" style={{ marginBottom: 14 }}><b>Conflict</b><p>{conflict}</p></div>}
      <div className="actions"><button className="btn" onClick={onClose}>Cancel</button><button className="btn dark" disabled={!r.name.trim() || !r.actions.length || !!conflict || !r.days.length} onClick={() => onSave(r)}>{editing ? 'Done' : 'Save'}</button></div>
    </Modal>
  );
}

function StationDestinations({ a, cfg, upd }: { a: Automation; cfg: Config; upd: (fn: (x: Automation) => void) => void }) {
  const s = useApp();
  const links = cfg.links.filter((l) => l.source === a.id);
  const dest = (key: string) => a.destinations?.find((d) => d.targetKey === key) ?? { targetKey: key, mode: 'Mirror' as const, factor: 1 };
  const setDest = (key: string, patch: Partial<NonNullable<Automation['destinations']>[number]>) => upd((x) => {
    x.destinations = x.destinations ?? [];
    const i = x.destinations.findIndex((d) => d.targetKey === key);
    const cur = i >= 0 ? x.destinations[i] : { targetKey: key, mode: 'Mirror' as const, factor: 1 };
    const next = { ...cur, ...patch };
    if (i >= 0) x.destinations[i] = next; else x.destinations.push(next);
  });
  return (
    <>
      <Sec title={`Destinations · ${links.length}`}>
        {links.map((l) => { const d = dest(l.target); return (
          <div key={l.id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 12, marginBottom: 8 }}>
            <div className="row" style={{ justifyContent: 'space-between', fontSize: 13, fontWeight: 500 }}>{targetName(cfg, l.target)}<span className="help">{l.target.startsWith('g:') ? `Group · ${accountsOf(cfg, l.target).length}` : 'Account'}</span></div>
            <div className="seg full" style={{ marginTop: 8 }}>{(['Mirror', 'Multiplier', 'Proportional'] as const).map((m) => <button key={m} className={d.mode === m ? 'on' : ''} onClick={() => setDest(l.target, { mode: m })}>{m}</button>)}</div>
            {d.mode === 'Multiplier' && <div className="row" style={{ marginTop: 8 }}><span className="lbl">Factor ×</span><input className="input filled" style={{ width: 90, height: 32 }} type="number" step="0.1" min="0.01" value={d.factor} onChange={(e) => setDest(l.target, { factor: Number(e.target.value) })} /></div>}
            {d.mode === 'Proportional' && <p className="help" style={{ margin: '8px 0 0' }}>Base volume × account balance ÷ 100,000 USD reference capital.</p>}
            {d.mode === 'Mirror' && <p className="help" style={{ margin: '8px 0 0' }}>Each account gets the base volume.</p>}
          </div>); })}
        {!links.length && <p className="help">Draw links from the handle to choose destinations.</p>}
      </Sec>
      <Sec title="Orders">
        <label className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>Confirm before submitting<button className={`switch${a.confirmBeforeSubmit ? ' on' : ''}`} onClick={() => upd((x) => { x.confirmBeforeSubmit = !x.confirmBeforeSubmit; })} /></label>
        <p className="help" style={{ margin: '6px 0 0' }}>Switch to Action to send orders from this station.</p>
        <button className="btn sm" style={{ marginTop: 8 }} onClick={() => s.setMode('action')}>Go to Action</button>
      </Sec>
    </>
  );
}
