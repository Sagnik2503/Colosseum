export function ArenaMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 28" aria-hidden="true" focusable="false">
      <ellipse
        cx="20"
        cy="14"
        rx="18.5"
        ry="12.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <ellipse
        cx="20"
        cy="14"
        rx="13"
        ry="8.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeDasharray="2.2 1.8"
      />
      <ellipse cx="20" cy="14" rx="7.2" ry="4.4" fill="var(--highlight)" />
    </svg>
  );
}

const tiers = [1, 0.86, 0.72, 0.58, 0.44, 0.3];

export function ArenaRings({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1000 640" aria-hidden="true" focusable="false">
      {tiers.map((scale, index) => (
        <ellipse
          key={scale}
          cx="500"
          cy="320"
          rx={490 * scale}
          ry={310 * scale}
          fill="none"
          stroke="currentColor"
          strokeWidth={index === tiers.length - 1 ? 1.5 : 1}
          strokeDasharray={index % 2 === 1 ? '3 9' : undefined}
        />
      ))}
    </svg>
  );
}
