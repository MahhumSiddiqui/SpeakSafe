import { useEffect, useState, type ReactNode } from 'react';
import { StaffLayout } from '../StaffLayout';
import { Busy, FormError } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { Reveal, CountUp } from '../../components/Motion';
import { api, ApiError } from '../../lib/api';
import { AdminNote } from './Users';

type Row = { count: number | null };
interface S {
  threshold: number; total: number | null; avgFirstResponseDays: number | null; openUnread: number | null;
  byCategory: (Row & { name: string })[]; byStatus: (Row & { status: string })[]; byMode: (Row & { mode: string })[]; byMonth: (Row & { month: string })[];
  feedback: { count: number | null; average: number | null; byRating: (Row & { rating: number })[]; comments: { text: string; period: string }[] };
}
const STATUS: Record<string, string> = { RECEIVED: 'Received', UNDER_REVIEW: 'Under review', INQUIRY: 'Inquiry', PENDING_CLOSURE: 'Closure pending', CLOSED: 'Closed' };
const MODE: Record<string, string> = { ANONYMOUS: 'Anonymous', CONFIDENTIAL: 'Confidential', NAMED: 'Named' };
const RATING: Record<number, string> = { 5: 'Very good', 4: 'Good', 3: 'Okay', 2: 'Poor', 1: 'Very poor' };
const monthShort = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short' });
const monthLong = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

/** A chart card: title, the chart, and a table view of the same numbers (for screen readers and checking). */
function ChartCard({ title, sub, rows, children, className = '', delay = 0 }: { title: string; sub?: string; rows: { label: string; value: string }[]; children: ReactNode; className?: string; delay?: number }) {
  return (
    <Reveal as="section" delay={delay} className={`card flex flex-col gap-4 ${className}`} aria-label={title}>
      <div className="flex flex-col gap-0.5">
        <h2 className="section-title">{title}</h2>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
      <div aria-hidden="true">{children}</div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-primary">Table view</summary>
        <table className="mt-2 w-full border-collapse">
          <tbody>{rows.map((r) => <tr key={r.label} className="border-b border-line last:border-0"><td className="py-1.5 pe-3">{r.label}</td><td className="py-1.5 text-end font-semibold">{r.value}</td></tr>)}</tbody>
        </table>
      </details>
    </Reveal>
  );
}

/** Horizontal bars, one hue, exact number at the end. A hidden count is a dashed outline labelled "fewer than 5". */
function Bars({ rows, threshold }: { rows: { label: string; count: number | null }[]; threshold: number }) {
  const max = Math.max(threshold, ...rows.map((r) => r.count ?? 0));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="group grid grid-cols-[minmax(6.5rem,11rem)_1fr_4.5rem] items-center gap-3 text-sm" title={`${r.label}: ${r.count === null ? `fewer than ${threshold} (hidden)` : r.count}`}>
          <span className="truncate text-text-2">{r.label}</span>
          <span className="relative h-3.5 rounded bg-surface-2">
            {r.count === null
              ? <span className="absolute inset-y-0 start-0 rounded border border-dashed border-input" style={{ width: `${((threshold - 1) / max) * 100}%` }} />
              : r.count > 0 && <span className="bar-grow absolute inset-y-0 start-0 rounded bg-primary group-hover:bg-[var(--primary-hover)]" style={{ width: `${Math.max(1.5, (r.count / max) * 100)}%` }} />}
          </span>
          <b className="text-end tabular-nums">{r.count === null ? <span className="font-normal text-muted">&lt;{threshold}</span> : r.count}</b>
        </li>
      ))}
    </ul>
  );
}

/** Reports per month: vertical columns with a hover/focus value, recessive grid, one axis. */
function Columns({ rows, threshold }: { rows: { month: string; count: number | null }[]; threshold: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 230, padL = 34, padB = 28, padT = 22;
  const max = Math.max(threshold, ...rows.map((r) => r.count ?? 0));
  const nice = Math.ceil(max / 4) * 4 || 4;
  const plotH = H - padB - padT;
  const slot = (W - padL) / rows.length;
  const bw = Math.min(56, slot * 0.55);
  const yOf = (v: number) => padT + plotH - (v / nice) * plotH;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" onMouseLeave={() => setHover(null)}>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
        const v = Math.round(nice * f); const y = yOf(v);
        return <g key={f}><line x1={padL} x2={W} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" /><text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">{v}</text></g>;
      })}
      {rows.map((r, i) => {
        const cx = padL + slot * i + slot / 2;
        const v = r.count ?? 0;
        const y = yOf(v);
        const h = padT + plotH - y;
        const rad = Math.min(4, h);
        const tip = r.count === null ? `fewer than ${threshold}` : `${r.count} report${r.count === 1 ? '' : 's'}`;
        return (
          <g key={r.month} onMouseEnter={() => setHover(i)}>
            <rect x={cx - slot / 2} y={padT} width={slot} height={plotH + padB} fill="transparent" />
            {r.count === null ? (
              <rect x={cx - bw / 2} y={yOf(threshold - 1)} width={bw} height={padT + plotH - yOf(threshold - 1)} rx="4" fill="none" stroke="var(--input)" strokeDasharray="4 3" />
            ) : v > 0 && (
              <path className="col-grow" d={`M${cx - bw / 2},${padT + plotH} V${y + rad} Q${cx - bw / 2},${y} ${cx - bw / 2 + rad},${y} H${cx + bw / 2 - rad} Q${cx + bw / 2},${y} ${cx + bw / 2},${y + rad} V${padT + plotH} Z`}
                fill={hover === i ? 'var(--primary-hover)' : 'var(--primary)'} style={{ transformOrigin: `${cx}px ${padT + plotH}px` }} />
            )}
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="12" fill={hover === i ? 'var(--text)' : 'var(--text-muted)'} fontWeight={hover === i ? 600 : 400}>{monthShort(r.month)}</text>
            {hover === i && (
              <g>
                <rect x={cx - 62} y={Math.max(0, (r.count === null ? yOf(threshold - 1) : y) - 30)} width="124" height="24" rx="6" fill="var(--navy)" />
                <text x={cx} y={Math.max(0, (r.count === null ? yOf(threshold - 1) : y) - 30) + 16} textAnchor="middle" fontSize="12" fill="#fff" fontWeight="600">{tip}</text>
              </g>
            )}
          </g>
        );
      })}
      <line x1={padL} x2={W} y1={padT + plotH} y2={padT + plotH} stroke="var(--input)" strokeWidth="1" />
    </svg>
  );
}

function Tile({ label, children, note, icon, delay }: { label: string; children: ReactNode; note?: string; icon: string; delay: number }) {
  return (
    <Reveal delay={delay} className="card flex items-start gap-4">
      <span className="icon-tile"><Icon name={icon} size={20} /></span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm text-muted">{label}</span>
        <span className="text-[1.75rem] leading-tight font-bold tabular-nums">{children}</span>
        {note && <span className="text-xs text-muted">{note}</span>}
      </span>
    </Reveal>
  );
}

// Statistics: counts only, and any number from 1 to 4 is hidden so nobody in a small group can be singled out.
export default function Stats() {
  const [s, setS] = useState<S | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<S>('/admin/stats').then(setS).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load statistics.')); }, []);
  const n = (v: number | null): ReactNode => (v === null ? <span className="text-muted">&lt;{s?.threshold}</span> : <CountUp value={v} />);
  const tv = (v: number | null) => (v === null ? `fewer than ${s?.threshold}` : String(v));
  return (
    <StaffLayout>
      <div className="flex flex-col gap-6">
        <div><h1 className="page-title">Statistics</h1><p className="text-muted">Counts only. Any case count below {s?.threshold ?? 5} is hidden so that nobody can be identified from a small group.</p></div>
        <AdminNote />
        <FormError message={error} />
        {!s ? <p><Busy label="Loading…" /></p> : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Tile delay={0} icon="folder" label="Reports in total">{n(s.total)}</Tile>
              <Tile delay={70} icon="clock" label="Average time to first reading" note={`Target: 2 working days${s.avgFirstResponseDays === null ? ' · shown from 5 reports' : ''}`}>
                {s.avgFirstResponseDays === null ? '—' : <>{s.avgFirstResponseDays} <span className="text-base font-semibold text-muted">{s.avgFirstResponseDays === 1 ? 'day' : 'days'}</span></>}
              </Tile>
              <Tile delay={140} icon="eye" label="Not opened yet">{n(s.openUnread)}</Tile>
              <Tile delay={210} icon="check" label="Reporter satisfaction" note={s.feedback.average === null ? 'Shown from 5 answers' : `${s.feedback.count} answers after closure`}>
                {s.feedback.average === null ? '—' : <>{s.feedback.average}<span className="text-base font-semibold text-muted"> / 5</span></>}
              </Tile>
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <ChartCard className="xl:col-span-2" title="Reports per month" sub="Last 6 months. A dashed outline means 1 to 4 reports (hidden)."
                rows={s.byMonth.map((r) => ({ label: monthLong(r.month), value: tv(r.count) }))}>
                <Columns rows={s.byMonth} threshold={s.threshold} />
              </ChartCard>
              <ChartCard delay={80} title="By status" rows={s.byStatus.map((r) => ({ label: STATUS[r.status] ?? r.status, value: tv(r.count) }))}>
                <Bars threshold={s.threshold} rows={s.byStatus.map((r) => ({ label: STATUS[r.status] ?? r.status, count: r.count }))} />
              </ChartCard>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <ChartCard title="By type of concern" rows={s.byCategory.map((r) => ({ label: r.name, value: tv(r.count) }))}>
                <Bars threshold={s.threshold} rows={s.byCategory.map((r) => ({ label: r.name, count: r.count }))} />
              </ChartCard>
              <ChartCard delay={80} title="How reporters chose to be known" rows={s.byMode.map((r) => ({ label: MODE[r.mode] ?? r.mode, value: tv(r.count) }))}>
                <Bars threshold={s.threshold} rows={s.byMode.map((r) => ({ label: MODE[r.mode] ?? r.mode, count: r.count }))} />
              </ChartCard>
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <ChartCard title="Feedback after closure" sub="Shown once 5 people have answered. Ratings are stored without case IDs and with the month only, so no answer can be traced to a report."
                rows={s.feedback.byRating.map((r) => ({ label: `${r.rating} · ${RATING[r.rating]}`, value: tv(r.count) }))}>
                {s.feedback.average === null
                  ? <p className="rounded-lg bg-surface-2 p-4 text-sm text-muted">Results appear once 5 reporters have given feedback, so no single answer can be traced.</p>
                  : <Bars threshold={s.threshold} rows={s.feedback.byRating.map((r) => ({ label: `${r.rating} · ${RATING[r.rating]}`, count: r.count }))} />}
              </ChartCard>
              <Reveal as="section" delay={80} className="card flex flex-col gap-3" aria-labelledby="cm-h">
                <h2 id="cm-h" className="section-title">What reporters said</h2>
                {s.feedback.comments.length === 0
                  ? <p className="text-sm text-muted">{s.feedback.average === null ? 'Comments appear once 5 reporters have given feedback.' : 'No written comments yet.'}</p>
                  : <ul className="flex flex-col gap-2">{s.feedback.comments.map((c, i) => (
                    <li key={i} className="rounded-lg bg-surface-2 p-3 text-[.95rem]"><span className="whitespace-pre-line">“{c.text}”</span><span className="mt-1 block text-xs text-muted">{monthLong(c.period)}</span></li>
                  ))}</ul>}
                <p className="text-xs text-muted">Shown in random order, with the month only.</p>
              </Reveal>
            </div>
          </>
        )}
      </div>
    </StaffLayout>
  );
}
