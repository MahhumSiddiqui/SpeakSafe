// Deadline alerts for the committee. Targets (in working days, Monday to Friday):
//   - first response: within 2 working days of the report reaching the committee (same target as Statistics);
//   - after that: a next step or update at least every 5 working days until the case is closed.
// Worked out from dates the database already holds, so nothing new is stored.
export const FIRST_RESPONSE_DAYS = 2;
export const UPDATE_DAYS = 5;

export function addWorkingDays(from: Date, n: number): Date {
  const d = new Date(from);
  let added = 0;
  while (added < n) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) added++;
  }
  return d;
}

export interface DeadlineInput { status: string; submittedAt: Date; releasedAt: Date | null; lastHandlerActionAt: Date | null }
export type Deadline = { kind: 'first' | 'update'; dueAt: Date; state: 'overdue' | 'soon' | 'ok' } | null;

export function nextDeadline(c: DeadlineInput, now = new Date()): Deadline {
  if (c.status === 'CLOSED') return null;
  const first = !c.lastHandlerActionAt;
  const from = c.lastHandlerActionAt ?? c.releasedAt ?? c.submittedAt;
  const dueAt = addWorkingDays(from, first ? FIRST_RESPONSE_DAYS : UPDATE_DAYS);
  const left = dueAt.getTime() - now.getTime();
  return { kind: first ? 'first' : 'update', dueAt, state: left < 0 ? 'overdue' : left < 24 * 3600 * 1000 ? 'soon' : 'ok' };
}
