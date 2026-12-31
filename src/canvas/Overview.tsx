import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';
import { useApp } from '../store/app';
import { accState, autoState, kindLabel, openIssues, span } from '../store/logic';
import { useBp } from '../shell/useBp';
import type { Issue, IssueReason } from '../data/types';
import { KindIcon } from './icons';

const TITLE: Record<IssueReason, string> = { stop: 'Unexpected stop', permission: 'No trading permission', reconnecting: 'Reconnecting...', credentials: 'Invalid credentials' };
const WHY: Record<IssueReason, string> = {
  stop: 'A fatal error stopped this bot while it was running.',
  permission: 'The account is connected, but its broker does not allow trading on it.',
  reconnecting: 'The connection to this account was lost. Cuetick keeps trying to reconnect.',
  credentials: 'The broker rejected the login or password of this account.',
};

type View = { kind: 'home' } | { kind: 'list' } | { kind: 'issue'; id: string; from: 'home' | 'list' };

/** Read-only summary of the canvas. Needs attention lives inside it: list and detail open in this same card (R56). */
export function Overview({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const s = useApp();
  const rf = useReactFlow();
  const bp = useBp();
  const [view, setView] = useState<View>({ kind: 'home' });
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  useEffect(() => setNow(Date.now()), [s.issues]);
  const cfg = s.mode === 'edition' ? s.draft : s.applied;
  const issues = openIssues(cfg, s.issues, now);
  const total = issues.length;
  const current = view.kind === 'issue' ? issues.find((x) => x.id === view.id) : undefined;
  // a solved issue closes its detail, and the last one closes the list
  const shown = view.kind === 'issue' && !current ? (view.from === 'list' && total ? 'list' : 'home') : view.kind === 'list' && !total ? 'home' : view.kind;

  const about = (x: Issue) => {
    const a = cfg.automations.find((e) => e.id === x.id); const acc = cfg.accounts.find((e) => e.id === x.id);
    const plat = a ? a.platform : acc?.platform;
    return { name: a?.name ?? acc?.name ?? '', kind: a?.kind ?? ('account' as const), sub: [a ? kindLabel[a.kind] : 'Account', plat].filter(Boolean).join(' · ') };
  };
  const reason = (x: Issue) => (x.reason === 'reconnecting' ? `${TITLE.reconnecting} · ${span(now - x.at)}` : TITLE[x.reason]);
  const when = (at: number) => {
    const d = new Date(at); const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
    const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `${day} at ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${span(now - at)} ago`;
  };

  /** Centres the element in the part of the canvas that this card and the calendar leave free. */
  const centre = (id: string) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const cv = document.querySelector('.cv'); const card = cv?.querySelector('.right-col > .overview')?.getBoundingClientRect();
    const node = cfg.accounts.find((a) => a.id === id)?.groupId ?? id;
    const el = (cv?.querySelector(`[data-acc="${id}"]`) ?? cv?.querySelector(`.react-flow__node[data-id="${node}"]`))?.getBoundingClientRect();
    if (!cv || !card || !el) return;
    const box = cv.getBoundingClientRect(); const dock = cv.querySelector('.cal-dock')?.getBoundingClientRect();
    const side = bp === 'desk' || bp === 'land';
    const right = side ? card.left : box.right;
    const bottom = Math.min(dock?.top ?? box.bottom, side ? box.bottom : card.top);
    const top = box.top + (bp === 'phone' ? 64 : 0);
    const p = rf.screenToFlowPosition({ x: el.left + el.width / 2, y: el.top + el.height / 2 });
    const z = rf.getZoom();
    rf.setCenter(p.x + (box.left + box.width / 2 - (box.left + right) / 2) / z, p.y + (box.top + box.height / 2 - (top + bottom) / 2) / z, { zoom: z, duration: 500 });
  }));
  const open = (x: Issue) => { setView({ kind: 'issue', id: x.id, from: shown === 'list' ? 'list' : 'home' }); centre(x.id); };
  const back = () => setView(view.kind === 'issue' && view.from === 'list' ? { kind: 'list' } : { kind: 'home' });

  const row = (x: Issue, time?: boolean) => {
    const e = about(x);
    return (
      <button key={x.id} className="issue" onClick={() => open(x)}>
        <KindIcon kind={e.kind} size={16} />
        <span className="tx"><span className="n">{e.name}</span><span className="r">{reason(x)}</span></span>
        {time && <span className="r">{span(now - x.at)} ago</span>}
        <ChevronRight size={16} strokeWidth={1} className="go" />
      </button>
    );
  };
  const cell = (label: string, n: number, of?: string) => (
    <div className="cell" key={label}><div className="l">{label}</div><div className="v">{n}{of && <small> / {of}</small>}</div></div>
  );
  const autos = (kind: string, state: string) => {
    const all = cfg.automations.filter((a) => a.kind === kind);
    return [all.filter((a) => autoState(cfg, s.runtime, a.id) === state).length, `${all.length} ${state}`] as const;
  };
  const home = collapsed || shown === 'home';
  const issue = shown === 'issue' ? current! : null;
  return (
    <div className={`overview${collapsed ? ' collapsed' : ''}`}>
      <div className="ov-hd">
        {!home && <button className="icon-btn" aria-label="Back" onClick={back}><ChevronLeft size={20} strokeWidth={1.25} /></button>}
        <b>{home ? 'Overview' : 'Needs attention'}</b>
        {collapsed ? total > 0 && <span className="ov-count">{total} issue{total === 1 ? '' : 's'}</span> : shown === 'list' && <span className="ov-count">{total}</span>}
        <button className="icon-btn ov-toggle" aria-label={collapsed ? 'Expand' : 'Collapse'} aria-expanded={!collapsed} title={collapsed ? 'Expand' : 'Collapse'} onClick={onToggle}>{collapsed ? <ChevronDown size={20} strokeWidth={1.25} /> : <ChevronUp size={20} strokeWidth={1.25} />}</button>
      </div>
      {!collapsed && shown === 'home' && (
        <>
          <div className="grid">
            {cell('Groups', cfg.groups.length)}
            {cell('Accounts', cfg.accounts.filter((a) => accState(cfg, s.runtime, a.id) === 'connected').length, `${cfg.accounts.length} connected`)}
            {cell('Bots', ...autos('bot', 'running'))}
            {cell('Signals', ...autos('signal', 'enabled'))}
            {cell('Calendars', ...autos('calendar', 'enabled'))}
            {cell('Trade Stations', ...autos('station', 'enabled'))}
          </div>
          {total > 0 && (
            <div className="attn">
              <div className="attn-hd"><span>Needs attention</span><span>{total}</span></div>
              {issues.slice(0, 3).map((x) => row(x))}
              {total > 3 && <button className="attn-all" onClick={() => setView({ kind: 'list' })}>View all</button>}
            </div>
          )}
        </>
      )}
      {!collapsed && shown === 'list' && <div className="attn list">{issues.map((x) => row(x, true))}</div>}
      {!collapsed && issue && (
        <>
          <div className="iss-who"><KindIcon kind={about(issue).kind} size={20} /><div><b>{about(issue).name}</b><span>{about(issue).sub}</span></div></div>
          <div className="attn why"><b>{reason(issue)}</b><p>{WHY[issue.reason]}</p><span>{when(issue.at)}</span></div>
        </>
      )}
    </div>
  );
}
