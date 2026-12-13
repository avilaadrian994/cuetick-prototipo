import { memo, useEffect } from 'react';
import { Handle, Position, useUpdateNodeInternals } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { ChevronDown } from 'lucide-react';
import { useApp } from '../store/app';
import { useCanvas } from './ctx';
import { KindIcon } from './icons';
import { autoPlatform, kindLabel, money } from '../store/logic';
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
  const st = useApp((s) => s.runtime.automations[data.id]);
  if (!a) return null;
  const on = st === 'running' || st === 'enabled';
  const plat = autoPlatform(ctx.cfg, a);
  const k = a.kind === 'calendar' || a.kind === 'station' ? kindLabel[a.kind] : `${kindLabel[a.kind]} · ${plat}`;
  let cls = `an${on ? ' on' : ''}${st === 'failed' ? ' failed' : ''}${selected ? ' sel' : ''}`;
  if (!selected && ctx.relatedNodes.has(a.id)) cls += ' rel';
  if (ctx.connectingFrom && ctx.connectingFrom !== a.id) cls += ' dim';
  if (ctx.accountDrag) cls += ' dim';
  if (ctx.hasSelection && !selected && !ctx.relatedNodes.has(a.id) && !ctx.connectingFrom) cls += '';
  if (ctx.pendingNodes.has(a.id)) cls += ' pending';
  if (ctx.conflictNodes.has(a.id)) cls += ' conflict';
  return (
    <div className={cls} title={st}>
      <div className="ic"><KindIcon kind={a.kind} /></div>
      <div style={{ minWidth: 0 }}>
        <div className="k">{k}</div>
        <div className="n">{a.name}</div>
      </div>
      <Handle type="source" position={Position.Right} id="out" className="h-src" isConnectable={ctx.editing} />
    </div>
  );
});

function AccountRow({ acc, groupId }: { acc: Account; groupId: string }) {
  const ctx = useCanvas();
  const st = useApp((s) => s.runtime.accounts[acc.id] ?? 'disconnected');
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
    <div className={`${cls} nodrag`}
      onClick={(e) => { e.stopPropagation(); select({ kind: 'node', id: acc.id }); }}
      onPointerDown={(e) => { if (ctx.editing && e.button === 0) ctx.startAccountDrag(acc.id, e); }}>
      <span className={`tdot${st === 'connected' ? '' : st === 'reconnecting' ? ' rec' : ' off'}`} />
      <Handle type="target" position={Position.Left} id={key} className="hit" isConnectableStart={false} />
      <div style={{ minWidth: 0 }}>
        <div className="an1">{acc.name}</div>
        <div className="an2">{acc.platform} · {acc.server}</div>
      </div>
      <div className="bal">{st === 'connected' ? money(acc.balance, acc.currency) : st === 'reconnecting' ? 'Reconnecting…' : 'Disconnected'}</div>
      {ctx.linkTargets && ctx.linkTargets.get(key)?.ok === false && <span className="hint-lbl bad" style={{ left: '100%', marginLeft: 10 }}>{(ctx.linkTargets.get(key) as { reason: string }).reason}</span>}
    </div>
  );
}

export const GroupNode = memo(({ data, selected }: NodeProps & { data: D }) => {
  const ctx = useCanvas();
  const g = ctx.cfg.groups.find((x) => x.id === data.id);
  const accounts = ctx.cfg.accounts.filter((a) => a.groupId === data.id);
  const runtime = useApp((s) => s.runtime.accounts);
  const edit = useApp((s) => s.edit);
  const update = useUpdateNodeInternals();
  const sig = accounts.map((a) => a.id).join(',') + (g?.collapsed ? 'c' : '');
  useEffect(() => { update(data.id); }, [sig, data.id, update]);
  if (!g) return null;
  const key = `g:${g.id}`;
  const connected = accounts.filter((a) => runtime[a.id] === 'connected').length;
  const plats = [...new Set(accounts.map((a) => a.platform))];
  const pct = accounts.length ? accounts.reduce((s, a) => s + (a.equity - a.balance), 0) / accounts.reduce((s, a) => s + a.balance, 0) * 100 : 0;
  let cls = `gn${selected ? ' sel' : ''}`;
  if (!selected && ctx.relatedKeys.has(key)) cls += ' rel';
  if (ctx.pendingNodes.has(g.id)) cls += ' pending';
  if (ctx.conflictNodes.has(g.id)) cls += ' conflict';
  const ad = ctx.accountDrag;
  if (ad) cls += ad.over === g.id ? ' tgt-over' : ad.valid.has(g.id) ? ' tgt-ok' : ' tgt-bad';
  const hdCls = ctx.linkTargets ? targetCls(key, ctx) : '';
  const lt = ctx.linkTargets?.get(key);
  return (
    <div className={cls} data-drop-group={g.id}>
      <div className={`hd ${hdCls}`} style={hdCls === 'tgt-ok' ? { borderRadius: 8 } : undefined}>
        <span className={`tdot big`} style={{ left: -22 }} />
        <Handle type="target" position={Position.Left} id={key} className="hit" isConnectableStart={false} style={{ left: -12, width: 'calc(100% + 12px)' }} />
        <div className="gic"><KindIcon kind="group" size={18} /></div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="gname">{g.name}</div>
          <div className="gsub">{connected}/{accounts.length} connected · {plats.length === 0 ? 'Unknown' : plats.join(' + ')}</div>
        </div>
        {accounts.length > 0 && <span className={`pill-tag ${pct >= 0 ? 'green' : 'red'}`}>{pct >= 0 ? '+' : ''}{pct.toFixed(2)} %</span>}
        <button className="icon-btn nodrag" style={{ width: 26, height: 26 }} onClick={(e) => { e.stopPropagation(); edit((d) => { const x = d.groups.find((y) => y.id === g.id)!; x.collapsed = !x.collapsed; }); }} title={g.collapsed ? 'Expand' : 'Collapse'}>
          <ChevronDown size={16} strokeWidth={1} style={{ transform: g.collapsed ? undefined : 'rotate(180deg)' }} />
        </button>
        {lt && !lt.ok && <span className="hint-lbl bad" style={{ left: '100%', marginLeft: 22 }}>{lt.reason}</span>}
        {lt && lt.ok && <span className="hint-lbl ok" style={{ left: '100%', marginLeft: 22 }}>Link group (includes future members)</span>}
      </div>
      {!g.collapsed && (
        <div className="rows">
          {accounts.map((a) => <AccountRow key={a.id} acc={a} groupId={g.id} />)}
          {accounts.length === 0 && <div className="empty-rows">{ctx.editing ? 'Drag accounts here' : 'No accounts'}</div>}
        </div>
      )}
      {g.collapsed && <div className="help" style={{ padding: '0 10px 2px' }}>{accounts.length} accounts hidden</div>}
      {ad?.over === g.id && <span className="hint-lbl ok" style={{ left: '100%', top: 20, marginLeft: 14 }}>Move here</span>}
      {ad && !ad.valid.has(g.id) && ad.over === g.id && <span className="hint-lbl bad" style={{ left: '100%', top: 20, marginLeft: 14 }}>Different platform</span>}
    </div>
  );
});

export const AccountNode = memo(({ data, selected }: NodeProps & { data: D }) => {
  const ctx = useCanvas();
  const acc = ctx.cfg.accounts.find((x) => x.id === data.id);
  const st = useApp((s) => s.runtime.accounts[data.id] ?? 'disconnected');
  if (!acc) return null;
  const key = `a:${acc.id}`;
  let cls = `sn${selected ? ' sel' : ''}`;
  if (!selected && ctx.relatedKeys.has(key)) cls += ' rel';
  cls += ' ' + targetCls(key, ctx);
  if (ctx.pendingNodes.has(acc.id)) cls += ' pending';
  if (ctx.accountDrag && ctx.accountDrag.accId !== acc.id) cls += ' dim';
  const lt = ctx.linkTargets?.get(key);
  return (
    <div className={cls}>
      <span className={`tdot${st === 'connected' ? '' : st === 'reconnecting' ? ' rec' : ' off'}`} />
      <Handle type="target" position={Position.Left} id={key} className="hit" isConnectableStart={false} />
      <div className="gic" style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--soft2)', display: 'grid', placeItems: 'center' }}><KindIcon kind="account" size={17} /></div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{acc.name}</div>
        <div style={{ fontSize: 11.5, color: 'var(--c-5e686d)' }}>{acc.platform} · {acc.server}</div>
      </div>
      <div className="bal" style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 500 }}>{st === 'connected' ? money(acc.balance, acc.currency) : st === 'reconnecting' ? 'Reconnecting…' : 'Disconnected'}</div>
      {lt && !lt.ok && <span className="hint-lbl bad" style={{ left: '100%', marginLeft: 12 }}>{lt.reason}</span>}
    </div>
  );
});

export const nodeTypes = { auto: AutomationNode, grp: GroupNode, account: AccountNode };
