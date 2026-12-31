import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { useApp } from '../store/app';
import type { Account } from '../data/types';
import { brokerSymbols, productOf, sameInstrument } from '../data/broker';
import { Modal } from '../ui/Modal';

/** Links an instrument of the workspace, or a new one, with the broker's symbol (R94 to R96). Everything waits for Apply. */
export function LinkSymbol({ a, onClose }: { a: Account; onClose: () => void }) {
  const s = useApp();
  const list = s.draft.instruments;
  const linked = (x: string) => a.linkedSymbols.find((l) => l.instrument === x);
  const first = () => list.find((x) => !linked(x)) ?? list[0] ?? '';
  const [isNew, setNew] = useState(!list.length);
  const [picked, setPicked] = useState(first);
  const [typed, setTyped] = useState('');
  const [symbol, setSymbol] = useState('');
  const [gone, setGone] = useState(false);

  const inst = isNew ? typed.trim().toUpperCase() : picked;
  const same = isNew && inst ? list.find((x) => sameInstrument(x, inst)) : undefined;
  const already = !isNew && linked(picked);
  const sym = brokerSymbols(a).find((x) => x.symbol === symbol);
  const product = productOf(inst);
  const used = symbol ? a.linkedSymbols.find((l) => l.symbol === symbol) : undefined;
  const symError = already || same || !inst || !sym ? undefined
    : product && product !== sym.product ? `${symbol} is ${sym.product}, a different product. Choose a symbol for ${inst}.`
    : used ? `${symbol} is already linked to ${used.instrument} on this account.` : undefined;
  const ok = !!inst && !same && !already && !!sym && !symError;
  const save = () => {
    if (!ok) return;
    s.edit((d) => { if (isNew) d.instruments.push(inst); d.accounts.find((x) => x.id === a.id)!.linkedSymbols.push({ instrument: inst, symbol }); });
    onClose();
  };
  if (gone) return <DeleteInstrument name={picked} onBack={() => setGone(false)} onDone={() => {
    s.edit((d) => { d.instruments = d.instruments.filter((x) => x !== picked); });
    const left = list.filter((x) => x !== picked);
    setPicked(left.find((x) => !linked(x)) ?? left[0] ?? ''); setSymbol(''); setNew(!left.length); setGone(false);
  }} />;
  return (
    <Modal onClose={onClose} width={560} className="pk">
      <div className="ls-hd"><div><h3>Link symbol</h3><p className="sub">{a.name} · {a.platform}</p></div><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={16} strokeWidth={1} /></button></div>
      <form className="aa-body" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="field">
          <div className="ls-lb"><label htmlFor="ls-i">Instrument</label><div className="seg"><button type="button" className={isNew ? '' : 'on'} aria-pressed={!isNew} disabled={!list.length} onClick={() => setNew(false)}>Existing</button><button type="button" className={isNew ? 'on' : ''} aria-pressed={isNew} onClick={() => setNew(true)}>New</button></div></div>
          {isNew ? <input key="new" id="ls-i" className={`input filled${same ? ' error' : ''}`} value={typed} placeholder="GBP/JPY" autoComplete="off" autoFocus aria-invalid={!!same} onChange={(e) => setTyped(e.target.value)} />
            : <div className="ls-in"><select id="ls-i" className="input filled" value={picked} onChange={(e) => setPicked(e.target.value)}>{list.map((x) => <option key={x}>{x}</option>)}</select><button type="button" className="icon-btn" title="Delete instrument" aria-label={`Delete ${picked}`} onClick={() => setGone(true)}><Trash2 size={16} strokeWidth={1} /></button></div>}
          {same ? <span className="err">{same} already exists. Choose it in Existing.</span> : isNew ? <span className="help">Shared across the workspace.</span> : already && <span className="help">Already linked to {already.symbol} on this account.</span>}
        </div>
        <div className="field"><label htmlFor="ls-s">Broker symbol</label>
          <select id="ls-s" className={`input filled${symError ? ' error' : ''}${symbol ? '' : ' ph'}`} value={symbol} aria-invalid={!!symError} onChange={(e) => setSymbol(e.target.value)}><option value="" disabled>Choose a symbol</option>{brokerSymbols(a).map((x) => <option key={x.symbol}>{x.symbol}</option>)}</select>
          {symError && <span className="err">{symError}</span>}
        </div>
        <div className="actions"><button type="button" className="btn plain" onClick={onClose}>Cancel</button><button className="btn dark" disabled={!ok}>{isNew ? 'Create & link' : 'Link'}</button></div>
      </form>
    </Modal>
  );
}

function DeleteInstrument({ name, onBack, onDone }: { name: string; onBack: () => void; onDone: () => void }) {
  const d = useApp((s) => s.draft);
  const refs = [
    ...d.accounts.filter((a) => a.linkedSymbols.some((l) => l.instrument === name)).map((a) => ({ id: a.id, n: a.name, k: 'Account' })),
    ...d.automations.flatMap((c) => (c.rules ?? []).filter((r) => r.actions.some((x) => x.symbols.includes(name))).map((r) => ({ id: c.id + r.id, n: `${c.name} · ${r.name}`, k: 'Calendar rule' }))),
  ];
  return refs.length ? (
    <Modal onClose={onBack} width={560} className="pk">
      <h3>{name} is in use</h3><p className="sub">Link symbol</p>
      <p className="tx">Remove these references before deleting the instrument.</p>
      <div className="pk-list">{refs.map((r) => <div key={r.id} className="pk-row plc"><b>{r.n}</b><span>{r.k}</span></div>)}</div>
      <div className="actions"><button className="btn dark" autoFocus onClick={onBack}>Back</button></div>
    </Modal>
  ) : (
    <Modal onClose={onBack} width={560} className="pk">
      <h3>Delete {name}?</h3><p className="sub">Link symbol</p>
      <p className="tx">This instrument will be deleted from the entire workspace when you click Apply.</p>
      <div className="actions"><button className="btn plain" autoFocus onClick={onBack}>Cancel</button><button className="btn danger" onClick={onDone}>Delete</button></div>
    </Modal>
  );
}
