import { useEffect, useState } from 'react';
import { api } from './api';
import { loadVault, saveVault } from './vault';
import { fetchCase, type Status } from '../pages/cases/caseData';

// Notifications centre. Everything is worked out IN THE BROWSER from the reporter's own cases (the
// server cannot tell which cases belong to whom), so no notification is ever stored on the server,
// emailed or texted. "Read" times are kept inside the encrypted vault.
export type NoteKind = 'message' | 'opened' | 'status' | 'linked' | 'feedback' | 'announcement';
export interface Note {
  key: string; kind: NoteKind; at: string; unread: boolean;
  caseId?: string; status?: Status; title?: string; body?: string; important?: boolean;
}
interface Snapshot { at: number; total: number; perCase: Record<string, number>; notes: Note[]; unreadNotes: number }

let cache: Snapshot | null = null;
const listeners = new Set<() => void>();

export function invalidateUnread() {
  cache = null;
  listeners.forEach((l) => l());
}

const later = (a: string | null | undefined, since: number) => !!a && new Date(a).getTime() > since;

async function compute(masterKey: Uint8Array): Promise<Snapshot> {
  const v = await loadVault(masterKey);
  const perCase: Record<string, number> = {};
  const notes: Note[] = [];
  await Promise.all(v.cases.map(async (c) => {
    try {
      const { meta } = await fetchCase(masterKey, c);
      const since = new Date(c.lastReadAt ?? c.at).getTime();
      const fromCommittee = meta.messages.filter((m) => m.from === 'committee');
      perCase[c.id] = fromCommittee.filter((m) => later(m.createdAt, since)).length;
      for (const m of fromCommittee) notes.push({ key: `m-${m.id}`, kind: 'message', caseId: c.id, at: m.createdAt, unread: later(m.createdAt, since) });
      if (meta.firstViewedAt) notes.push({ key: `o-${c.id}`, kind: 'opened', caseId: c.id, at: meta.firstViewedAt, unread: later(meta.firstViewedAt, since) });
      meta.history.forEach((h, i) => notes.push({ key: `s-${c.id}-${i}`, kind: 'status', caseId: c.id, status: h.to, at: h.at, unread: later(h.at, since) }));
      if (meta.notAlone > 0 && meta.releasedAt) notes.push({ key: `l-${c.id}`, kind: 'linked', caseId: c.id, at: meta.releasedAt, unread: later(meta.releasedAt, since) });
      if (meta.status === 'CLOSED' && !meta.feedbackGiven) {
        const closedAt = [...meta.history].reverse().find((h) => h.to === 'CLOSED')?.at ?? meta.updatedAt;
        notes.push({ key: `f-${c.id}`, kind: 'feedback', caseId: c.id, at: closedAt, unread: true });
      }
    } catch {
      perCase[c.id] = 0;
    }
  }));
  try {
    const seen = new Date(v.announcementsSeenAt ?? 0).getTime();
    const ann = await api<{ id: string; title: string; body: string; important: boolean; createdAt: string }[]>('/reporter/announcements');
    for (const a of ann) notes.push({ key: `a-${a.id}`, kind: 'announcement', at: a.createdAt, title: a.title, body: a.body, important: a.important, unread: later(a.createdAt, seen) });
  } catch { /* announcements are optional */ }
  notes.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const shown = notes.slice(0, 40);
  return {
    at: Date.now(),
    total: Object.values(perCase).reduce((a, b) => a + b, 0),
    perCase,
    notes: shown,
    unreadNotes: shown.filter((n) => n.unread).length,
  };
}

export function useUnread(masterKey: Uint8Array | undefined) {
  const [state, setState] = useState(cache);
  useEffect(() => {
    if (!masterKey) return;
    let alive = true;
    const run = () => {
      if (cache && Date.now() - cache.at < 60_000) { setState(cache); return; }
      compute(masterKey).then((r) => { cache = r; if (alive) setState(r); }).catch(() => {});
    };
    run();
    listeners.add(run);
    // Quietly refresh while the page is on screen. This never counts as activity, so the 10-minute
    // idle lock (based on the person's own clicks and typing) still happens on time.
    const timer = setInterval(() => { if (document.visibilityState === 'visible') { cache = null; run(); } }, 90_000);
    return () => { alive = false; listeners.delete(run); clearInterval(timer); };
  }, [masterKey]);
  return state;
}

/** "Mark all as read": one encrypted vault write. Feedback requests stay until feedback is given. */
export async function markAllRead(masterKey: Uint8Array) {
  const v = await loadVault(masterKey);
  const now = new Date().toISOString();
  v.cases.forEach((c) => { c.lastReadAt = now; });
  v.announcementsSeenAt = now;
  await saveVault(masterKey, v);
  invalidateUnread();
}
