import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { useReporter } from '../auth/ReporterAuth';
import { markAllRead, useUnread, type Note } from '../lib/unread';

const ICON: Record<Note['kind'], 'mail' | 'eye' | 'refresh' | 'users' | 'edit' | 'info'> = {
  message: 'mail', opened: 'eye', status: 'refresh', linked: 'users', feedback: 'edit', announcement: 'info',
};

export function useNoteFormat() {
  const { t, i18n } = useTranslation();
  const when = (d: string) => new Date(d).toLocaleString(i18n.language === 'ur' ? 'ur-PK' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const text = (n: Note) => {
    if (n.kind === 'announcement') return n.title ?? t('notes.announcement');
    if (n.kind === 'status') return t('notes.status', { id: n.caseId, status: t(`status.${n.status}`) });
    return t(`notes.${n.kind}`, { id: n.caseId });
  };
  return { when, text };
}

/** One notification. Case notes link to the case; feedback notes go straight to the feedback form. */
export function NoteRow({ n, onPick }: { n: Note; onPick?: () => void }) {
  const { t } = useTranslation();
  const { when, text } = useNoteFormat();
  const inner = (
    <>
      <span className={`icon-tile sm ${n.kind === 'feedback' || n.important ? 'accent' : ''}`}><Icon name={ICON[n.kind]} size={16} /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`text-[.95rem] ${n.unread ? 'font-semibold text-text' : 'text-text-2'}`}>
          {n.kind === 'announcement' && <span className="me-1.5 text-xs font-semibold tracking-wide text-primary uppercase">{t('notes.announcement')}</span>}
          {text(n)}
        </span>
        {n.kind === 'announcement' && n.body && <span className="line-clamp-2 text-sm text-muted">{n.body}</span>}
        <span className="text-xs text-muted">{when(n.at)}</span>
      </span>
      {n.unread && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label={t('notes.new')} />}
    </>
  );
  const cls = 'flex items-start gap-3 rounded-lg px-2 py-2.5 text-start no-underline hover:bg-surface-2';
  return n.caseId
    ? <Link to={`/cases/${n.caseId}${n.kind === 'feedback' ? '#feedback' : ''}`} className={cls} onClick={onPick}>{inner}</Link>
    : <div className={cls}>{inner}</div>;
}

/** The bell in the top bar. Shown only inside the private space. */
export function NotificationBell() {
  const { t } = useTranslation();
  const { session } = useReporter();
  const data = useUnread(session?.masterKey);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const count = data?.unreadNotes ?? 0;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={wrap} className="relative">
      <button ref={btn} type="button" className="btn btn-sm btn-outline relative !px-3" aria-expanded={open} aria-controls="notes-panel" onClick={() => setOpen((o) => !o)}
        aria-label={count ? `${t('notes.title')}: ${t('notes.count', { count })}` : t('notes.title')}>
        <Icon name="mail" size={17} />
        <span className="hidden xl:inline">{t('notes.title')}</span>
        {count > 0 && <span className="count absolute -end-2 -top-2" aria-hidden="true">{count > 9 ? '9+' : count}</span>}
      </button>
      {open && (
        <div id="notes-panel" role="region" aria-label={t('notes.title')}
          className="page-in absolute end-0 top-full z-40 mt-2 flex max-h-[70vh] w-[min(25rem,calc(100vw-2rem))] flex-col rounded-xl border border-line bg-surface shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <b>{t('notes.title')}</b>
            {count > 0 && session && (
              <button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={() => markAllRead(session.masterKey).catch(() => {})}>{t('notes.markAll')}</button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {!data ? <p className="p-3 text-sm text-muted">{t('notes.loading')}</p>
              : data.notes.length === 0 ? <p className="p-3 text-sm text-muted">{t('notes.empty')}</p>
              : data.notes.slice(0, 15).map((n) => <NoteRow key={n.key} n={n} onPick={() => setOpen(false)} />)}
          </div>
          <p className="flex items-center gap-2 border-t border-line px-4 py-2.5 text-xs text-muted"><Icon name="lock" size={13} />{t('notes.private')}</p>
        </div>
      )}
    </div>
  );
}
