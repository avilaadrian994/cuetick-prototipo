import { memo, useEffect, useState } from 'react';
import { Handle, Position, useUpdateNodeInternals } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { ChevronDown } from 'lucide-react';
import { useApp } from '../store/app';
import { useCanvas } from './ctx';
import { KindIcon } from './icons';
import { Dash } from '../ui/Dash';
import { accLabel, accState, autoPlatform, autoState, groupReturn, kindLabel, money } from '../store/logic';
import type { Account } from '../data/types';

type D = { id: string };

function targetCls(key: string, ctx: ReturnType<typeof useCanvas>) {
  if (ctx.linkTargets) {
    const v = ctx.linkTargets.get(key);
    if (!v) return 'tgt-bad';
    return v.ok ? 'tgt-ok' : 'tgt-bad';
  }
  return '';
}

export const AutomationNode = memo(({ data, selected }: NodeProps & { data: D }) => {
  const ctx = useCanvas();
  const a = ctx.cfg.automations.find((x) => x.id === data.id);
  const st = useApp((s) => autoState(ctx.cfg, s.runtime, data.id));
  if (!a) return null;
  const on = st === 'running' || st === 'enabled';
  const plat = autoPlatform(ctx.cfg, a);
  let cls = `an k-${a.kind}${on ? ' on' : ''}${st === 'failed' ? ' failed' : ''}${selected ? ' sel' : ''}`;
  if (!selected && ctx.relatedNodes.has(a.id)) cls += ' rel';
  if (ctx.connectingFrom && ctx.connectingFrom !== a.id) cls += ' dim';
  if (ctx.accountDrag) cls += ' dim';
  if (ctx.hasSelection && !selected && !ctx.relatedNodes.has(a.id) && !ctx.connectingFrom) cls += '';
  if (ctx.pendingNodes.has(a.id)) cls += ' pending';
  if (ctx.conflictNodes.has(a.id)) cls += ' conflict';
  return (
    <div className={cls} data-state={st}>
      {ctx.pendingNodes.has(a.id) && <Dash out={3} />}
      <span className="ntip" role="tooltip">{kindLabel[a.kind]}</span>
      <div className="ic">{on && <i className="run" aria-hidden />}<KindIcon kind={a.kind} size={32} /></div>
      <div style={{ minWidth: 0 }}>
        <div className="n">{a.name}</div>
        {(a.kind === 'bot' || a.kind === 'signal') && <div className="p">{plat}</div>}
      </div>
      <Handle type="source" position={Position.Right} id="out" className="h-src" isConnectable={ctx.editing} />
    </div>
  );
});

/** Edition: balance, neutral. Action: equity, green over the balance, red under it (R66). Not connected: its state. */
function Balance({ acc }: { acc: Account }) {
  const ctx = useCanvas();
  const st = useApp((s) => accState(ctx.cfg, s.runtime, acc.id));
  if (st !== 'connected') return <div className={`bal${st === 'reconnecting' ? ' amber' : ''}`}>{accLabel[st]}</div>;
  if (ctx.editing) return <div className="bal">{money(acc.balance, acc.currency)}</div>;
  const d = acc.equity - acc.balance;
  return <div className={`bal${d > 0 ? ' pos' : d < 0 ? ' neg' : ''}`}>{money(acc.equity, acc.currency)}</div>;
}

function AccountRow({ acc }: { acc: Account }) {
  const ctx = useCanvas();
  const st = useApp((s) => accState(ctx.cfg, s.runtime, acc.id));
  const selection = useApp((s) => s.selection);
  const select = useApp((s) => s.select);
  const key = `a:${acc.id}`;
  const sel = selection?.kind === 'node' && selection.id === acc.id;
  let cls = `ar${sel ? ' sel' : ''}`;
  if (!sel && ctx.relatedKeys.has(key)) cls += ' rel';
  cls += ' ' + targetCls(key, ctx);
  if (ctx.accountDrag?.accId === acc.id) cls += ' drag-src';
  if (ctx.pendingNodes.has(acc.id)) cls += ' pending';
  if (ctx.editing) cls += ' editable';
  return (
    <div className={`${cls} nodrag`} data-acc={acc.id}
      onClick={(e) => { if (useApp.getState().tool === 'note') return; e.stopPropagation(); select({ kind: 'node', id: acc.id }); }}
      onPointerDown={(e) => { if (ctx.editing && e.button === 0 && useApp.getState().tool === 'select') ctx.startAccountDrag(acc.id, e); }}>
      {ctx.pendingNodes.has(acc.id) && <Dash />}
      <span className={`tdot${st === 'connected' ? '' : st === 'reconnecting' || st === 'connecting' ? ' rec' : ' off'}`} />
      <Handle type="target" position={Position.Left} id={key} className="hit" isConnectableStart={false} />
      <div className="an1">{acc.name}</div>
      <Balance acc={acc} />
    </div>
  );
}

export const GroupNode = memo(({ data, selected }: NodeProps & { data: D }) => {
  const ctx = useCanvas();
  const g = ctx.cfg.groups.find((x) => x.id === data.id);
  const accounts = ctx.cfg.accounts.filter((a) => a.groupId === data.id);
  const edit = useApp((s) => s.edit);
  const update = useUpdateNodeInternals();
  const sig = accounts.map((a) => a.id).join(',') + (g?.collapsed ? 'c' : '');
  useEffect(() => { update(data.id); }, [sig, data.id, update]);
  const day = useApp((s) => (ctx.editing ? null : JSON.stringify(groupReturn(ctx.cfg, s.runtime, data.id))));
  const ret: ReturnType<typeof groupReturn> = day ? JSON.parse(day) : null;
  const [open, setOpen] = useState(false);
  if (!g) return null;
  const key = `g:${g.id}`;
  const plats = [...new Set(accounts.map((a) => a.platform))];
  let cls = `gn${selected ? ' sel' : ''}`;
  if (!selected && ctx.relatedKeys.has(key)) cls += ' rel';
  if (ctx.pendingNodes.has(g.id)) cls += ' pending';
  if (ctx.conflictNodes.has(g.id)) cls += ' conflict';
  const ad = ctx.accountDrag;
  if (ad) cls += ad.over === g.id ? ' tgt-over' : ad.valid.has(g.id) ? ' tgt-ok' : ' tgt-bad';
  const hdCls = ctx.linkTargets ? targetCls(key, ctx) : '';
  return (
    <div className={cls} data-drop-group={g.id}>
      {ctx.pendingNodes.has(g.id) && <Dash out={3} />}
      <div className={`hd ${hdCls}`} style={hdCls === 'tgt-ok' ? { borderRadius: 8 } : undefined}>
        <span className={`tdot big`} style={{ left: -32 }} />
        <Handle type="target" position={Position.Left} id={key} className="hit" isConnectableStart={false} style={{ left: -22, width: 'calc(100% + 22px)' }} />
        <div className="gic"><KindIcon kind="group" size={18} /></div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="gname">{g.name}</div>
          <div className="gsub">{plats.join(' + ') || 'Unknown'}</div>
        </div>
        {ret && <button className={`pill-tag nodrag ret ${'reason' in ret ? '' : ret.pct >= 0 ? 'green' : 'red'}`} aria-expanded={open} aria-label="Today's return" onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>{'reason' in ret ? '-' : `${ret.pct >= 0 ? '+' : ''}${ret.pct.toFixed(2)} %`}</button>}
        <button className="icon-btn nodrag" style={{ width: 26, height: 26 }} onClick={(e) => { e.stopPropagation(); edit((d) => { const x = d.groups.find((y) => y.id === g.id)!; x.collapsed = !x.collapsed; }); }} title={g.collapsed ? 'Expand' : 'Collapse'}>
          <ChevronDown size={16} strokeWidth={1} style={{ transform: g.collapsed ? undefined : 'rotate(180deg)' }} />
        </button>
      </div>
      {!g.collapsed && (
        <div className="rows">
          {accounts.map((a) => <AccountRow key={a.id} acc={a} />)}
          {accounts.length === 0 && <div className="empty-rows"><Dash />{ctx.editing ? 'Drag accounts here' : 'No accounts'}</div>}
        </div>
      )}
      {ret && open && (
        <div className="day">
          <b>Today's return</b>
          {'reason' in ret ? <p>{ret.reason}</p> : <>
            <div><span>Realized PnL</span><span>{`${ret.realized > 0 ? '+' : ''}${money(ret.realized, ret.currency)}`}</span></div>
            <div><span>Change in open PnL</span><span>{`${ret.open > 0 ? '+' : ''}${money(ret.open, ret.currency)}`}</span></div>
            <div><span>Opening balance</span><span>{money(ret.opening, ret.currency)}</span></div>
            <p>Since 00:00 · Cuetick time zone</p>
          </>}
        </div>
      )}
      {g.collapsed && <div className="help" style={{ padding: '0 10px 2px' }}>{accounts.length} accounts hidden</div>}
    </div>
  );
});

export const AccountNode = memo(({ data, selected }: NodeProps & { data: D }) => {
  const ctx = useCanvas();
  const acc = ctx.cfg.accounts.find((x) => x.id === data.id);
  const st = useApp((s) => accState(ctx.cfg, s.runtime, data.id));
  if (!acc) return null;
  const key = `a:${acc.id}`;
  let cls = `sn${selected ? ' sel' : ''}`;
  if (!selected && ctx.relatedKeys.has(key)) cls += ' rel';
  cls += ' ' + targetCls(key, ctx);
  if (ctx.pendingNodes.has(acc.id)) cls += ' pending';
  if (ctx.accountDrag && ctx.accountDrag.accId !== acc.id) cls += ' dim';
  return (
    <div className={cls}>
      {ctx.pendingNodes.has(acc.id) && <Dash out={3} />}
      <span className={`tdot${st === 'connected' ? '' : st === 'reconnecting' || st === 'connecting' ? ' rec' : ' off'}`} />
      <Handle type="target" position={Position.Left} id={key} className="hit" isConnectableStart={false} />
      <div className="gic"><KindIcon kind="account" size={18} /></div>
      <div style={{ minWidth: 0 }}>
        <div className="gname">{acc.name}</div>
        <div className="gsub">{acc.platform}</div>
      </div>
      <Balance acc={acc} />
    </div>
  );
});

export const nodeTypes = { auto: AutomationNode, grp: GroupNode, account: AccountNode };
