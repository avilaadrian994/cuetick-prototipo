import { useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../store/app';
import { reachedAccounts } from '../store/logic';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export function CalendarDock() {
  const s = useApp();
  const cfg = s.mode === 'edition' ? s.draft : s.applied;
  const cals = cfg.automations.filter((a) => a.kind === 'calendar');
  const [showDisabled, setShowDisabled] = useState(false);
  const [onlyCal, setOnlyCal] = useState<string>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const items = cals.filter((c) => onlyCal === 'all' || c.id === onlyCal).flatMap((c) => (c.rules ?? []).filter((r) => showDisabled || (r.enabled && s.runtime.automations[c.id] === 'enabled')).flatMap((r) => r.days.map((d) => ({ c, r, d }))));
  const sel = items.find((i) => `${i.c.id}-${i.r.id}-${i.d}` === picked);
  const H0 = 6 * 60, H1 = 23 * 60;
  return (
    <div className="cal-dock">
      <div className="row" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
        <b style={{ fontSize: 14 }}>Calendar preview</b>
        <span className="help">This week · times in {s.settings.tz}</span>
        <div style={{ flex: 1 }} />
        <select className="input" style={{ width: 200, height: 30 }} value={onlyCal} onChange={(e) => setOnlyCal(e.target.value)}>
          <option value="all">All calendars</option>{cals.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="row help" style={{ fontSize: 12.5 }}><button className={`switch${showDisabled ? ' on' : ''}`} onClick={() => setShowDisabled(!showDisabled)} />Show disabled rules</label>
        <button className="icon-btn" onClick={() => s.setCalendarOpen(false)}><X size={16} strokeWidth={1} /></button>
      </div>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '70px repeat(7, 1fr)', padding: '8px 16px 12px', gap: 4, overflow: 'auto' }}>
          <div />
          {DAYS.map((d) => <div key={d} className="help" style={{ textAlign: 'center', fontWeight: 500, color: 'var(--text2)' }}>{d}</div>)}
          <div style={{ position: 'relative' }}>{[6, 9, 12, 15, 18, 21].map((h) => <div key={h} className="help" style={{ position: 'absolute', top: `${((h * 60 - H0) / (H1 - H0)) * 100}%`, fontSize: 11 }}>{String(h).padStart(2, '0')}:00</div>)}</div>
          {DAYS.map((d) => (
            <div key={d} style={{ position: 'relative', background: 'var(--soft)', borderRadius: 8, minHeight: 180 }}>
              {items.filter((i) => i.d === d).map((i) => {
                const st = toMin(i.r.start), en = i.r.timing === 'at' ? st + 10 : toMin(i.r.end);
                const flat = i.r.actions.includes('Flatten');
                const all = i.r.actions.includes('Block · All trades');
                const k = `${i.c.id}-${i.r.id}-${i.d}`;
                return (
                  <button key={k} onClick={() => setPicked(k)} title={`${i.r.name} · ${i.c.name}`}
                    style={{ position: 'absolute', left: 4, right: 4, top: `${((st - H0) / (H1 - H0)) * 100}%`, height: `${Math.max(4, ((en - st) / (H1 - H0)) * 100)}%`, minHeight: 18, borderRadius: 6, border: picked === k ? '1.5px solid var(--text)' : '1px solid', borderColor: picked === k ? 'var(--text)' : all ? 'var(--red-l)' : 'var(--amber-l)', background: all ? 'var(--red-bg)' : 'var(--amber-bg)', fontSize: 10.5, textAlign: 'left', padding: '1px 5px', overflow: 'hidden', opacity: i.r.enabled ? 1 : 0.5 }}>
                    {flat && '⟂ '}{i.r.name}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div style={{ width: 260, borderLeft: '1px solid var(--line)', padding: 16, overflow: 'auto' }}>
          {sel ? (
            <>
              <div className="help">{sel.c.name}</div>
              <div style={{ fontWeight: 700, fontSize: 15, margin: '2px 0 8px' }}>{sel.r.name}</div>
              <div className="kv"><span>When</span><span>{sel.d} {sel.r.start}{sel.r.timing !== 'at' && ` to ${sel.r.end}`}</span></div>
              <div className="kv"><span>Actions</span><span>{sel.r.actions.join(' → ')}</span></div>
              <div className="kv"><span>State</span><span>{sel.r.enabled ? 'Enabled' : 'Disabled'}</span></div>
              <div className="sec-title" style={{ marginTop: 12 }}>Reaches</div>
              {reachedAccounts(cfg, sel.c.id).map((a) => <div key={a.id} className="kv"><span>{a.name}</span><span>{a.groupId ? 'via group' : 'direct'}</span></div>)}
            </>
          ) : <p className="help">Select a block to see its rule and the accounts it reaches. Amber blocks new orders, red blocks all trades, ⟂ marks a Flatten.</p>}
        </div>
      </div>
    </div>
  );
}
