import { useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight, Check, Loader2, Plus, Trash2, X } from 'lucide-react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useApp } from '../store/app';
import { accLabel, accState, accountsOf, autoState, groupPlatform, kindLabel, splitKey, targetName, targetPlatform } from '../store/logic';
import type { Account, Automation, Config, Group, Link } from '../data/types';
import { Modal } from '../ui/Modal';
import { DeletePrompt } from './CanvasPage';
import { StationAction } from './StationAction';
import { BotPanel } from './BotPanel';
import { SignalPanel } from './SignalPanel';
import { CalendarPanel } from './CalendarPanel';
import { useBp } from '../shell/useBp';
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
        <div className="sec rm-sec">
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
  const small = useBp() !== 'desk';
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
            <Rows rows={[['Platform', a.platform, 'Set when the account was added. It cannot change.']]} />
            {small && ( // without a mouse, dragging an account onto a group is hard: choose it here
              <div className="field" style={{ marginTop: 9 }}><label>Group</label>
                <select className="input filled" aria-label="Group" value={a.groupId ?? ''} onChange={(e) => { const v = e.target.value || null; const gp = v ? groupPlatform(cfg, v) : 'Unknown'; if (v && gp !== 'Unknown' && gp !== a.platform) { s.toast({ tone: 'error', title: 'Groups are homogeneous', detail: `${a.name} is ${a.platform}; that group is ${gp}.` }); return; } s.moveAccount(a.id, v); }}>
                  <option value="">No group</option>
                  {cfg.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>
            )}
          </Sec>
          {control}
        </>
      ) : (
        <>
          {control}
          <Activity rows={[['Last fill', lastTrade(mine.filter((t) => !t.pending))], ['Open positions', st === 'connected' ? mine.filter((t) => !t.pending).length : '-'], ['Pending orders', st === 'connected' ? mine.filter((t) => t.pending).length : '-']]} />
        </>
      )}
      <Sec title="Connection"><Rows rows={[['Login', a.login], ['Server', a.server]]} /></Sec>
      <Sources target={`a:${a.id}`} cfg={cfg} />
      <Sec title="Linked symbols">
        {a.linkedSymbols.map((x, i) => (
          <div key={i} className={`ls${editing ? ' ed' : ''}`}><span>{x.instrument}</span><ArrowRight size={14} strokeWidth={1.25} /><b>{x.symbol}</b>
            {editing && <button className="icon-btn" aria-label={`Unlink ${x.instrument}`} title="Unlink" onClick={() => upd((y) => { y.linkedSymbols.splice(i, 1); })}><X size={16} strokeWidth={1.25} /></button>}
          </div>
        ))}
        {!a.linkedSymbols.length && <p className="none">No linked symbols yet</p>}
        {editing && <button className="btn wide" onClick={() => setSymOpen(true)}><Plus size={16} strokeWidth={1.25} />Link symbol</button>}
      </Sec>
      {symOpen && editing && <SymbolModal onClose={() => setSymOpen(false)} onSave={(instrument, symbol) => upd((x) => { x.linkedSymbols.push({ instrument, symbol }); })} />}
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
  const state = (id: string) => accState(cfg, s.runtime, id);
  const isNew = !s.applied.groups.some((x) => x.id === g.id);
  const off = members.filter((m) => state(m.id) === 'disconnected' && s.applied.accounts.some((x) => x.id === m.id));
  const on = members.filter((m) => state(m.id) !== 'disconnected');
  /** What the last button asked for: each account shows how it ended */
  const [asked, setAsked] = useState<'connected' | 'disconnected' | null>(null);
  const busy = !editing && asked === 'connected' && members.some((m) => state(m.id) === 'connecting');
  const all = (w: 'connected' | 'disconnected') => { s.setWanted((w === 'connected' ? off : on).map((m) => m.id), w); setAsked(editing ? null : w); };
  return (
    <>
      <Head k="Group" name={g.name} status={`${members.length} account${members.length === 1 ? '' : 's'}`} />
      <Sec title="General">
        {editing && <TextField label="Name" value={g.name} error={dupName(cfg, 'group', g.id, g.name)} onCommit={(v) => s.edit((d) => { d.groups.find((x) => x.id === g.id)!.name = v; })} />}
        <Rows rows={[['Platform', groupPlatform(cfg, g.id), 'It comes from the accounts of the group. The first one sets it.']]} />
      </Sec>
      <Sec title="Group connection">
        <div className="two"><button className="btn h36" disabled={busy || isNew || !off.length} onClick={() => all('connected')}>Connect all</button><button className="btn danger h36" disabled={busy || isNew || !on.length} onClick={() => all('disconnected')}>Disconnect all</button></div>
        {!editing && asked && <div className="res" role="status">{members.map((m) => { const x = state(m.id); return <div key={m.id} className="kv"><span>{x === asked ? <Check size={16} strokeWidth={1.25} color="var(--green)" /> : x === 'disconnected' ? <X size={16} strokeWidth={1.25} color="var(--red)" /> : <Loader2 size={14} className="spin" />}{m.name}</span><span>{accLabel[x]}</span></div>; })}</div>}
      </Sec>
      <Sources target={`g:${g.id}`} cfg={cfg} kinds />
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
  if (a.kind === 'calendar') return <CalendarPanel a={a} cfg={cfg} editing={editing} nameError={nameError} upd={upd} />;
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
      {editing && a.kind === 'station' && <StationDestinations a={a} cfg={cfg} upd={upd} />}
      {!editing && a.kind === 'station' && <StationAction a={a} cfg={cfg} enabled={st === 'enabled'} />}
      <Targets id={a.id} cfg={cfg} />
    </>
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
