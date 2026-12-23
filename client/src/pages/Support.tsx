import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Layout } from '../components/Layout';
import { Icon } from '../components/Icon';
import { ReadAloud } from '../components/ReadAloud';
import { useReporter } from '../auth/ReporterAuth';
import { Reveal } from '../components/Motion';

// Support directory, filtered by type of concern. Every number below was checked on November 14, 2026
// against the provider's own page (or a primary source):
//   Police 15, Rescue 1122, Ministry of Human Rights 1099 (mohr.gov.pk)
//   FOSPAH 03444 367 367, info@fospah.gov.pk (fospah.gov.pk)
//   Punjab Commission on the Status of Women helpline 1043, 24/7 (pcsw.punjab.gov.pk)
//   Sindh Women Development Department helpline 1094 (UNFPA Pakistan brief, 2024)
//   Digital Rights Foundation Cyber Harassment Helpline 0800-39393, daily 9am to 5pm (digitalrightsfoundation.pk)
//   Madadgaar National Helpline 1098, run by LHRLA (Child Helpline International)
// Numbers change: re-check them before any real deployment.
type Filter = 'all' | 'danger' | 'harassment' | 'online' | 'workplace' | 'campus' | 'discrimination' | 'children';
const FILTERS: Filter[] = ['all', 'danger', 'harassment', 'online', 'workplace', 'campus', 'discrimination', 'children'];

interface Service {
  key: string;
  tags: Filter[];
  phones?: string[];
  email?: string;
  web?: string;
  urgent?: boolean;
}
const SERVICES: Service[] = [
  { key: 'emergency', tags: ['danger'], phones: ['15', '1122'], urgent: true },
  { key: 'campus', tags: ['campus', 'harassment', 'discrimination'] },
  { key: 'fospah', tags: ['workplace', 'harassment'], phones: ['03444 367 367'], email: 'info@fospah.gov.pk', web: 'https://fospah.gov.pk' },
  { key: 'pcsw', tags: ['harassment', 'workplace', 'discrimination'], phones: ['1043'] },
  { key: 'sindh', tags: ['harassment', 'discrimination'], phones: ['1094'] },
  { key: 'drf', tags: ['online', 'harassment'], phones: ['0800-39393'], email: 'helpdesk@digitalrightsfoundation.pk', web: 'https://digitalrightsfoundation.pk' },
  { key: 'humanRights', tags: ['discrimination', 'harassment', 'children'], phones: ['1099'] },
  { key: 'madadgaar', tags: ['children', 'harassment'], phones: ['1098'] },
];

export default function Support() {
  const { t } = useTranslation();
  const { status } = useReporter();
  const [filter, setFilter] = useState<Filter>('all');
  const shown = SERVICES.filter((s) => filter === 'all' || s.tags.includes(filter));
  return (
    <Layout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 data-read className="page-title">{t('support.title')}</h1>
          <p data-read className="max-w-3xl text-muted">{t('support.sub')}</p>
          <ReadAloud />
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 lg:sticky lg:top-24">
        <fieldset className="lg:card lg:!p-3">
          <legend className="eyebrow mb-2 lg:px-2 lg:pt-1">{t('support.filter')}</legend>
          <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {FILTERS.map((f) => (
              <button key={f} type="button" className="pill lg:!min-h-10 lg:justify-start lg:!border-0 lg:!px-3 lg:aria-[pressed=false]:!bg-transparent" aria-pressed={filter === f} onClick={() => setFilter(f)}>{t(`support.f.${f}`)}</button>
            ))}
          </div>
        </fieldset>
        <p role="status" className="text-sm text-muted lg:px-2">{t('support.count', { count: shown.length })}</p>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
        <ul className="grid gap-4 xl:grid-cols-2">
          {shown.map((s, i) => (
            <Reveal as="li" key={s.key} delay={(i % 2) * 90} className={`card lift flex h-full flex-col gap-3 ${s.urgent ? '!border-accent/50 !bg-accent-soft xl:col-span-2' : ''}`}>
              <div className="flex items-start gap-3">
                <span className={`icon-tile sm ${s.urgent ? 'accent !bg-surface' : ''}`}><Icon name={s.urgent ? 'phone' : s.key === 'campus' ? 'grad' : s.key === 'drf' ? 'globe' : 'lifebuoy'} size={18} /></span>
                <span className="flex flex-1 flex-col">
                  <b data-read className={s.urgent ? 'text-accent' : ''}>{t(`support.s.${s.key}.name`)}</b>
                  <span data-read className="text-sm text-muted">{t(`support.s.${s.key}.by`)}</span>
                </span>
              </div>
              <p data-read>{t(`support.s.${s.key}.what`)}</p>
              {t(`support.s.${s.key}.when`, { defaultValue: '' }) && (
                <span className="flex items-center gap-1.5 text-sm text-muted"><Icon name="clock" size={14} />{t(`support.s.${s.key}.when`)}</span>
              )}
              <div className="mt-auto flex flex-wrap gap-2 pt-1">
                {s.phones?.map((p) => (
                  <a key={p} href={`tel:${p.replace(/[^\d]/g, '')}`} className="btn btn-primary btn-sm no-underline"><Icon name="phone" size={16} /><span dir="ltr">{p}</span></a>
                ))}
                {s.email && <a href={`mailto:${s.email}`} className="btn btn-outline btn-sm no-underline"><Icon name="mail" size={16} /><span dir="ltr">{s.email}</span></a>}
                {s.web && <a href={s.web} target="_blank" rel="noopener noreferrer" className="btn btn-quiet btn-sm no-underline"><Icon name="link" size={16} />{t('support.website')}</a>}
                {s.key === 'campus' && (
                  <Link to={status === 'in' ? '/report' : '/signup'} className="btn btn-primary btn-sm no-underline"><Icon name="send" size={16} />{t('support.reportHere')}</Link>
                )}
              </div>
            </Reveal>
          ))}
        </ul>

        <div className="card-soft flex items-start gap-3 text-[.95rem]">
          <span className="icon-tile sm !bg-surface"><Icon name="eye" size={18} /></span>
          <span data-read>{t('support.privacy')}</span>
        </div>
        <p className="text-sm text-muted">{t('support.checked', { date: 'November 14, 2026' })}</p>
        </div>
        </div>
      </div>
    </Layout>
  );
}
