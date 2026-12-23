import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Layout } from '../components/Layout';
import { Icon } from '../components/Icon';
import { ReadAloud } from '../components/ReadAloud';
import { HelpNow } from '../components/HelpNow';
import { Reveal } from '../components/Motion';

// Welcome page for visitors (FR-1), design v3: a professional landing page that uses the full width.
const FEATURES = [
  { key: 'f1', icon: 'lock' }, { key: 'f2', icon: 'users' }, { key: 'f3', icon: 'shield' },
  { key: 'f4', icon: 'book' }, { key: 'f5', icon: 'key' }, { key: 'f6', icon: 'check' },
] as const;

export default function Home() {
  const { t } = useTranslation();
  const steps = [
    { icon: 'shield', title: t('home.how.s1'), body: t('home.how.s1b') },
    { icon: 'book', title: t('home.how.s2'), body: t('home.how.s2b') },
    { icon: 'flag', title: t('home.how.s3'), body: t('home.how.s3b') },
  ];
  return (
    <Layout>
      <div className="flex flex-col gap-14 lg:gap-20">
        {/* Hero */}
        <section className="grid items-center gap-10 pt-2 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pt-8">
          <Reveal className="flex flex-col gap-5">
            <span className="eyebrow">{t('home.eyebrow')}</span>
            <h1 data-read className="text-[2rem] leading-[1.15] font-bold tracking-tight text-text lg:text-[3.1rem]">{t('home.title')}</h1>
            <p data-read className="max-w-xl text-lg text-muted">{t('home.lead')}</p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/signup" className="btn btn-primary whitespace-nowrap !px-5"><Icon name="shield" size={19} />{t('home.signup')}</Link>
              <Link to="/login" className="btn btn-outline whitespace-nowrap !px-5">{t('home.login')}</Link>
            </div>
            <ul className="flex flex-col gap-2 pt-2 text-[.95rem] text-text-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
              {(['p1', 'p2', 'p3'] as const).map((k) => (
                <li key={k} data-read className="flex items-center gap-2"><span className="text-primary"><Icon name="check" size={17} stroke={2.6} /></span>{t(`home.privacy.${k}`)}</li>
              ))}
            </ul>
            <ReadAloud />
          </Reveal>
          <Reveal delay={150}><PreviewCard /></Reveal>
        </section>

        {/* How it works */}
        <section aria-labelledby="how-h" className="flex flex-col gap-6">
          <Reveal className="flex flex-col gap-2">
            <span className="eyebrow">{t('home.how.eyebrow')}</span>
            <h2 id="how-h" data-read className="text-2xl font-bold lg:text-[1.75rem]">{t('home.how.title')}</h2>
          </Reveal>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <Reveal as="li" key={i} delay={i * 110} className="card lift flex h-full flex-col gap-3 !p-6">
                <span className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy text-sm font-bold text-on-navy">{i + 1}</span>
                  <span data-read className="text-lg font-semibold">{s.title}</span>
                </span>
                <span data-read className="text-muted">{s.body}</span>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section aria-labelledby="feat-h" className="flex flex-col gap-6">
          <Reveal className="flex flex-col gap-2">
            <span className="eyebrow">{t('home.feat.eyebrow')}</span>
            <h2 id="feat-h" data-read className="text-2xl font-bold lg:text-[1.75rem]">{t('home.feat.title')}</h2>
            <p data-read className="max-w-3xl text-muted">{t('home.feat.sub')}</p>
          </Reveal>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal as="li" key={f.key} delay={(i % 3) * 110} className="card lift flex h-full flex-col gap-3 !p-6">
                <span className="icon-tile"><Icon name={f.icon} size={21} /></span>
                <b data-read className="text-[1.05rem] font-semibold">{t(`home.feat.${f.key}.t`)}</b>
                <span data-read className="text-[.95rem] text-muted">{t(`home.feat.${f.key}.b`)}</span>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* Help and guidance */}
        <Reveal as="section" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <HelpNow />
          <div className="grid gap-4">
            <Link to="/options" className="card lift flex items-center gap-4 !p-6">
              <span className="icon-tile"><Icon name="info" size={21} /></span>
              <span className="flex flex-1 flex-col"><b className="text-[1.05rem] font-semibold">{t('home.options')}</b><span className="text-[.95rem] text-muted">{t('home.optionsSub')}</span></span>
              <span className="text-muted rtl:rotate-180"><Icon name="arrow" size={18} /></span>
            </Link>
            <Link to="/support" className="card lift flex items-center gap-4 !p-6">
              <span className="icon-tile"><Icon name="lifebuoy" size={21} /></span>
              <span className="flex flex-1 flex-col"><b className="text-[1.05rem] font-semibold">{t('home.support')}</b><span className="text-[.95rem] text-muted">{t('home.supportSub')}</span></span>
              <span className="text-muted rtl:rotate-180"><Icon name="arrow" size={18} /></span>
            </Link>
          </div>
        </Reveal>
      </div>
    </Layout>
  );
}

/** An illustration of what a reporter sees: built from the real interface parts, with example values. */
function PreviewCard() {
  const { t } = useTranslation();
  return (
    <div aria-hidden="true" className="relative hidden lg:block">
      <div className="absolute -inset-4 rounded-2xl bg-primary-soft" />
      <span className="absolute -top-7 start-2 z-10 rounded-md bg-navy px-2.5 py-1 text-xs font-semibold tracking-wide text-on-navy uppercase">{t('home.preview.example')}</span>
      <div className="card relative flex flex-col gap-4 !p-6 shadow-lg">
        <div className="flex items-center justify-between">
          <span className="font-mono text-lg font-bold">SS-7K2P-QX4M</span>
          <span className="badge badge-rev">{t('status.UNDER_REVIEW')}</span>
        </div>
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg bg-surface-2 p-3"><div className="text-xs text-muted">{t('home.preview.type')}</div><b>{t('categories.Harassment')}</b></div>
          <div className="rounded-lg bg-surface-2 p-3"><div className="text-xs text-muted">{t('home.preview.mode')}</div><b>{t('mode.ANONYMOUS.title')}</b></div>
          <div className="rounded-lg bg-surface-2 p-3"><div className="text-xs text-muted">{t('home.preview.readers')}</div><b>2</b></div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="h-2.5 w-full rounded bg-surface-2" /><div className="h-2.5 w-11/12 rounded bg-surface-2" /><div className="h-2.5 w-3/4 rounded bg-surface-2" />
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-line p-3 text-sm">
          <span className="text-primary"><Icon name="lock" size={17} /></span>{t('home.preview.locked')}
        </div>
        <div className="flex items-center gap-2 text-sm text-muted"><span className="text-[var(--b-clo)]"><Icon name="check" size={16} stroke={2.6} /></span>{t('home.preview.seal')}</div>
      </div>
    </div>
  );
}
