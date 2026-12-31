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
  /** Profit already in the balance since 00:00 */
  dayPnl?: number;
  groupId: string | null;
  linkedSymbols: { instrument: string; symbol: string }[];
}

export interface Group {
  id: string;
  name: string;
  collapsed?: boolean;
}

/** One step of a calendar rule. No symbols means all of them. */
export interface RuleAction { kind: 'Flatten' | 'Block new orders' | 'Block all trades'; symbols: string[] }

/** Dates are 2026-12-31 and times 14:30:00, in the time zone of Settings. */
export interface CalendarRule {
  id: string;
  name: string;
  enabled: boolean;
  timing: 'range' | 'event' | 'at';
  /** Time range only: every week on `days` instead of between two dates */
  weekly?: boolean;
  days: string[];
  date?: string;
  endDate?: string;
  /** Start of the range, time of the event or time of the Flatten */
  start: string;
  end: string;
  /** Around an event: seconds on each side */
  before?: number;
  after?: number;
  actions: RuleAction[];
}

/** How a Trade Station turns the volume of an order into the volume of the accounts of one link (R106, R107). */
export interface Destination {
  targetKey: string;
  mode: 'Mirror' | 'Multiplier' | 'Proportional';
  factor: number;
  /** Proportional: what is compared with the reference capital */
  base?: 'Balance' | 'Equity';
  capital?: number;
  /** What to do when the account does not allow the calculated volume */
  rounding?: Rounding;
}
export type Rounding = 'Skip' | 'Down' | 'Nearest' | 'Up';

export interface Automation {
  id: string;
  kind: AutoKind;
  name: string;
  platform?: Platform; // bots declare it; signals deduce it
  // bot
  /** Installed package and version. A new bot has none, so its platform is Unknown (R77). */
  pkg?: string;
  version?: string;
  executionMode?: 'Dry Run' | 'Live';
  tradeManagement?: 'Own trades' | 'All trades';
  params?: Record<string, number | string | boolean>;
  // signal
  sign?: string;
  /** Text only while what was typed is not a number */
  timeout?: number | string;
  // calendar
  rules?: CalendarRule[];
  /** Calendar: its colour in Calendar preview, set once */
  color?: number;
  // station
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
  /** Shared names that every account links with its own broker symbols */
  instruments: string[];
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
  pending?: { type: 'Limit' | 'Stop' | 'Stop Limit'; limit?: number; /** GTC, Today or 2026-12-31T17:00 */ expiry: string };
}

export type RunState = 'stopped' | 'running' | 'failed' | 'enabled' | 'disabled';

export interface Runtime {
  accounts: Record<string, AccountStatus>;
  automations: Record<string, RunState>;
}

export interface Param { key: string; label: string; type: 'number' | 'int' | 'enum' | 'bool'; def: number | string | boolean; min?: number; max?: number; step?: number; options?: string[] }
/** A bot version installed on the server. Its schema builds the Parameters form. */
export interface Package { name: string; version: string; platform: Platform; runtime: string; at: number; params: Param[]; /** Why its form cannot be built */ unsupported?: string }

/** Something that stopped working on its own (R55). What the user turns off never becomes an issue. */
export type IssueReason = 'stop' | 'permission' | 'reconnecting' | 'credentials';
export interface Issue { id: string; reason: IssueReason; at: number }

export type XY = { x: number; y: number };
