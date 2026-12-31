import { market } from '../data/seed';
import type { Account, Automation, Config, Destination, Runtime, Ticket } from '../data/types';
import { accountsOf, autoState, splitKey, targetName } from './logic';
import { runs } from './rules';

/* Trade Station: volume of each account, reasons to skip one and requests to the broker (R105 to R121) */

export const mirror = (targetKey: string): Required<Destination> => ({ targetKey, mode: 'Mirror', factor: 1, base: 'Balance', capital: 100_000, rounding: 'Nearest' });
export const destOf = (a: Automation, key: string): Required<Destination> => ({ ...mirror(key), ...a.destinations?.find((d) => d.targetKey === key) });
export function setDest(a: Automation, d: Destination) {
  const rest = (a.destinations ?? []).filter((x) => x.targetKey !== d.targetKey);
  const i = (a.destinations ?? []).findIndex((x) => x.targetKey === d.targetKey);
  // Mirror as it was created leaves no trace, so going back to it is not a change
  if (d.mode === 'Mirror' && (d.rounding ?? 'Nearest') === 'Nearest') { a.destinations = rest; return; }
  a.destinations = i < 0 ? [...rest, d] : a.destinations!.map((x, n) => (n === i ? d : x));
}
export const modeText = (d: Destination) => (d.mode === 'Multiplier' ? `×${d.factor}` : d.mode);

const STEP = 0.01;
const r2 = (n: number) => Math.round(n * 100) / 100;
export const lots = (n: number) => `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} lots`;
export const price = (n: number, instrument: string) => { const d = market[instrument]?.digits ?? 2; return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };
export const parseNum = (v: string) => { const n = Number(v.replace(/,/g, '').trim()); return v.trim() && Number.isFinite(n) ? n : undefined; };

/** Volume in lots an account receives, or why it receives none (R107). */
export function volumeFor(d: Required<Destination>, acc: Account, base: number): { vol: number } | { skip: string } {
  const raw = d.mode === 'Multiplier' ? base * d.factor : d.mode === 'Proportional' ? (base * (d.base === 'Equity' ? acc.equity : acc.balance)) / d.capital : base;
  const n = Math.round((raw / STEP) * 1e6) / 1e6; // clears the floating point noise
  if (Number.isInteger(n) && n >= 1) return { vol: r2(n * STEP) };
  if (d.rounding === 'Skip') return { skip: 'volume needs rounding' };
  const k = d.rounding === 'Down' ? Math.floor(n) : d.rounding === 'Up' ? Math.ceil(n) : Math.max(1, Math.round(n));
  return k >= 1 ? { vol: r2(k * STEP) } : { skip: 'below 0.01 lots' };
}

/** Calendar that blocks this account now. Block new orders lets trades close; Block all trades does not. */
export function blockedBy(cfg: Config, rt: Runtime, accId: string, instrument: string, now: Date, closing: boolean): string | undefined {
  return cfg.automations.find((c) => c.kind === 'calendar' && autoState(cfg, rt, c.id) === 'enabled'
    && cfg.links.some((l) => l.source === c.id && accountsOf(cfg, l.target).some((x) => x.id === accId))
    && c.rules?.some((r) => r.enabled && runs(r, now, now).some((x) => x.end > now)
      && r.actions.some((x) => (x.kind === 'Block all trades' || (!closing && x.kind === 'Block new orders')) && (!x.symbols.length || x.symbols.includes(instrument)))))?.name;
}

export interface Row { acc: Account; symbol?: string; via: string; vol: number; skip?: string }
/** What each linked account would receive from an order (R110). */
export function orderRows(a: Automation, cfg: Config, rt: Runtime, instrument: string, base: number, now: Date): Row[] {
  return cfg.links.filter((l) => l.source === a.id).flatMap((l) => {
    const d = destOf(a, l.target); const via = splitKey(l.target)[0] === 'g' ? `via ${targetName(cfg, l.target)}` : 'Direct';
    return accountsOf(cfg, l.target).map((acc) => {
      const symbol = acc.linkedSymbols.find((x) => x.instrument === instrument)?.symbol;
      const v = volumeFor(d, acc, base);
      const cal = blockedBy(cfg, rt, acc.id, instrument, now, false);
      const skip = rt.accounts[acc.id] !== 'connected' ? 'disconnected' : !symbol ? 'symbol not linked' : cal ? `blocked by ${cal}` : 'skip' in v ? v.skip : undefined;
      return { acc, symbol, via, vol: 'vol' in v ? v.vol : 0, skip };
    });
  });
}

/** Stop loss and take profit on the right side of the price; the message says what to fix. */
export function sideError(side: 'Buy' | 'Sell', ref: number, sl?: number, tp?: number): string | undefined {
  const up = side === 'Buy';
  if (sl !== undefined && (up ? sl >= ref : sl <= ref)) return `Stop loss must be ${up ? 'below' : 'above'} the price for a ${side}`;
  if (tp !== undefined && (up ? tp <= ref : tp >= ref)) return `Take profit must be ${up ? 'above' : 'below'} the price for a ${side}`;
}
export function entryError(side: 'Buy' | 'Sell', type: string, entry: number, instrument: string): string | undefined {
  const m = market[instrument]; const below = (type === 'Limit') === (side === 'Buy');
  if (below ? entry >= m.ask : entry <= m.bid) return `Entry must be ${below ? 'below' : 'above'} the market for a ${side} ${type}`;
}

export const expiryText = (x: string) => {
  if (x === 'GTC') return 'GTC';
  if (x === 'Today') return 'Today 17:00';
  const d = new Date(x); return Number.isNaN(+d) ? x : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
};

export type Outcome = 'sending' | 'checking' | 'done' | 'failed';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Simulated broker: answers one request after another. It goes on even if nobody is looking. */
export async function broker(ids: string[], mode: 'ok' | 'reject' | 'silent', answer: (id: string, o: Outcome) => void) {
  await Promise.all(ids.map(async (id, i) => {
    await wait(700 + i * 450);
    if (i === 0 && mode === 'reject') return answer(id, 'failed');
    if (i === 0 && mode === 'silent') { answer(id, 'checking'); await wait(6000); }
    answer(id, 'done');
  }));
}
