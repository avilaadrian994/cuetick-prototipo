import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useApp } from '../store/app';
import { accountsOf, floating, kindLabel, reachedAccounts, signedMoney, uid } from '../store/logic';
import { market } from '../data/seed';
import type { Automation, Config, Ticket } from '../data/types';
import { Sec } from './Inspector';
import { Modal } from '../ui/Modal';

const num = (v: string) => Number(v.replace(/,/g, '')) || undefined;

export function StationAction({ a, cfg, enabled }: { a: Automation; cfg: Config; enabled: boolean }) {
  const s = useApp();
  const [tab, setTab] = useState<'new' | 'open'>('new');
  const [inst, setInst] = useState('XAU/USD');
  const [vol, setVol] = useState('0.50');
  const [type, setType] = useState<'Market' | 'Limit' | 'Stop' | 'Stop Limit'>('Market');
  const [sl, setSl] = useState(''); const [tp, setTp] = useState('');
  const [entry, setEntry] = useState('2,650.00'); const [limit, setLimit] = useState('2,652.00'); const [exp, setExp] = useState('GTC');
  const [sending, setSending] = useState<null | 'Buy' | 'Sell'>(null);
  const [review, setReview] = useState<null | 'Buy' | 'Sell'>(null);
  const accs = reachedAccounts(cfg, a.id);
  // open trades of the linked accounts that are connected, whatever opened them (R112)
  const tickets = s.tickets.filter((t) => accs.some((x) => x.id === t.accountId) && s.runtime.accounts[t.accountId] === 'connected');
  const positions = tickets.filter((t) => !t.pending); const orders = tickets.filter((t) => t.pending);
  const accName = (t: Ticket) => cfg.accounts.find((x) => x.id === t.accountId)!.name;
  const from = (t: Ticket) => (t.origin === 'external' ? 'External' : t.originName ?? kindLabel[t.origin]);
  const quote = market[inst];
  const links = cfg.links.filter((l) => l.source === a.id);
  const volFor = (accId: string) => {
    const l = links.find((x) => accountsOf(cfg, x.target).some((y) => y.id === accId));
    const d = a.destinations?.find((x) => x.targetKey === l?.target);
    const base = Number(vol) || 0;
    const acc = cfg.accounts.find((x) => x.id === accId)!;
    if (d?.mode === 'Multiplier') return base * d.factor;
    if (d?.mode === 'Proportional') return Math.round((base * acc.balance) / 100000 * 100) / 100;
    return base;
  };
  const skipReason = (accId: string) => {
    const acc = cfg.accounts.find((x) => x.id === accId)!;
    if (s.runtime.accounts[accId] !== 'connected') return 'Disconnected';
    if (!acc.linkedSymbols.some((x) => x.instrument === inst)) return `No symbol linked for ${inst}`;
    return null;
  };
  const send = async (side: 'Buy' | 'Sell') => {
    setReview(null);
    setSending(side);
    await new Promise((r) => setTimeout(r, 1100));
    setSending(null);
    const lines = accs.map((x) => { const why = skipReason(x.id); return why ? { text: `${x.name} · skipped · ${why}`, tone: 'error' as const } : { text: `${x.name} · ${side} ${volFor(x.id).toFixed(2)} ${a.unit === 'Contracts' ? 'contracts' : 'lots'} · ${type === 'Market' ? 'filled' : 'placed'}` }; });
    const ok = lines.filter((l) => !l.tone).length;
    s.toast({ tone: ok === accs.length ? 'success' : ok === 0 ? 'error' : 'warning', title: `${side} ${inst} · ${ok} of ${accs.length} accounts`, lines });
    const op = uid('op');
    s.addTickets(accs.filter((x) => !skipReason(x.id)).map((x) => ({
      op, accountId: x.id, instrument: inst, symbol: x.linkedSymbols.find((y) => y.instrument === inst)!.symbol, side, volume: volFor(x.id),
      entry: type === 'Market' ? (side === 'Buy' ? quote.ask : quote.bid) : num(entry) ?? quote.bid, sl: num(sl), tp: num(tp), origin: 'station' as const, originName: a.name,
      ...(type === 'Market' ? {} : { pending: { type, limit: type === 'Stop Limit' ? num(limit) : undefined, expiry: exp } }),
    })));
  };
  const go = (side: 'Buy' | 'Sell') => (a.confirmBeforeSubmit ? setReview(side) : send(side));

  if (!enabled) return (
    <Sec title="New order"><p className="help">The station is disabled. Enable it above to send orders. Positions already at the broker keep running.</p></Sec>
  );
  return (
    <>
      <div className="seg full" style={{ marginTop: 18 }}>
        <button className={tab === 'new' ? 'on' : ''} onClick={() => setTab('new')}>New order</button>
        <button className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>Open trades · {tickets.length}</button>
      </div>
      {tab === 'new' ? (
        <>
          <Sec title="Order" first>
            <div className="row" style={{ gap: 10 }}>
              <div className="field" style={{ flex: 1.2 }}><label>Instrument</label><select className="input filled" value={inst} onChange={(e) => setInst(e.target.value)}>{['XAU/USD', 'EUR/USD', 'GBP/USD', 'NAS100'].map((x) => <option key={x}>{x}</option>)}</select></div>
              <div className="field" style={{ flex: 1 }}><label>Volume ({a.unit === 'Contracts' ? 'contracts' : 'lots'})</label><input className="input filled" value={vol} onChange={(e) => setVol(e.target.value)} /></div>
            </div>
            <div className="field"><label>Order type</label><div className="seg full">{(['Market', 'Limit', 'Stop', 'Stop Limit'] as const).map((t) => <button key={t} className={type === t ? 'on' : ''} style={{ padding: '0 4px', fontSize: 12, whiteSpace: 'nowrap' }} onClick={() => setType(t)}>{t}</button>)}</div></div>
            {type !== 'Market' && (
              <div className="row" style={{ gap: 10 }}>
                <div className="field" style={{ flex: 1 }}><label>Entry price</label><input className="input filled" value={entry} onChange={(e) => setEntry(e.target.value)} /></div>
                {type === 'Stop Limit' && <div className="field" style={{ flex: 1 }}><label>Limit price</label><input className="input filled" value={limit} onChange={(e) => setLimit(e.target.value)} /></div>}
                <div className="field" style={{ flex: 1 }}><label>Expiration</label><select className="input filled" value={exp} onChange={(e) => setExp(e.target.value)}><option>GTC</option><option>Today</option><option>Specified</option></select></div>
              </div>
            )}
            <div className="row" style={{ gap: 10 }}>
              <div className="field" style={{ flex: 1 }}><label>Stop Loss</label><input className="input filled" placeholder="Optional" value={sl} onChange={(e) => setSl(e.target.value)} /></div>
              <div className="field" style={{ flex: 1 }}><label>Take Profit</label><input className="input filled" placeholder="Optional" value={tp} onChange={(e) => setTp(e.target.value)} /></div>
            </div>
            <div className="kv" style={{ background: 'var(--soft2)', borderRadius: 8, padding: '8px 10px' }}><span style={{ fontSize: 12 }}>Reference<br />{accs[0]?.name ?? '-'}</span><span style={{ fontSize: 12 }}>Bid {quote.bid.toLocaleString('en-US', { minimumFractionDigits: quote.digits })}<br />Ask {quote.ask.toLocaleString('en-US', { minimumFractionDigits: quote.digits })}</span></div>
          </Sec>
          <Sec title={`Volume per account · ${accs.filter((x) => !skipReason(x.id)).length} of ${accs.length}`}>
            {accs.map((x) => { const why = skipReason(x.id); return (
              <div key={x.id} className="kv"><span className="row"><span className={`dot ${why ? 'gray' : 'green'}`} />{x.name}</span><span style={why ? { color: 'var(--red-d)', fontWeight: 400, fontSize: 12 } : undefined}>{why ?? volFor(x.id).toFixed(2)}</span></div>); })}
            {!accs.length && <p className="help">No destinations. Link the station in Edition.</p>}
          </Sec>
          <div className="row" style={{ gap: 8, marginTop: 16 }}>
            <button className="btn" style={{ flex: 1, height: 40, background: 'var(--c-e8f3fb)', borderColor: 'var(--c-bfd9ec)', color: 'var(--c-1d5e8c)' }} disabled={!!sending || !accs.length || !(Number(vol) > 0)} onClick={() => go('Buy')}>{sending === 'Buy' ? <Loader2 size={14} className="spin" /> : null}Buy</button>
            <button className="btn" style={{ flex: 1, height: 40, background: 'var(--c-ffffff)', borderColor: 'var(--c-d7dcdf)', color: 'var(--c-0f1214)' }} disabled={!!sending || !accs.length || !(Number(vol) > 0)} onClick={() => go('Sell')}>{sending === 'Sell' ? <Loader2 size={14} className="spin" /> : null}Sell</button>
          </div>
        </>
      ) : (<>
        <Sec title={`Positions · ${positions.length}`} first>
          {positions.map((p) => { const pnl = floating(p); return (
            <div key={p.id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginBottom: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                <span className="row"><span className={p.side === 'Buy' ? 'tag-buy' : 'tag-sell'}>{p.side}</span><b style={{ fontWeight: 500 }}>{p.symbol}</b> {p.volume.toFixed(2)}</span>
                <span className={pnl > 0 ? 'pos' : pnl < 0 ? 'neg' : undefined} style={{ fontWeight: 500 }}>{signedMoney(pnl)}</span>
              </div>
              <div className="help" style={{ margin: '4px 0 8px' }}>{accName(p)} · {from(p)} · open {p.entry}</div>
              <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                <button className="btn sm" onClick={() => s.toast({ tone: 'success', title: 'Stop Loss moved to entry', detail: `${accName(p)} · ${p.symbol}` })}>Break even</button>
                <button className="btn sm" onClick={() => { s.closeTickets([p.id], 0.5); s.toast({ tone: 'success', title: 'Closed 50 %', detail: `${accName(p)} · ${p.symbol}` }); }}>Partial close 50 %</button>
                <button className="btn sm danger" onClick={() => { s.closeTickets([p.id]); s.toast({ tone: 'success', title: 'Position closed', detail: `${accName(p)} · ${p.symbol} · ${signedMoney(pnl)} USD` }); }}>Close</button>
              </div>
            </div>); })}
          {!positions.length && <p className="help">No open positions from this station's destinations.</p>}
        </Sec>
        {orders.length > 0 && <Sec title={`Pending · ${orders.length}`}>
          {orders.map((p) => (
            <div key={p.id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginBottom: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                <span className="row"><span className={p.side === 'Buy' ? 'tag-buy' : 'tag-sell'}>{p.side}</span><b style={{ fontWeight: 500 }}>{p.symbol}</b> {p.volume.toFixed(2)}</span>
                <span>{p.pending!.type} {p.entry}</span>
              </div>
              <div className="help" style={{ margin: '4px 0 8px' }}>{accName(p)} · {from(p)} · {p.pending!.expiry}</div>
              <button className="btn sm danger" onClick={() => { s.closeTickets([p.id]); s.toast({ tone: 'success', title: 'Order cancelled', detail: `${accName(p)} · ${p.symbol}` }); }}>Cancel order</button>
            </div>
          ))}
        </Sec>}
      </>)}
      {review && (
        <Modal onClose={() => setReview(null)}>
          <h3>Review order</h3>
          <p className="sub">{review} {inst} · {type} · base {vol} {a.unit === 'Contracts' ? 'contracts' : 'lots'}{sl && ` · SL ${sl}`}{tp && ` · TP ${tp}`}</p>
          {accs.map((x) => { const why = skipReason(x.id); return <div key={x.id} className="kv"><span>{x.name}</span><span style={why ? { color: 'var(--red-d)' } : undefined}>{why ?? volFor(x.id).toFixed(2)}</span></div>; })}
          <div className="actions"><button className="btn" onClick={() => setReview(null)}>Cancel</button><button className="btn dark" onClick={() => send(review)}>Send {review}</button></div>
        </Modal>
      )}
    </>
  );
}
