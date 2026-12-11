import type { Config, Runtime, XY } from './types';

export const seedConfig: Config = {
  groups: [
    { id: 'g-ftmo', name: 'Funded · FTMO' },
    { id: 'g-ic', name: 'Live · IC Markets' },
  ],
  accounts: [
    { id: 'ftmo-01', name: 'ftmo-01', platform: 'MT5', server: 'FTMO-Server3', login: '5102231', path: 'C:/MT5/ftmo-01/terminal64.exe', balance: 100000, equity: 100410, currency: 'USD', groupId: 'g-ftmo', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD' }, { instrument: 'EUR/USD', symbol: 'EURUSD' }] },
    { id: 'ftmo-02', name: 'ftmo-02', platform: 'MT5', server: 'FTMO-Server3', login: '5102232', path: 'C:/MT5/ftmo-02/terminal64.exe', balance: 100000, equity: 99820, currency: 'USD', groupId: 'g-ftmo', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD' }] },
    { id: 'ftmo-03', name: 'ftmo-03', platform: 'MT5', server: 'FTMO-Server3', login: '5102233', path: 'C:/MT5/ftmo-03/terminal64.exe', balance: 100000, equity: 100150, currency: 'USD', groupId: 'g-ftmo', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD' }] },
    { id: 'live-main', name: 'live-main', platform: 'MT5', server: 'ICMarkets-Live08', login: '8812001', path: 'C:/MT5/live-main/terminal64.exe', balance: 100000, equity: 101240, currency: 'USD', groupId: 'g-ic', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD.a' }, { instrument: 'EUR/USD', symbol: 'EURUSD.a' }] },
    { id: 'live-swing', name: 'live-swing', platform: 'MT5', server: 'ICMarkets-Live08', login: '8812002', path: 'C:/MT5/live-swing/terminal64.exe', balance: 50000, equity: 50320, currency: 'USD', groupId: 'g-ic', linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD.a' }] },
    { id: 'live-scalp', name: 'live-scalp', platform: 'MT5', server: 'ICMarkets-Live08', login: '8812003', path: 'C:/MT5/live-scalp/terminal64.exe', balance: 30000, equity: 30000, currency: 'USD', groupId: 'g-ic', linkedSymbols: [] },
    { id: 'solo-xau', name: 'solo-xau', platform: 'MT5', server: 'Pepperstone-Edge02', login: '3340021', path: 'C:/MT5/solo-xau/terminal64.exe', balance: 25000, equity: 25110, currency: 'USD', groupId: null, linkedSymbols: [{ instrument: 'XAU/USD', symbol: 'XAUUSD' }] },
    { id: 'oanda-01', name: 'oanda-01', platform: 'OANDA', server: 'v20-Practice', login: '101-004-221', path: '', balance: 10000, equity: 10000, currency: 'USD', groupId: null, linkedSymbols: [] },
  ],
  automations: [
    { id: 'cal-news', kind: 'calendar', name: 'High-impact news', rules: [
      { id: 'r-nfp', name: 'NFP', enabled: true, timing: 'event', start: '14:15', end: '14:45', days: ['Fri'], actions: ['Block · New orders'] },
      { id: 'r-cpi', name: 'CPI', enabled: true, timing: 'event', start: '14:20', end: '14:50', days: ['Wed'], actions: ['Flatten', 'Block · New orders'] },
      { id: 'r-fomc', name: 'FOMC', enabled: false, timing: 'range', start: '19:45', end: '20:30', days: ['Wed'], actions: ['Block · All trades'] },
    ] },
    { id: 'bot-xau', kind: 'bot', name: 'XAU Replicator', platform: 'MT5', version: '1.4.0', executionMode: 'Live', tradeManagement: 'Own trades', params: { lotSize: 0.5, maxOpen: 3 } },
    { id: 'ts-ny', kind: 'station', name: 'Buy at NY open', unit: 'Lots', confirmBeforeSubmit: false, destinations: [] },
    { id: 'bot-swing', kind: 'bot', name: 'Swing Bot', platform: 'MT5', version: '2.1.0', executionMode: 'Dry Run', tradeManagement: 'Own trades', params: { lotSize: 0.2, maxOpen: 5 } },
    { id: 'sig-tv', kind: 'signal', name: 'TradingView alerts', sign: '', timeout: 2 },
  ],
  links: [
    { id: 'l1', source: 'cal-news', target: 'g:g-ftmo' },
    { id: 'l2', source: 'cal-news', target: 'a:live-main' },
    { id: 'l3', source: 'bot-xau', target: 'g:g-ftmo' },
    { id: 'l4', source: 'bot-xau', target: 'a:live-main' },
    { id: 'l5', source: 'bot-xau', target: 'a:live-scalp' },
    { id: 'l6', source: 'ts-ny', target: 'a:solo-xau' },
    { id: 'l7', source: 'bot-swing', target: 'a:live-swing' },
    { id: 'l8', source: 'sig-tv', target: 'g:g-ic' },
  ],
};

export const seedRuntime: Runtime = {
  accounts: { 'ftmo-01': 'connected', 'ftmo-02': 'connected', 'ftmo-03': 'connected', 'live-main': 'connected', 'live-swing': 'connected', 'live-scalp': 'disconnected', 'solo-xau': 'connected', 'oanda-01': 'connected' },
  automations: { 'cal-news': 'enabled', 'bot-xau': 'running', 'ts-ny': 'enabled', 'bot-swing': 'running', 'sig-tv': 'enabled' },
};

export const seedLayout: Record<string, XY> = {
  'cal-news': { x: 0, y: 0 },
  'bot-xau': { x: 0, y: 150 },
  'ts-ny': { x: 0, y: 300 },
  'bot-swing': { x: 0, y: 450 },
  'sig-tv': { x: 0, y: 600 },
  'g-ftmo': { x: 540, y: 20 },
  'g-ic': { x: 540, y: 350 },
  'solo-xau': { x: 540, y: 680 },
  'oanda-01': { x: 540, y: 790 },
};

export const botPackages: Record<string, string[]> = {
  'XAU Replicator': ['1.3.2', '1.4.0', '1.5.0'],
  'Swing Bot': ['2.0.0', '2.1.0'],
  'Mean Reversion': ['0.9.0'],
};
