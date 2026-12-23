import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Layout } from '../../components/Layout';
import { Icon } from '../../components/Icon';
import { ReadAloud } from '../../components/ReadAloud';
import { Busy, FormError } from '../../components/Field';
import { useReporter } from '../../auth/ReporterAuth';
import { loadVault } from '../../lib/vault';
import { errorText } from '../../lib/errors';
import { fetchCase, STATUS_BADGE, type CaseMeta } from './caseData';
import { useUnread } from '../../lib/unread';
import { Reveal } from '../../components/Motion';

export default function MyCases() {
  const { t, i18n } = useTranslation();
  const { session } = useReporter();
  const [cases, setCases] = useState<CaseMeta[] | null>(null);
  const [error, setError] = useState('');
  const unread = useUnread(session?.masterKey);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const v = await loadVault(session.masterKey);
      const metas = await Promise.all(v.cases.map((c) => fetchCase(session.masterKey, c).then((r) => r.meta).catch(() => null)));
      setCases(metas.filter((m): m is CaseMeta => !!m));
    })().catch((e) => { setError(errorText(e, t)); setCases([]); });
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  const fmt = (d: string) => new Date(d).toLocaleDateString(i18n.language === 'ur' ? 'ur-PK' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <Layout>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 data-read className="page-title">{t('cases.title')}</h1>
            <p data-read className="text-muted">{t('cases.intro')}</p>
            <div className="mt-2"><ReadAloud /></div>
          </div>
          <Link to="/report" className="btn btn-primary"><Icon name="flag" size={18} />{t('space.report')}</Link>
        </div>
        <FormError message={error} />
        {!cases ? (
          <p className="text-muted"><Busy label={t('cases.loading')} /></p>
        ) : cases.length === 0 ? (
          <div className="card-soft flex flex-col items-center gap-3 py-10 text-center">
            <span className="icon-tile"><Icon name="folder" /></span>
            <p data-read className="font-semibold">{t('cases.empty')}</p>
            <p data-read className="max-w-md text-sm text-muted">{t('cases.emptyHint')}</p>
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {cases.map((c, i) => (
              <Reveal as="li" key={c.id} delay={(i % 3) * 90}>
                <Link to={`/cases/${c.id}`} className="card lift flex h-full flex-col gap-4 !p-0">
                  <span className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                    <span className="font-mono text-lg font-bold" dir="ltr">{c.id}</span>
                    {c.held
                      ? <span className="badge badge-rev"><Icon name="clock" size={13} />{t('notAlone.waiting')}</span>
                      : <span className={`badge ${STATUS_BADGE[c.status]}`}><span className="h-2 w-2 rounded-full bg-current" />{t(`status.${c.status}`)}</span>}
                  </span>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 px-5 text-[.95rem]">
                    <dt className="text-muted">{t('cases.type')}</dt>
                    <dd data-read className="font-medium">{t(`categories.${c.category}`, { defaultValue: c.category })} · {t(`mode.${c.mode}.title`)}</dd>
                    <dt className="text-muted">{t('cases.messagesRow')}</dt>
                    <dd>{unread?.perCase[c.id]
                      ? <span className="badge badge-inq"><Icon name="mail" size={13} />{t('messages.newCount', { count: unread.perCase[c.id] })}</span>
                      : <span className="text-muted">{t('cases.noNewMessages')}</span>}</dd>
                    <dt className="text-muted">{t('notAlone.badge')}</dt>
                    <dd>{c.notAlone > 0
                      ? <span className="badge badge-rec"><Icon name="users" size={13} />{t('cases.linked')}</span>
                      : <span className="text-muted">{c.held ? t('cases.waitingMatch') : t('cases.notLinked')}</span>}</dd>
                  </dl>
                  <span className="mt-auto flex items-center justify-between border-t border-line px-5 py-3 text-sm text-muted">
                    {t('cases.sentOn', { date: fmt(c.submittedAt) })}
                    <span className="flex items-center gap-1 font-medium text-primary">{t('cases.open')}<span className="rtl:rotate-180"><Icon name="arrow" size={15} /></span></span>
                  </span>
                </Link>
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </Layout>
  );
}
