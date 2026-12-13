export function Logo({ size = 26, mark = false }: { size?: number; mark?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <svg width={size * 1.05} height={size} viewBox="0 0 32 30" aria-hidden>
        <path d="M15.6 0 0 30h15.6z" fill="var(--c-0f1214)" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path key={i} d={`M17.2 ${i * 4.6 + 1} L${17.2 + (i + 1) * 2.4} 30`} stroke="var(--c-0f1214)" strokeWidth="1.6" fill="none" />
        ))}
        <path d="M17.2 1v29" stroke="var(--c-0f1214)" strokeWidth="1.6" />
      </svg>
      {!mark && <span style={{ fontWeight: 700, fontSize: size * 0.86, letterSpacing: '-0.02em' }}>Cuetick</span>}
    </span>
  );
}
