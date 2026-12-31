export type Platform = 'MT5' | 'OANDA';
export type AutoKind = 'bot' | 'signal' | 'calendar' | 'station';
export type AccountStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected';

export interface Account {
  id: string;
  name: string;
  platform: Platform;
  server: string;
  login: string;
  path: string;
  balance: number;
  equity: number;
  currency: string;
  groupId: string | null;
  linkedSymbols: { instrument: string; symbol: string }[];
}

export interface Group {
  id: string;
  name: string;
  collapsed?: boolean;
}

export interface CalendarRule {
  id: string;
  name: string;
  enabled: boolean;
  timing: 'range' | 'event' | 'at';
  start: string;
  end: string;
  days: string[];
  actions: ('Block · New orders' | 'Block · All trades' | 'Flatten')[];
}

export interface Destination { targetKey: string; mode: 'Mirror' | 'Multiplier' | 'Proportional'; factor: number }

export interface Automation {
  id: string;
  kind: AutoKind;
  name: string;
  platform?: Platform; // bots declare it; signals deduce it
  // bot
  version?: string;
  executionMode?: 'Dry Run' | 'Live';
  tradeManagement?: 'Own trades' | 'All trades';
  params?: { lotSize: number; maxOpen: number };
  // signal
  sign?: string;
  timeout?: number;
  // calendar
  rules?: CalendarRule[];
  // station
  unit?: 'Lots' | 'Contracts';
  confirmBeforeSubmit?: boolean;
  destinations?: Destination[];
}

/** target is 'g:<groupId>' (group header) or 'a:<accountId>' */
export interface Link { id: string; source: string; target: string }

export interface Config {
  groups: Group[];
  accounts: Account[];
  automations: Automation[];
  links: Link[];
  /** Draft only: state each element will have after Apply (Start, Stop, Enable, Connect...). Never present in the applied configuration. */
  want?: Record<string, Want>;
}

export type Want = 'connected' | 'disconnected' | 'running' | 'stopped' | 'enabled' | 'disabled';

export type OriginKind = 'station' | 'bot' | 'signal' | 'external';

/** One ticket at the broker: an open position or a pending order. Tickets sharing `op` belong to the same trade. */
export interface Ticket {
  id: string;
  op: string;
  number: number;
  accountId: string;
  instrument: string;
  symbol: string;
  side: 'Buy' | 'Sell';
  volume: number;
  entry: number;
  sl?: number;
  tp?: number;
  origin: OriginKind;
  originName?: string;
  at: number;
  /** Only pending orders carry it */
  pending?: { type: 'Limit' | 'Stop' | 'Stop Limit'; limit?: number; expiry: string };
}

export type RunState = 'stopped' | 'running' | 'failed' | 'enabled' | 'disabled';

export interface Runtime {
  accounts: Record<string, AccountStatus>;
  automations: Record<string, RunState>;
}

/** Something that stopped working on its own (R55). What the user turns off never becomes an issue. */
export type IssueReason = 'stop' | 'permission' | 'reconnecting' | 'credentials';
export interface Issue { id: string; reason: IssueReason; at: number }

export type XY = { x: number; y: number };
