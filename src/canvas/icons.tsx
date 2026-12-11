import { Bot, Webhook, CalendarDays, ChartCandlestick, Layers, Wallet } from 'lucide-react';
import type { AutoKind } from '../data/types';

export const KindIcon = ({ kind, size = 22, sw = 1 }: { kind: AutoKind | 'group' | 'account'; size?: number; sw?: number }) => {
  const I = { bot: Bot, signal: Webhook, calendar: CalendarDays, station: ChartCandlestick, group: Layers, account: Wallet }[kind];
  return <I size={size} strokeWidth={sw} />;
};
