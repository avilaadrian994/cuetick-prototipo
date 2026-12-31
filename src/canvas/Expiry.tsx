/** Expiration of a pending order: GTC, today at 17:00 New York, or a date and time. `varies` when the chosen orders do not share one. */
export function Expiry({ id, v, onChange, varies }: { id: string; v: string; onChange: (v: string) => void; varies?: boolean }) {
  const kind = v === '' ? '' : v === 'GTC' || v === 'Today' ? v : 'at';
  const later = () => { const d = new Date(Date.now() + 86_400_000 - new Date().getTimezoneOffset() * 60_000); return `${d.toISOString().slice(0, 11)}17:00`; };
  return (
    <div className="field"><label htmlFor={id}>Expiration</label>
      <select id={id} className="input filled" value={kind} onChange={(e) => onChange(e.target.value === 'at' ? later() : e.target.value)}>
        {varies && <option value="">Varies</option>}<option value="GTC">GTC</option><option value="Today">Today · 17:00 New York</option><option value="at">Date and time</option>
      </select>
      {kind === 'at' && <input type="datetime-local" className="input filled" aria-label="Expiration date and time" value={v} onChange={(e) => e.target.value && onChange(e.target.value)} />}
    </div>
  );
}
