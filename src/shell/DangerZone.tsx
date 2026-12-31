import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { TriangleAlert, X } from 'lucide-react';
import { useApp } from '../store/app';
import { accLabel } from '../store/logic';
import { KindIcon } from '../canvas/icons';
import { Modal } from '../ui/Modal';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const listen = (f: () => void) => { window.addEventListener('online', f); window.addEventListener('offline', f); return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); }; };
const useOffline = () => { const off = useSyncExternalStore(listen, () => !navigator.onLine); return useApp((s) => s.offline) || off; };

/** Closes every position and cancels every order on the connected accounts, whoever opened them and even if a calendar blocks (R60). */
function closeTrades(only?: string[]) {
  const s = useApp.getState();
  const accs = s.applied.accounts.filter((a) => !only || only.includes(a.id));
  const has = (id: string) => s.tickets.some((t) => t.accountId === id);
  const on = accs.filter((a) => s.runtime.accounts[a.id] === 'connected' && has(a.id));
  const failed = on.filter((a) => s.issues.some((x) => x.id === a.id && x.reason === 'permission'));
  const ok = on.filter((a) => !failed.includes(a));
  const hit = s.tickets.filter((t) => ok.some((a) => a.id === t.accountId));
  const nOrd = hit.filter((t) => t.pending).length;
  s.closeTickets(hit.map((t) => t.id));
  s.toast({
    tone: failed.length ? 'warning' : 'success',
    title: failed.length ? `Close all trades finished with ${plural(failed.length, 'error')}` : 'All trades closed',
    detail: hit.length ? `${plural(hit.length - nOrd, 'position')} closed and ${plural(nOrd, 'order')} cancelled in ${plural(ok.length, 'account')}.` : 'Nothing was closed.',
    lines: [
      ...failed.map((a) => ({ text: `${a.name} failed · no trading permission`, tone: 'error' as const })),
      ...accs.filter((a) => s.runtime.accounts[a.id] !== 'connected').map((a) => ({ text: `${a.name} skipped · ${accLabel[s.runtime.accounts[a.id] ?? 'disconnected'].toLowerCase()}` })),
    ],
    action: failed.length ? { label: `Retry ${failed.length === 1 ? failed[0].name : `${failed.length} accounts`}`, run: () => closeTrades(failed.map((a) => a.id)) } : undefined,
  });
}

type Ask = 'bots' | 'signals' | 'calendars' | 'accounts' | 'close';

export function DangerZone() {
  const s = useApp();
  const open = s.dzOpen;
  const offline = useOffline();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [typed, setTyped] = useState('');
  const rt = s.runtime;
  const on = (kind: string, st: string) => s.applied.automations.filter((a) => a.kind === kind && rt.automations[a.id] === st);
  const bots = on('bot', 'running'), sigs = on('signal', 'enabled'), cals = on('calendar', 'enabled');
  const conn = s.applied.accounts.filter((a) => rt.accounts[a.id] === 'connected');
  const live = s.tickets.filter((t) => conn.some((a) => a.id === t.accountId));
  const nOrd = live.filter((t) => t.pending).length; const nPos = live.length - nOrd;

  // Phone: the panel is a bottom sheet and the round buttons sit on top of it. Landscape: a side panel, with the button beside it.
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panel.current; if (!open || !el) return;
    const root = document.documentElement.style;
    const ro = new ResizeObserver(() => {
      root.setProperty('--dz-h', el.closest('.bp-phone') ? `${el.offsetHeight}px` : '0px');
      root.setProperty('--dz-w', el.closest('.bp-land') ? `${el.offsetWidth}px` : '0px');
    });
    ro.observe(el);
    return () => { ro.disconnect(); root.setProperty('--dz-h', '0px'); root.setProperty('--dz-w', '0px'); };
  }, [open]);

  // A click anywhere outside closes the panel and still does its own work. Its confirmations and the notices do not count as outside.
  // On click, not on press: on a phone the round buttons drop when the panel closes, and a press would miss them.
  const setOpen = s.setDzOpen;
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (!(e.target as Element).closest?.('.dz-panel, .dz-btn, .scrim, .toasts')) setOpen(false); };
    window.addEventListener('click', out, true);
    return () => window.removeEventListener('click', out, true);
  }, [open, setOpen]);

  const rows = [
    { id: 'bots', kind: 'bot', label: 'Bots', n: bots.length, state: 'running', btn: 'Stop all', q: 'Stop all bots?', done: 'All bots stopped',
      why: `${plural(bots.length, 'running bot')} will stop. Open trades stay open.`, run: () => bots.forEach((b) => s.setAutoState(b.id, 'stopped')) },
    { id: 'signals', kind: 'signal', label: 'Signals', n: sigs.length, state: 'enabled', btn: 'Disable all', q: 'Disable all signals?', done: 'All signals disabled',
      why: `${plural(sigs.length, 'enabled signal')} will stop sending orders. Open trades stay open.`, run: () => sigs.forEach((b) => s.setAutoState(b.id, 'disabled')) },
    { id: 'calendars', kind: 'calendar', label: 'Calendars', n: cals.length, state: 'enabled', btn: 'Disable all', q: 'Disable all calendars?', done: 'All calendars disabled',
      why: `${plural(cals.length, 'enabled calendar')} will be disabled and ${cals.length === 1 ? 'its' : 'their'} restrictions will stop applying.`, run: () => cals.forEach((b) => s.setAutoState(b.id, 'disabled')) },
    { id: 'accounts', kind: 'account', label: 'Accounts', n: conn.length, state: 'connected', btn: 'Disconnect all', q: 'Disconnect all accounts?', done: 'All accounts disconnected',
      why: `${plural(conn.length, 'connected account')} will disconnect from Cuetick. Open trades stay open.`,
      // also the ones still trying to connect
      run: () => s.applied.accounts.filter((a) => rt.accounts[a.id] && rt.accounts[a.id] !== 'disconnected').forEach((a) => s.setAccountStatus(a.id, 'disconnected')) },
  ] as const;
  const act = rows.find((r) => r.id === ask);
  const canClose = typed === 'CLOSE ALL' && !offline && live.length > 0;
  const close = () => setAsk(null);
  return (
    <>
      {open && (
        <div className="dz-panel" ref={panel} role="dialog" aria-label="Danger Zone">
          <div className="dz-hd">
            <div className="ti"><TriangleAlert size={20} strokeWidth={1.25} color="var(--red)" /><b>Danger Zone</b><span>Global</span></div>
            {offline && <div className="off">Offline · Last known values</div>}
          </div>
          <div className="dz-rows">
            {rows.map((r) => (
              <div className="blk" key={r.id}>
                <KindIcon kind={r.kind} size={20} />
                <div className="tx"><div className="l">{r.label}</div><div className="s">{r.n} {r.state}</div></div>
                <button className="btn" disabled={!r.n} onClick={() => setAsk(r.id)}>{r.btn}</button>
              </div>
            ))}
          </div>
          <div className="dz-close">
            <div className="l">{plural(nPos, 'open position')} · {plural(nOrd, 'pending order')}</div>
            <button className="btn solid-red" disabled={!live.length || offline} onClick={() => { setTyped(''); setAsk('close'); }}>Close all trades</button>
          </div>
        </div>
      )}
      <button className={`dz-btn${open ? ' open' : ''}`} onClick={() => s.setDzOpen(!open)} title="Danger Zone" aria-label={open ? 'Close Danger Zone' : 'Danger Zone'} aria-expanded={open}>
        {open ? <X size={18} strokeWidth={1.5} /> : <TriangleAlert size={19} strokeWidth={1.5} />}
      </button>
      {act && (
        <Modal onClose={close} width={400} className="dz-modal">
          <h3>{act.q}</h3>
          <p className="sub">{act.why}</p>
          <div className="actions">
            <button className="btn" onClick={close}>Cancel</button>
            <button className="btn dark" autoFocus disabled={!act.n} onClick={() => { act.run(); close(); s.toast({ tone: 'success', title: act.done }); }}>{act.btn}</button>
          </div>
        </Modal>
      )}
      {ask === 'close' && (
        <Modal onClose={close} width={440} className="dz-modal close">
          <form onSubmit={(e) => { e.preventDefault(); if (canClose) { close(); closeTrades(); } }}>
            <h3>Close all trades?</h3>
            <div className="sum"><div>Positions to close<b>{nPos}</b></div><div>Orders to cancel<b>{nOrd}</b></div></div>
            <p className="note">Includes external trades in all connected accounts. Bots and signals may keep sending orders.</p>
            <label htmlFor="dz-typed">Type CLOSE ALL to confirm</label>
            <input id="dz-typed" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            <div className="actions">
              <button type="button" className="btn" onClick={close}>Cancel</button>
              <button className="btn solid-red" disabled={!canClose}>Close all</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
