import { useState } from 'react';
import { TriangleAlert, X } from 'lucide-react';
import { useApp } from '../store/app';
import { Modal } from '../ui/Modal';

export function DangerZone() {
  const s = useApp();
  const open = s.dzOpen;
  const [closeAll, setCloseAll] = useState(false);
  const [typed, setTyped] = useState('');
  const cfg = s.applied; const rt = s.runtime;
  const accs = cfg.accounts.filter((a) => s.applied.accounts.some((x) => x.id === a.id));
  const conn = accs.filter((a) => rt.accounts[a.id] !== 'disconnected');
  const bots = cfg.automations.filter((a) => a.kind === 'bot'); const run = bots.filter((b) => rt.automations[b.id] === 'running');
  const sigs = cfg.automations.filter((a) => a.kind === 'signal'); const sigOn = sigs.filter((b) => rt.automations[b.id] === 'enabled');
  const cals = cfg.automations.filter((a) => a.kind === 'calendar'); const calOn = cals.filter((b) => rt.automations[b.id] === 'enabled');
  const blk = (label: string, sub: string, n: number, btn: string, act: () => void) => (
    <div className="blk">
      <div><div className="l">{label}</div><div className="s"><span className={`dot ${n ? 'green' : 'gray'}`} />{sub}</div></div>
      <button className="btn danger sm" disabled={!n} onClick={act}>{btn}</button>
    </div>
  );
  const done = (title: string, detail: string) => s.toast({ tone: 'success', title, detail });
  return (
    <>
      {open && (
        <div className="dz-panel">
          <div className="row" style={{ fontWeight: 700, fontSize: 16, marginBottom: 14 }}><TriangleAlert size={18} strokeWidth={1.5} color="var(--red)" />Danger Zone</div>
          <div className="sec-title" style={{ marginBottom: 2 }}>Stop and disable</div>
          {blk('Accounts', `${conn.length} of ${accs.length} connected`, conn.length, 'Disconnect all', () => { conn.forEach((a) => s.setAccountStatus(a.id, 'disconnected')); done('All accounts disconnected', `${conn.length} accounts · retries cancelled · positions stay at the broker.`); })}
          {blk('Bots', `${run.length} of ${bots.length} running`, run.length, 'Stop all', () => { run.forEach((b) => s.setAutoState(b.id, 'stopped')); done('All bots stopped', `${run.length} bots · their trades stay at the broker.`); })}
          {blk('Signals', `${sigOn.length} of ${sigs.length} enabled`, sigOn.length, 'Disable all', () => { sigOn.forEach((b) => s.setAutoState(b.id, 'disabled')); done('All signals disabled', 'Queued sends were dropped.'); })}
          {blk('Calendars', `${calOn.length} of ${cals.length} enabled`, calOn.length, 'Disable all', () => { calOn.forEach((b) => s.setAutoState(b.id, 'disabled')); done('All calendars disabled', 'Their blocks were lifted; rules keep their own state.'); })}
          <div className="sec-title" style={{ marginTop: 16, marginBottom: 6 }}>Trades</div>
          <div className="s help row" style={{ marginBottom: 10 }}><span className="dot amber" />5 open positions · 2 pending orders · 6 accounts</div>
          <button className="btn solid-red" style={{ width: '100%' }} onClick={() => { setCloseAll(true); setTyped(''); }}>Close all</button>
        </div>
      )}
      <button className={`dz-btn${open ? ' open' : ''}`} onClick={() => s.setDzOpen(!open)} title="Danger Zone">
        {open ? <X size={18} strokeWidth={1.5} /> : <TriangleAlert size={19} strokeWidth={1.5} />}
      </button>
      {closeAll && (
        <Modal onClose={() => setCloseAll(false)}>
          <h3>Close all positions and orders?</h3>
          <p className="sub">Acts once on the applied configuration, on every connected account.{s.mode === 'edition' && ' Your unapplied draft is not affected.'}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
            <div className="cell" style={{ background: 'var(--soft2)', borderRadius: 8, padding: 12 }}><div className="help">Positions to close</div><div style={{ fontSize: 22, fontWeight: 700 }}>5</div></div>
            <div className="cell" style={{ background: 'var(--soft2)', borderRadius: 8, padding: 12 }}><div className="help">Orders to cancel</div><div style={{ fontSize: 22, fontWeight: 700 }}>2</div></div>
          </div>
          <div className="field"><label>Type CLOSE ALL to confirm</label><input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus placeholder="CLOSE ALL" /></div>
          <div className="actions">
            <button className="btn" onClick={() => setCloseAll(false)}>Cancel</button>
            <button className="btn solid-red" disabled={typed.trim().toUpperCase() !== 'CLOSE ALL'} onClick={() => {
              setCloseAll(false); s.setDzOpen(false);
              s.toast({ tone: 'warning', title: 'Close all · 6 of 7 accounts', lines: [
                { text: 'ftmo-01, ftmo-02, ftmo-03 · 3 positions closed' }, { text: 'live-main, live-swing · 2 closed, 2 orders cancelled' }, { text: 'solo-xau · nothing open' }, { text: 'live-scalp · skipped · disconnected', tone: 'error' } ] });
            }}>Close all</button>
          </div>
        </Modal>
      )}
    </>
  );
}
