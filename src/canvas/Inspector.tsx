import { useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight, Check, CircleAlert, Loader2, Plus, Trash2, X } from 'lucide-react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useApp } from '../store/app';
import { accLabel, accState, accountsOf, autoState, groupPlatform, groupRunners, kindLabel, splitKey, targetName, targetPlatform } from '../store/logic';
import type { Account, Automation, Config, Group, Link } from '../data/types';

import { DeletePrompt } from './CanvasPage';
import { StationAction } from './StationAction';
import { destOf, modeText } from '../store/station';
import { BotPanel } from './BotPanel';
import { SignalPanel } from './SignalPanel';
import { CalendarPanel } from './CalendarPanel';
import { LinkSymbol } from './LinkSymbol';
import { StopFirst } from './StopFirst';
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
        {src.kind === 'station' && <div className="kv"><span>Volume mode</span><span>{modeText(destOf(src, l.target))}</span></div>}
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
  const [move, setMove] = useState<{ to: string | null; ids: string[] } | null>(null);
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
                <select className="input filled" aria-label="Group" value={a.groupId ?? ''} onChange={(e) => { const v = e.target.value || null; const gp = v ? groupPlatform(cfg, v) : 'Unknown'; if (v && gp !== 'Unknown' && gp !== a.platform) { s.toast({ tone: 'error', title: 'Groups are homogeneous', detail: `${a.name} is ${a.platform}; that group is ${gp}.` }); return; } const ids = groupRunners(cfg, s.runtime, [a.groupId, v]); if (ids.length) setMove({ to: v, ids }); else s.moveAccount(a.id, v); }}>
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
      {move && editing && <StopFirst verb="move" ids={move.ids} name={a.name} to={move.to} onClose={() => setMove(null)} onConfirm={() => { s.moveAccount(a.id, move.to, undefined, move.ids); setMove(null); }} />}
      {symOpen && editing && <LinkSymbol a={a} onClose={() => setSymOpen(false)} />}
    </>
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
      {!editing && st !== 'enabled' && <div className="box amber ts-off"><CircleAlert size={18} strokeWidth={1.25} /><div><b>This station is disabled</b><p>Enable it to send new orders from it.</p></div></div>}
      {editing && (
        <Sec title="General">
          <TextField label="Name" value={a.name} error={nameError} onCommit={(v) => upd((x) => { x.name = v; })} />
          <div className="kv sw-row"><span id="cbs">Confirm before submitting</span><button className={`switch${a.confirmBeforeSubmit ? ' on' : ''}`} role="switch" aria-checked={!!a.confirmBeforeSubmit} aria-labelledby="cbs" onClick={() => upd((x) => { x.confirmBeforeSubmit = !x.confirmBeforeSubmit; })} /></div>
        </Sec>
      )}
      <State st={st}><button className={`switch${st === 'enabled' ? ' on' : ''}`} role="switch" aria-checked={st === 'enabled'} aria-label="Enabled" onClick={() => s.setWanted([a.id], st === 'enabled' ? 'disabled' : 'enabled')} /></State>
      {editing ? <Targets id={a.id} cfg={cfg} /> : <StationAction a={a} cfg={cfg} enabled={st === 'enabled'} />}
    </>
  );
}
