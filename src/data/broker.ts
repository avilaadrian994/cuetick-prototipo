import type { Account } from './types';

/** Products the sample brokers offer, with other names people use for them. */
const PRODUCTS: { name: string; mt5: string; alias?: string[] }[] = [
  { name: 'XAU/USD', mt5: 'XAUUSD', alias: ['GOLD'] }, { name: 'XAG/USD', mt5: 'XAGUSD', alias: ['SILVER'] }, { name: 'EUR/USD', mt5: 'EURUSD' }, { name: 'GBP/USD', mt5: 'GBPUSD' },
  { name: 'USD/JPY', mt5: 'USDJPY' }, { name: 'GBP/JPY', mt5: 'GBPJPY' }, { name: 'AUD/USD', mt5: 'AUDUSD' }, { name: 'NAS100', mt5: 'US100', alias: ['US100', 'USTEC'] },
  { name: 'US30', mt5: 'US30', alias: ['DJ30'] }, { name: 'US500', mt5: 'US500', alias: ['SPX500', 'SP500'] }, { name: 'BTC/USD', mt5: 'BTCUSD' },
];
const plain = (x: string) => x.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const productOf = (instrument: string) => PRODUCTS.find((p) => [p.name, ...(p.alias ?? [])].some((x) => plain(x) === plain(instrument)))?.name;
/** EURUSD, eur/usd and EUR/USD are the same instrument, and so are NAS100 and US100. */
export const sameInstrument = (a: string, b: string) => plain(a) === plain(b) || (!!productOf(a) && productOf(a) === productOf(b));
/** Symbols this account can trade, as its broker writes them. */
export const brokerSymbols = (a: Account) => PRODUCTS.map((p) => ({
  product: p.name,
  symbol: a.platform === 'OANDA' ? (p.name.includes('/') ? p.name.replace('/', '_') : `${p.mt5}_USD`) : a.server.startsWith('ICMarkets') ? `${p.mt5}.a` : a.server.startsWith('FTMO') && /^US\d/.test(p.mt5) ? `${p.mt5}.cash` : p.mt5,
}));
