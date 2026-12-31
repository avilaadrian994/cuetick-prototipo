import type { Config, Issue, Package, Param, Runtime, Ticket, XY } from './types';

const nextDay = (day: string) => { const x = new Date(); while (x.toLocaleDateString('en-US', { weekday: 'short' }) !== day) x.setDate(x.getDate() + 1); return [x.getFullYear(), x.getMonth() + 1, x.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };

export const seedConfig: Config = {
  instruments: ['XAU/USD', 'EUR/USD', 'GBP/USD', 'NAS100', 'US30'],
  groups: [
    { id: 'g-ftmo', name: 'Funded · FTMO' },
    { id: 'g-ic', name: 'Live · IC Markets' },
  ],
  accounts: [
    { id: 'ftmo-01', name: 'ftmo-01', platform: 'MT5', server: 'FTMO-Server3', login: '5102231', path: 'C:/MT5/ftmo-01/terminal64.exe', balance: 100000, equity: 100410, currency: 'USD', dayPnl: 320, groupId: 'g-ftmo', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD' }, { instrument: 'EUR/USD', symbol: 'EURUSD' }] },
    { id: 'ftmo-02', name: 'ftmo-02', platform: 'MT5', server: 'FTMO-Server3', login: '5102232', path: 'C:/MT5/ftmo-02/terminal64.exe', balance: 100000, equity: 99820, currency: 'USD', dayPnl: -90, groupId: 'g-ftmo', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD' }] },
    { id: 'ftmo-03', name: 'ftmo-03', platform: 'MT5', server: 'FTMO-Server3', login: '5102233', path: 'C:/MT5/ftmo-03/terminal64.exe', balance: 100000, equity: 100150, currency: 'USD', dayPnl: 180, groupId: 'g-ftmo', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD' }] },
    { id: 'live-main', name: 'live-main', platform: 'MT5', server: 'ICMarkets-Live08', login: '8812001', path: 'C:/MT5/live-main/terminal64.exe', balance: 100000, equity: 101240, currency: 'USD', dayPnl: 240, groupId: 'g-ic', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD.a' }, { instrument: 'EUR/USD', symbol: 'EURUSD.a' }] },
    { id: 'live-swing', name: 'live-swing', platform: 'MT5', server: 'ICMarkets-Live08', login: '8812002', path: 'C:/MT5/live-swing/terminal64.exe', balance: 50000, equity: 50320, currency: 'USD', groupId: 'g-ic', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD.a' }] },
    { id: 'live-scalp', name: 'live-scalp', platform: 'MT5', server: 'ICMarkets-Live08', login: '8812003', path: 'C:/MT5/live-scalp/terminal64.exe', balance: 30000, equity: 30000, currency: 'USD', groupId: 'g-ic', linkedSymbols: [] },
    { id: 'solo-xau', name: 'solo-xau', platform: 'MT5', server: 'Pepperstone-Edge02', login: '3340021', path: 'C:/MT5/solo-xau/terminal64.exe', balance: 25000, equity: 25110, currency: 'USD', groupId: null, linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD' }] },
    { id: 'oanda-01', name: 'oanda-01', platform: 'OANDA', server: 'v20-Practice', login: '101-004-221', path: '', balance: 10000, equity: 10000, currency: 'USD', groupId: null, linkedSymbols: [] },
  ],
  automations: [
    { id: 'cal-news', kind: 'calendar', name: 'High-impact news', color: 0, rules: [
      { id: 'r-nfp', name: 'NFP', enabled: true, timing: 'event', days: [], date: nextDay('Fri'), start: '14:30:00', end: '', before: 900, after: 900, actions: [{ kind: 'Block new orders', symbols: [] }] },
      { id: 'r-fomc', name: 'FOMC', enabled: true, timing: 'range', weekly: true, days: ['Wed'], start: '19:45:00', end: '20:30:00', actions: [{ kind: 'Block all trades', symbols: [] }] },
      { id: 'r-cpi', name: 'CPI', enabled: false, timing: 'event', days: [], date: nextDay('Tue'), start: '14:30:00', end: '', before: 900, after: 900, actions: [{ kind: 'Flatten', symbols: ['XAU/USD', 'NAS100'] }, { kind: 'Block all trades', symbols: [] }] },
    ] },
    { id: 'cal-ses', kind: 'calendar', name: 'Market sessions', color: 1, rules: [
      { id: 'r-lon', name: 'London open', enabled: true, timing: 'range', weekly: true, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], start: '09:00:00', end: '10:00:00', actions: [{ kind: 'Block new orders', symbols: [] }] },
      { id: 'r-fix', name: 'London fix', enabled: true, timing: 'range', weekly: true, days: ['Thu', 'Fri'], start: '14:15:00', end: '14:45:00', actions: [{ kind: 'Block new orders', symbols: [] }] },
      { id: 'r-us', name: 'US open', enabled: true, timing: 'range', weekly: true, days: ['Thu'], start: '14:15:00', end: '15:00:00', actions: [{ kind: 'Block new orders', symbols: ['NAS100'] }] },
      { id: 'r-end', name: 'Day close', enabled: true, timing: 'range', weekly: true, days: ['Mon', 'Tue', 'Wed', 'Thu'], start: '21:00:00', end: '21:15:00', actions: [{ kind: 'Flatten', symbols: [] }] },
    ] },
    { id: 'bot-xau', kind: 'bot', name: 'XAU Replicator', platform: 'MT5', pkg: 'XAU Replicator', version: '1.4.0', executionMode: 'Live', tradeManagement: 'Own trades', params: { lotSize: 0.5, maxOpen: 3 } },
    { id: 'ts-ny', kind: 'station', name: 'Buy at NY open', confirmBeforeSubmit: false, destinations: [] },
    { id: 'bot-swing', kind: 'bot', name: 'Swing Bot', platform: 'MT5', pkg: 'XAU Replicator', version: '1.3.2', executionMode: 'Dry Run', tradeManagement: 'Own trades', params: { lotSize: 0.2, maxOpen: 5 } },
    { id: 'sig-tv', kind: 'signal', name: 'TradingView alerts', sign: '', timeout: 2 },
  ],
  links: [
    { id: 'l1', source: 'cal-news', target: 'g:g-ftmo' },
    { id: 'l2', source: 'cal-news', target: 'a:live-main' },
    { id: 'l3', source: 'bot-xau', target: 'g:g-ftmo' },
    { id: 'l4', source: 'bot-xau', target: 'a:live-main' },
    { id: 'l5', source: 'bot-xau', target: 'a:live-scalp' },
    { id: 'l10', source: 'ts-ny', target: 'g:g-ic' },
    { id: 'l6', source: 'ts-ny', target: 'a:solo-xau' },
    { id: 'l7', source: 'bot-swing', target: 'a:live-swing' },
    { id: 'l8', source: 'sig-tv', target: 'g:g-ic' },
    { id: 'l9', source: 'cal-ses', target: 'g:g-ic' },
  ],
};

export const seedRuntime: Runtime = {
  accounts: { 'ftmo-01': 'connected', 'ftmo-02': 'connected', 'ftmo-03': 'connected', 'live-main': 'connected', 'live-swing': 'connected', 'live-scalp': 'disconnected', 'solo-xau': 'connected', 'oanda-01': 'connected' },
  automations: { 'cal-news': 'enabled', 'cal-ses': 'enabled', 'bot-xau': 'running', 'ts-ny': 'enabled', 'bot-swing': 'running', 'sig-tv': 'enabled' },
};

const MIN = 60_000;
/** One mild issue from the start: the account is connected and only its trading is refused. */
export const seedIssues = (): Issue[] => [{ id: 'ftmo-03', reason: 'permission', at: Date.now() - 18 * MIN }];
/** The four reasons at once, as drawn in story 4110. */
export const sampleIssues = (): Issue[] => [
  { id: 'bot-xau', reason: 'stop', at: Date.now() - 2 * MIN },
  { id: 'live-swing', reason: 'reconnecting', at: Date.now() - 4 * MIN },
  ...seedIssues(),
  { id: 'solo-xau', reason: 'credentials', at: Date.now() - 60 * MIN },
];

export const seedLayout: Record<string, XY> = {
  'cal-news': { x: 0, y: 0 },
  'bot-xau': { x: 0, y: 150 },
  'ts-ny': { x: 0, y: 300 },
  'bot-swing': { x: 0, y: 450 },
  'sig-tv': { x: 0, y: 600 },
  'cal-ses': { x: 0, y: 750 },
  'g-ftmo': { x: 540, y: 20 },
  'g-ic': { x: 540, y: 350 },
  'solo-xau': { x: 540, y: 680 },
  'oanda-01': { x: 540, y: 790 },
};

const lot: Param = { key: 'lotSize', label: 'Lot size', type: 'number', def: 0.1, min: 0.01, step: 2 };
const maxOpen: Param = { key: 'maxOpen', label: 'Max open trades', type: 'int', def: 3, min: 1, max: 10 };
const more: Param[] = [
  { key: 'symbols', label: 'Symbols', type: 'enum', def: 'XAU/USD, XAG/USD', options: ['XAU/USD, XAG/USD', 'XAU/USD', 'XAG/USD'] },
  { key: 'session', label: 'Session', type: 'enum', def: 'London + New York', options: ['London + New York', 'London', 'New York', 'All day'] },
  { key: 'trailing', label: 'Use trailing stop', type: 'bool', def: false },
];
const pk = (name: string, version: string, at: number, params: Param[], unsupported?: string): Package => ({ name, version, platform: 'MT5', runtime: 'Python 3.12', at, params, unsupported });
export const seedPackages = (): Package[] => [
  pk('XAU Replicator', '1.4.0', Date.UTC(2026, 10, 12, 12), [lot, maxOpen, ...more]),
  pk('XAU Replicator', '1.3.2', Date.UTC(2026, 9, 28, 12), [lot, maxOpen]),
  pk('Gold Breakout', '1.0.0', Date.UTC(2026, 9, 20, 12), [lot, { key: 'range', label: 'Range (min)', type: 'int', def: 30, min: 5, max: 240 }, more[1]]),
  pk('Mean Reversion', '0.9.0', Date.UTC(2026, 9, 6, 12), [], 'field risk_profile · type "tuple" is not supported.'),
];
/** Sample project folders for Install. The second one fails the first time, as if its file were fixed before trying again. */
export const folders: { path: string; pkg: Omit<Package, 'at'>; error?: string }[] = [
  { path: 'C:\\bots\\xau-replicator-1.5.0', pkg: pk('XAU Replicator', '1.5.0', 0, [lot, maxOpen, ...more]) },
  { path: 'C:\\bots\\gold-breakout-1.1.0', pkg: pk('Gold Breakout', '1.1.0', 0, [lot, maxOpen]), error: 'File parameters.schema.json · field max_open_trades · "minimum" must be a number, found "1".' },
];
/** When each bot last started or stopped. */
export const seedSince = (): Record<string, number> => ({ 'bot-xau': new Date().setHours(8, 55, 0, 0), 'bot-swing': new Date().setHours(9, 10, 0, 0) });

/** Simulated market: Bid, Ask and the value of one price unit for one lot. */
export const market: Record<string, { bid: number; ask: number; size: number; digits: number }> = {
  'XAU/USD': { bid: 2649.4, ask: 2649.6, size: 100, digits: 2 },
  'EUR/USD': { bid: 1.0842, ask: 1.0843, size: 100000, digits: 5 },
  'GBP/USD': { bid: 1.271, ask: 1.2712, size: 100000, digits: 5 },
  NAS100: { bid: 21450, ask: 21451, size: 1, digits: 1 },
  US30: { bid: 43210, ask: 43212, size: 1, digits: 1 },
};

/** What is open at the broker. Trade Station, Account and Danger Zone all read it. The floating PnL matches equity - balance of seedConfig. */
export const seedTickets = (): Ticket[] => {
  const today = (h: number, m: number) => new Date().setHours(h, m, 0, 0);
  const ago = (h: number, m: number) => today(h, m) - 86_400_000;
  const xau = { instrument: 'XAU/USD', side: 'Buy' as const };
  const ny = { origin: 'station' as const, originName: 'Buy at NY open' }; const tv = { origin: 'signal' as const, originName: 'TradingView alerts' };
  let n = 0;
  /** One trade with a ticket for each [account, volume, entry]. */
  const many = (op: string, accs: [string, number, number][], t: Partial<Ticket> & Pick<Ticket, 'side' | 'origin' | 'at'>): Ticket[] => accs.map(([accountId, volume, entry]) => {
    const instrument = t.instrument ?? 'XAU/USD'; n += 1;
    return { ...t, id: `t${8 + n}`, op, number: (accountId === 'solo-xau' ? 30558140 : 71150410) + n, accountId, instrument, symbol: `${{ NAS100: 'US100' }[instrument] ?? instrument.replace('/', '')}${accountId === 'solo-xau' ? '' : '.a'}`, volume, entry };
  });
  return [
    { ...xau, id: 't1', op: 'op1', number: 48213901, accountId: 'ftmo-01', symbol: 'XAUUSD', volume: 0.5, entry: 2641.2, sl: 2632, tp: 2664, origin: 'bot', originName: 'XAU Replicator', at: today(9, 31) },
    { ...xau, id: 't2', op: 'op1', number: 48213902, accountId: 'ftmo-03', symbol: 'XAUUSD', volume: 0.2, entry: 2641.9, sl: 2632, tp: 2664, origin: 'bot', originName: 'XAU Replicator', at: today(9, 31) },
    { ...xau, id: 't3', op: 'op1', number: 71150344, accountId: 'live-main', symbol: 'XAUUSD.a', volume: 1.6, entry: 2641.65, sl: 2632, tp: 2664, origin: 'bot', originName: 'XAU Replicator', at: today(9, 31) },
    { ...xau, id: 't4', op: 'op2', number: 48213955, accountId: 'ftmo-02', symbol: 'XAUUSD', volume: 0.2, entry: 2658.4, origin: 'external', at: today(8, 12) },
    { ...xau, id: 't5', op: 'op3', number: 71150361, accountId: 'live-swing', symbol: 'XAUUSD.a', volume: 0.4, entry: 2641.4, sl: 2630, origin: 'signal', originName: 'TradingView alerts', at: today(9, 47) },
    { ...xau, id: 't6', op: 'op4', number: 30558127, accountId: 'solo-xau', symbol: 'XAUUSD', volume: 0.1, entry: 2638.4, sl: 2630, tp: 2660, origin: 'station', originName: 'Buy at NY open', at: today(9, 30) },
    { id: 't7', op: 'op5', number: 71150402, accountId: 'live-main', instrument: 'XAU/USD', symbol: 'XAUUSD.a', side: 'Sell', volume: 0.5, entry: 2668, sl: 2675, tp: 2650, origin: 'signal', originName: 'TradingView alerts', at: today(9, 52), pending: { type: 'Limit', expiry: 'GTC' } },
    { id: 't8', op: 'op5', number: 71150403, accountId: 'live-swing', instrument: 'XAU/USD', symbol: 'XAUUSD.a', side: 'Sell', volume: 0.3, entry: 2668, sl: 2675, tp: 2650, origin: 'signal', originName: 'TradingView alerts', at: today(9, 52), pending: { type: 'Limit', expiry: 'GTC' } },
    /* Below, the floating PnL of each account adds up to zero, so its equity does not change. */
    ...many('op6', [['live-main', 1, 2648.4], ['live-swing', 1, 2648.41], ['solo-xau', 1, 2648.42]], { side: 'Buy', sl: 2636, tp: 2668, ...ny, at: today(9, 55) }),
    ...many('op7', [['live-main', 0.5, 1.0835]], { instrument: 'EUR/USD', side: 'Sell', origin: 'external', at: today(8, 55) }),
    ...many('op8', [['live-main', 0.3, 2648.4], ['live-swing', 0.3, 2648.4]], { side: 'Sell', sl: 2662, tp: 2630, ...ny, at: ago(14, 10) }),
    ...many('op9', [['live-main', 1, 21474]], { instrument: 'NAS100', side: 'Buy', origin: 'external', at: today(8, 40) }),
    ...many('op10', [['live-swing', 0.2, 2651]], { side: 'Buy', sl: 2640, origin: 'external', at: today(8, 2) }),
    ...many('op11', [['live-swing', 0.1, 2646.5]], { side: 'Sell', sl: 2660, ...tv, at: ago(16, 20) }),
    ...many('op12', [['solo-xau', 0.2, 2647.1]], { side: 'Sell', origin: 'external', at: ago(15, 5) }),
    ...many('op13', [['solo-xau', 0.1, 1.2758]], { instrument: 'GBP/USD', side: 'Buy', origin: 'external', at: ago(11, 30) }),
    ...many('op14', [['live-main', 0.2, 1.084]], { instrument: 'EUR/USD', side: 'Buy', sl: 1.081, tp: 1.091, ...tv, at: today(7, 45) }),
    ...many('op15', [['live-main', 1, 43208]], { instrument: 'US30', side: 'Sell', origin: 'external', at: ago(10, 15) }),
    ...many('op16', [['live-swing', 0.1, 2649.4]], { side: 'Buy', origin: 'external', at: ago(9, 40) }),
    ...many('op17', [['live-main', 1, 2640], ['live-swing', 1, 2640], ['solo-xau', 1, 2640]], { side: 'Buy', sl: 2630, tp: 2662, ...ny, at: today(9, 58), pending: { type: 'Limit', expiry: 'GTC' } }),
    ...many('op18', [['live-main', 0.5, 1.0891]], { instrument: 'EUR/USD', side: 'Sell', sl: 1.0921, tp: 1.0831, origin: 'external', at: today(9, 20), pending: { type: 'Limit', expiry: 'GTC' } }),
    ...many('op19', [['live-main', 0.5, 2661.5]], { side: 'Buy', sl: 2650, tp: 2680, origin: 'bot', originName: 'XAU Replicator', at: today(8, 48), pending: { type: 'Stop', expiry: 'Today' } }),
    ...many('op20', [['live-main', 0.5, 2655], ['live-swing', 0.5, 2655]], { side: 'Buy', sl: 2645, tp: 2675, ...ny, at: today(8, 15), pending: { type: 'Stop Limit', limit: 2654, expiry: 'Today' } }),
    ...many('op21', [['live-swing', 0.5, 2636], ['solo-xau', 0.5, 2635.5]], { side: 'Sell', sl: 2646, tp: 2616, ...ny, at: ago(13, 5), pending: { type: 'Stop Limit', limit: 2637, expiry: 'GTC' } }),
  ];
};
