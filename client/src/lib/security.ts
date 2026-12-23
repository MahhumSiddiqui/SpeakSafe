import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { useDisplay } from '../display/DisplayProvider';

// Security checkup (usable security): the protections a reporter can choose are turned into a short
// checklist with a score, each with a one-click fix. Computed from facts the server already holds
// (no new personal data) plus this device's own display setting.
export interface SecurityInfo {
  safePassword: boolean;
  recoveryCheckedAt: string | null;
  recSalt: string;
  createdAt: string;
  sessions: { current: boolean; createdAt: string; lastSeenAt: string }[];
}
export type CheckId = 'safe' | 'words' | 'sessions' | 'tab';
export interface CheckItem { id: CheckId; done: boolean }

export const WORDS_FRESH_DAYS = 180; // re-test the recovery words about twice a year

export function useSecurity(enabled = true) {
  const { prefs } = useDisplay();
  const [info, setInfo] = useState<SecurityInfo | null>(null);
  const [error, setError] = useState<unknown>(null);
  const reload = useCallback(() => api<SecurityInfo>('/reporter/security').then(setInfo).catch(setError), []);
  useEffect(() => { if (enabled) reload(); }, [enabled, reload]);

  const items: CheckItem[] | null = info && [
    { id: 'safe', done: info.safePassword },
    { id: 'words', done: !!info.recoveryCheckedAt && Date.now() - new Date(info.recoveryCheckedAt).getTime() < WORDS_FRESH_DAYS * 864e5 },
    { id: 'sessions', done: info.sessions.filter((s) => !s.current).length === 0 },
    { id: 'tab', done: prefs.discreetTab },
  ];
  const done = items?.filter((i) => i.done).length ?? 0;
  const total = items?.length ?? 4;
  const level: 'good' | 'ok' | 'low' = done === total ? 'good' : done >= total - 1 ? 'ok' : 'low';
  return { info, items, done, total, level, error, reload, setInfo };
}
