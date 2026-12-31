import { useApp } from '../store/app';
import { autoState, kindLabel } from '../store/logic';
import { Modal } from '../ui/Modal';

/** Bots and Signals work on one platform, so they stop before their group changes members (R06). `to` is the group that changes, or null when the account leaves it. */
export function StopFirst({ verb, ids, name, to, onClose, onConfirm }: { verb: 'add' | 'move'; ids: string[]; name: string; to: string | null; onClose: () => void; onConfirm: () => void }) {
  const s = useApp();
  const autos = ids.map((id) => s.draft.automations.find((x) => x.id === id)!).filter(Boolean);
  const group = s.draft.groups.find((g) => g.id === to)?.name;
  const one = autos.length === 1;
  return (
    <Modal onClose={onClose} width={500} className="pk">
      <h3>Stop automations before {verb === 'add' ? 'adding' : 'moving'}</h3>
      <p className="tx sf">{name} {group ? `joins ${group}` : 'leaves its group'}. {one ? `${autos[0].name} runs on ${verb === 'add' ? 'this group' : 'a group that changes'} and is single-platform, so it must stop` : `These automations run on ${verb === 'add' ? 'this group' : 'the groups that change'} and are single-platform, so they must stop`} before the group changes members.</p>
      <div className="pk-list">
        <span className="sf-t">Stop first · Single-platform</span>
        {autos.map((a) => { const st = autoState(s.draft, s.runtime, a.id); return <div key={a.id} className="pk-row plc"><i className="dotg" /><b>{a.name}</b><span>{kindLabel[a.kind]} · {a.platform} · {st[0].toUpperCase() + st.slice(1)} · group link</span></div>; })}
      </div>
      <div className="actions"><button className="btn plain" onClick={onClose}>Cancel</button><button className="btn solid-red" onClick={onConfirm}>Stop and {verb}</button></div>
    </Modal>
  );
}
