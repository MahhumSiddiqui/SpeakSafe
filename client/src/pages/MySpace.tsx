import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Layout } from '../components/Layout';
import { Icon } from '../components/Icon';
import { api } from '../lib/api';
import { ReadAloud } from '../components/ReadAloud';
import { HelpNow } from '../components/HelpNow';
import { useReporter } from '../auth/ReporterAuth';
import { loadDraft } from './report/draft';
import { loadVault } from '../lib/vault';
import { useUnread } from '../lib/unread';
import { Reveal, CountUp } from '../components/Motion';
import { ScoreRing } from '../components/ScoreRing';
import { useSecurity } from '../lib/security';
import { NoteRow } from '../components/Notifications';
import { markAllRead } from '../lib/unread';

// The reporter's home after logging in. Draft, case and "Not alone" cards appear here as those features land.
export default function MySpace() {
  const { t } = useTranslation();
  const { session, flash, clearFlash } = useReporter();
  const [notice] = useState(flash);
  useEffect(() => {
    if (flash) clearFlash();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [draft, setDraft] = useState<{ step: number; updatedAt: string } | null>(null);
  const [caseCount, setCaseCount] = useState<number | null>(null);
  const unread = useUnread(session?.masterKey);
  const sec = useSecurity(!!session);
  const [entries, setEntries] = useState<number | null>(null);
  useEffect(() => {
    if (!session) return;
    api<unknown[]>('/reporter/journal/entries').then((r) => setEntries(r.length)).catch(() => {});
    loadDraft(session.masterKey).then((d) => setDraft(d ? { step: d.draft.step, updatedAt: d.updatedAt } : null)).catch(() => {});
    loadVault(session.masterKey).then((v) => setCaseCount(v.cases.length)).catch(() => {});
  }, [session]);

  const announcements = (unread?.notes ?? []).filter((n) => n.kind === 'announcement').slice(0, 2);
  const activity = (unread?.notes ?? []).filter((n) => n.kind !== 'announcement').slice(0, 5);

  const tiles = [
    { to: '/cases', icon: 'folder', title: t('nav.cases'), sub: unread?.total ? t('messages.newCount', { count: unread.total }) : caseCount ? t('space.casesCount', { count: caseCount }) : t('space.casesSub'), badge: unread?.total ?? 0 },
    { to: '/journal', icon: 'book', title: t('nav.journal'), sub: t('space.journalSub') },
    { to: '/support', icon: 'lifebuoy', title: t('nav.support'), sub: t('space.supportSub') },
    { to: '/options', icon: 'info', title: t('space.options'), sub: t('space.optionsSub') },
  ];

  const stats = [
    { label: t('space.stat.cases'), value: caseCount ?? '–', icon: 'folder', to: '/cases' },
    { label: t('space.stat.messages'), value: unread?.total ?? 0, icon: 'mail', to: '/cases', alert: !!unread?.total },
    { label: t('space.stat.journal'), value: entries ?? '–', icon: 'book', to: '/journal' },
    { label: t('space.stat.draft'), value: draft ? t('space.stat.draftStep', { n: draft.step }) : t('space.stat.noDraft'), icon: 'edit', to: '/report' },
  ];
  return (
    <Layout>
      <div className="flex flex-col gap-6">
        {notice && (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary-soft p-3.5">
            <span className="text-primary"><Icon name="check" size={22} /></span>
            <span>{notice === 'welcome' ? t('space.welcomeNew') : notice === 'recoveredSafe' ? `${t('space.recovered')} ${t('account.safeRemovedAfterReset')}` : t('space.recovered')}</span>
          </div>
        )}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted">{t('space.hello', { name: session?.username })}</p>
            <h1 data-read className="page-title">{t('space.title')}</h1>
            <p data-read className="max-w-2xl text-muted">{t('space.sub')}</p>
            <div className="mt-2"><ReadAloud /></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/break" className="btn btn-outline"><Icon name="pause" size={18} />{t('space.break')}</Link>
            <Link to="/report" className="btn btn-primary"><Icon name="flag" size={18} />{t('space.report')}</Link>
          </div>
        </div>

        {announcements.map((a) => (
          <Reveal as="section" key={a.key} className={`flex items-start gap-3 rounded-xl border p-4 ${a.important ? 'border-accent/40 bg-accent-soft' : 'border-primary/25 bg-primary-soft'}`} aria-label={t('notes.announcement')}>
            <span className={a.important ? 'text-accent' : 'text-primary'}><Icon name={a.important ? 'alert' : 'info'} size={21} /></span>
            <span className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold tracking-wide uppercase text-muted">{t('notes.announcement')}</span>
              <b data-read>{a.title}</b>
              <span data-read className="whitespace-pre-line text-[.95rem] text-text-2">{a.body}</span>
            </span>
          </Reveal>
        ))}

        <ul className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {stats.map((x, i) => (
            <Reveal as="li" key={x.label} delay={i * 70}>
              <Link to={x.to} className="card lift flex h-full items-center gap-4">
                <span className={`icon-tile ${x.alert ? 'accent' : ''}`}><Icon name={x.icon} size={20} /></span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm text-muted">{x.label}</span>
                  <b className="truncate text-xl font-bold">{typeof x.value === 'number' ? <CountUp value={x.value} /> : x.value}</b>
                </span>
              </Link>
            </Reveal>
          ))}
        </ul>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            {draft && (
              <section className="card flex flex-col gap-3 !border-primary/40" aria-labelledby="draft-h">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="draft-h" className="section-title">{t('space.draftTitle')}</h2>
                  <span className="text-xs text-muted">{t('space.draftSaved')} · {new Date(draft.updatedAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</span>
                </div>
                <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5, 6].map((n) => <span key={n} className={`h-1.5 rounded-full ${n < draft.step ? 'bg-primary' : 'bg-primary-soft'}`} />)}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm text-muted">{t('space.draftStep', { n: draft.step, name: t(`report.steps.${draft.step}`) })}</span>
                  <Link to="/report" className="btn btn-primary btn-sm">{t('common.continue')}<span className="rtl:rotate-180"><Icon name="arrow" size={17} /></span></Link>
                </div>
              </section>
            )}
            <Reveal as="section" className="flex flex-col gap-4 rounded-xl bg-navy p-6 text-on-navy md:flex-row md:items-center lg:p-8">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/10"><Icon name="flag" size={24} /></span>
              <span className="flex flex-1 flex-col gap-1">
                <b data-read className="text-xl font-semibold">{t('space.report')}</b>
                <span className="text-on-navy-muted">{t('space.reportSub')}</span>
              </span>
              <Link to="/report" className="btn self-start bg-white !text-[#0f2a4a] no-underline hover:bg-white/90 md:self-auto">{t('space.start')}<span className="rtl:rotate-180"><Icon name="arrow" size={18} /></span></Link>
            </Reveal>
            <Reveal as="section" className="card flex flex-col gap-2" aria-labelledby="act-h">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="act-h" className="section-title">{t('space.activity')}</h2>
                {!!unread?.unreadNotes && session && <button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={() => markAllRead(session.masterKey).catch(() => {})}>{t('notes.markAll')}</button>}
              </div>
              {!unread ? <p className="text-sm text-muted">{t('notes.loading')}</p>
                : activity.length === 0 ? <p className="text-sm text-muted">{t('space.activityEmpty')}</p>
                : <div className="-mx-2 flex flex-col divide-y divide-line">{activity.map((n) => <NoteRow key={n.key} n={n} />)}</div>}
              <span className="flex items-center gap-2 text-xs text-muted"><Icon name="lock" size={13} />{t('notes.private')}</span>
            </Reveal>
            <section aria-labelledby="go-h" className="flex flex-col gap-3">
              <h2 id="go-h" className="section-title">{t('space.shortcuts')}</h2>
              <ul className="grid gap-4 sm:grid-cols-2">
                {tiles.map((x, i) => (
                  <Reveal as="li" key={x.to} delay={(i % 2) * 90}>
                    <Link to={x.to} className="card lift flex h-full items-center gap-4">
                      <span className="relative icon-tile"><Icon name={x.icon} size={20} />{'badge' in x && !!x.badge && <span className="count absolute -end-2 -top-2">{x.badge}</span>}</span>
                      <span className="flex flex-1 flex-col">
                        <span className="font-semibold">{x.title}</span>
                        <span className="text-sm text-muted">{x.sub}</span>
                      </span>
                      <span className="text-muted rtl:rotate-180"><Icon name="arrow" size={17} /></span>
                    </Link>
                  </Reveal>
                ))}
              </ul>
            </section>
          </div>
          <div className="flex flex-col gap-6">
            <Reveal as="section" delay={80} className="card flex flex-col gap-4" aria-labelledby="sec-h">
              <div className="flex items-center gap-4">
                <ScoreRing done={sec.done} total={sec.total} size={76} label={t('security.score', { done: sec.done, total: sec.total })} />
                <span className="flex flex-col gap-1">
                  <h2 id="sec-h" className="section-title">{t('space.secTitle')}</h2>
                  <span className="text-sm text-muted">{!sec.items ? t('security.loading') : sec.done === sec.total ? t('space.secAll') : t('space.secTodo', { count: sec.total - sec.done })}</span>
                </span>
              </div>
              <Link to="/security" className={`btn btn-sm self-start ${sec.items && sec.done < sec.total ? 'btn-primary' : 'btn-outline'}`}><Icon name="shield" size={16} />{t('space.secCta')}</Link>
            </Reveal>
            <Reveal as="section" delay={140} className="card flex flex-col gap-4" aria-labelledby="safe-h">
              <h2 id="safe-h" className="section-title">{t('space.safeTitle')}</h2>
              <ul className="flex flex-col gap-3 text-[.95rem]">
                <li className="flex items-start gap-3"><span className="icon-tile sm"><Icon name="lock" size={17} /></span><span data-read>{t('space.safe1')}</span></li>
                <li className="flex items-start gap-3"><span className="icon-tile sm"><Icon name="eye" size={17} /></span><span data-read>{t('space.safe2')}</span></li>
                <li className="flex items-start gap-3"><span className="icon-tile sm"><Icon name="key" size={17} /></span><span data-read>{t('space.safe3')}</span></li>
              </ul>
              <Link to="/account" className="btn btn-outline btn-sm self-start"><Icon name="key" size={16} />{t('account.link')}</Link>
            </Reveal>
            <HelpNow />
          </div>
        </div>
      </div>
    </Layout>
  );
}
