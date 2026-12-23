import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { useTranslation } from 'react-i18next';
import { QuickExit } from './QuickExit';
import { Icon, Logo } from './Icon';
import { DisplayPanel } from '../display/DisplayPanel';
import { useIdleLock, useReporter } from '../auth/ReporterAuth';
import { useDisplay, type Theme } from '../display/DisplayProvider';
import { useUnread } from '../lib/unread';
import { NotificationBell } from './Notifications';

const THEME_ICONS: { id: Theme; icon: string }[] = [
  { id: 'light', icon: 'sun' },
  { id: 'dark', icon: 'moon' },
  { id: 'eyecare', icon: 'eye' },
];

// Light / Dark / Eye care, always visible on wider screens (on phones they are in the Display panel).
function ThemeSwitch() {
  const { t } = useTranslation();
  const { prefs, update } = useDisplay();
  return (
    <div role="radiogroup" aria-label={t('display.colours')} className="hidden items-center gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5 xl:flex">
      {THEME_ICONS.map((x) => (
        <button key={x.id} type="button" role="radio" aria-checked={prefs.theme === x.id} onClick={() => update({ theme: x.id })}
          className={`flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium ${prefs.theme === x.id ? 'bg-surface text-text shadow-sm ring-1 ring-line' : 'text-muted hover:text-text'}`}>
          <Icon name={x.icon} size={16} />
          {t(`display.theme.${x.id}`)}
        </button>
      ))}
    </div>
  );
}

const NAV = [
  { to: '/space', icon: 'home', key: 'nav.home' },
  { to: '/cases', icon: 'folder', key: 'nav.cases' },
  { to: '/journal', icon: 'book', key: 'nav.journal' },
  { to: '/support', icon: 'lifebuoy', key: 'nav.support' },
] as const;

function LanguageToggle() {
  const { i18n } = useTranslation();
  const toUrdu = i18n.language !== 'ur';
  return (
    <button type="button" onClick={() => i18n.changeLanguage(toUrdu ? 'ur' : 'en')} lang={toUrdu ? 'ur' : 'en'}
      className="btn btn-outline btn-sm !min-w-[3.25rem] whitespace-nowrap !px-2.5">
      {toUrdu ? 'اردو' : 'English'}
    </button>
  );
}

function IdleWarning() {
  const { t } = useTranslation();
  const { warning, stay } = useIdleLock();
  const { logout } = useReporter();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (warning && !d.open) d.showModal();
    if (!warning && d.open) d.close();
  }, [warning]);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="idle-title" onCancel={(e) => { e.preventDefault(); stay(); }}>
      <div className="flex flex-col gap-4 p-6">
        <h2 id="idle-title" className="text-xl font-bold">{t('idle.title')}</h2>
        <p className="text-muted">{t('idle.body')}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-quiet" onClick={logout}>{t('nav.logout')}</button>
          <button type="button" className="btn btn-primary" onClick={stay}>{t('idle.stay')}</button>
        </div>
      </div>
    </dialog>
  );
}

// UI-3: every reporter page has Quick exit, language, Display & reading; logged-in pages add navigation.
// Design v3: logged-in pages use a navy sidebar and a white top bar; visitors get a site header and footer.
export function Layout({ children, reporter = true, narrow = false, focus = false }: { children: ReactNode; reporter?: boolean; narrow?: boolean; focus?: boolean }) {
  const { t } = useTranslation();
  const { status, logout, session } = useReporter();
  const [displayOpen, setDisplayOpen] = useState(false);
  const loggedIn = reporter && status === 'in';
  const unread = useUnread(loggedIn ? session?.masterKey : undefined);
  const badge = (to: string) => (to === '/cases' && unread?.total ? <span className="count ms-auto" aria-label={`${unread.total} new`}>{unread.total}</span> : null);
  const sideLink = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center gap-3 rounded-lg px-3 text-[.95rem] font-medium no-underline ${isActive ? 'bg-navy-2 text-on-navy' : 'text-on-navy-muted hover:bg-navy-2 hover:text-on-navy'}`;

  const tools = (
    <div className="ms-auto flex items-center justify-end gap-1.5">
      {loggedIn && <NotificationBell />}
      {reporter && <LanguageToggle />}
      <ThemeSwitch />
      <button type="button" className="btn btn-sm btn-outline !px-3 whitespace-nowrap" onClick={() => setDisplayOpen(true)} aria-haspopup="dialog" title={t('display.title')}>
        <Icon name="sun" size={17} />
        <span className="hidden sm:inline">{t('display.button')}</span>
      </button>
      {reporter && <QuickExit />}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg text-text">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:p-3">
        {t('a11y.skip')}
      </a>

      {loggedIn && (
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy px-3 py-5 text-on-navy md:flex">
          <Link to="/space" className="mb-6 flex min-h-11 items-center gap-2.5 px-3 text-lg font-bold text-on-navy no-underline">
            <Logo onNavy />
            {t('app.name')}
          </Link>
          <p className="eyebrow mb-2 px-3 !text-on-navy-muted">{t('nav.label')}</p>
          <nav aria-label={t('nav.label')} className="flex flex-col gap-1">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={sideLink}>
                <Icon name={n.icon} size={19} />
                {t(n.key)}
                {badge(n.to)}
              </NavLink>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-1 border-t border-white/10 pt-4">
            <NavLink to="/security" className={sideLink}><Icon name="shield" size={19} />{t('nav.security')}</NavLink>
            <NavLink to="/account" className={sideLink}><Icon name="key" size={19} />{t('nav.account')}</NavLink>
            <Link to="/break" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[.95rem] font-medium text-on-navy-muted no-underline hover:bg-navy-2 hover:text-on-navy"><Icon name="pause" size={19} />{t('space.break')}</Link>
            <button type="button" onClick={logout} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-start text-[.95rem] font-medium text-on-navy-muted hover:bg-navy-2 hover:text-on-navy"><Icon name="logout" size={19} />{t('nav.logout')}</button>
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
          <div className={`flex min-h-16 items-center gap-3 px-4 py-2 ${loggedIn ? 'lg:px-8' : 'mx-auto w-full max-w-7xl lg:px-8'}`}>
            <Link to={loggedIn ? '/space' : '/'} className={`flex min-h-11 items-center gap-2.5 text-lg font-bold whitespace-nowrap text-text no-underline ${loggedIn ? 'md:hidden' : ''}`}>
              <Logo />
              <span className="sr-only min-[440px]:not-sr-only">{t('app.name')}</span>
            </Link>
            {reporter && !loggedIn && (
              <nav aria-label={t('nav.site')} className="ms-6 hidden items-center gap-1 lg:flex">
                <NavLink to="/options" className={({ isActive }) => `rounded-md px-3 py-2 text-[.95rem] font-medium no-underline ${isActive ? 'text-primary' : 'text-text-2 hover:text-primary'}`}>{t('home.options')}</NavLink>
                <NavLink to="/support" className={({ isActive }) => `rounded-md px-3 py-2 text-[.95rem] font-medium no-underline ${isActive ? 'text-primary' : 'text-text-2 hover:text-primary'}`}>{t('home.support')}</NavLink>
              </nav>
            )}
            {tools}
          </div>
        </header>

        <main id="main" className={`page-in w-full min-w-0 flex-1 px-4 pt-6 pb-12 lg:pt-8 ${loggedIn ? 'lg:px-8' : 'mx-auto lg:px-8'} ${narrow ? 'mx-auto max-w-xl' : loggedIn ? 'max-w-[90rem]' : 'max-w-7xl'}`}>{children}</main>

        <footer className={`border-t border-line bg-surface ${loggedIn && !focus ? 'pb-20 md:pb-0' : ''}`}>
          <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 text-sm text-muted ${loggedIn ? 'lg:px-8' : 'mx-auto max-w-7xl lg:px-8'}`}>
            <span>© 2026 {t('app.name')} · {t('footer.exitHint')}</span>
            <span className="flex flex-wrap items-center gap-4">
              {loggedIn ? (
                <>
                  <Link to="/security" className="underline md:hidden">{t('nav.security')}</Link>
                  <Link to="/account" className="underline md:hidden">{t('nav.account')}</Link>
                  <button type="button" onClick={logout} className="underline md:hidden">{t('nav.logout')}</button>
                </>
              ) : reporter && (
                <>
                  <Link to="/options" className="hover:text-text">{t('home.options')}</Link>
                  <Link to="/support" className="hover:text-text">{t('home.support')}</Link>
                  <Link to="/staff/login" className="hover:text-text">{t('header.staff')}</Link>
                </>
              )}
            </span>
          </div>
        </footer>
      </div>

      {loggedIn && !focus && (
        <nav aria-label={t('nav.label')} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface px-1 pt-1.5 pb-2.5 md:hidden">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `relative flex flex-col items-center gap-0.5 py-1.5 text-xs font-semibold no-underline ${isActive ? 'text-primary' : 'text-muted'}`}>
              {n.to === '/cases' && !!unread?.total && <span className="count absolute end-[22%] top-0 !h-[1.1rem] !min-w-[1.1rem] !text-[.65rem]">{unread.total}</span>}
              <Icon name={n.icon} size={22} />
              {t(n.key)}
            </NavLink>
          ))}
        </nav>
      )}

      <DisplayPanel open={displayOpen} onClose={() => setDisplayOpen(false)} />
      {loggedIn && <IdleWarning />}
    </div>
  );
}
