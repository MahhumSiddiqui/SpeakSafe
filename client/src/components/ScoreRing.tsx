import type { CSSProperties } from 'react';

/** A circular progress ring (e.g. "3 of 4 done"). The arc fills once, unless the person asked for less motion. */
export function ScoreRing({ done, total, size = 96, label }: { done: number; total: number; size?: number; label: string }) {
  const r = 40;
  const full = 2 * Math.PI * r;
  const ratio = total ? done / total : 0;
  const colour = ratio === 1 ? 'var(--b-clo)' : ratio >= 0.75 ? 'var(--primary)' : 'var(--b-rev)';
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="-rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="10" />
        <circle
          key={done}
          cx="50" cy="50" r={r} fill="none" stroke={colour} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={full} strokeDashoffset={full * (1 - ratio)}
          className="ring-anim" style={{ '--ring-full': full } as CSSProperties}
        />
      </svg>
      <span aria-hidden="true" className="absolute flex flex-col items-center leading-none">
        <b className="text-2xl font-bold">{done}/{total}</b>
      </span>
    </span>
  );
}
