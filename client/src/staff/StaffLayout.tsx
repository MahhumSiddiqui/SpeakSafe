import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { Icon, Logo } from '../components/Icon';
import { DisplayPanel } from '../display/DisplayPanel';
import { useDisplay, type Theme } from '../display/DisplayProvider';
import { STAFF_IDLE_MS, useStaff, useStaffIdle } from './StaffAuth';

// Committee and admin pages are in English (the reporter side is bilingual), always left-to-right.
function useEnglishLtr() {
  useEffect(() => {
    const r = document.documentElement;
    const prev = { lang: r.lang, dir: r.dir };
    r.lang = 'en';
    r.dir = 'ltr';
    return () => { r.lang = prev.lang; r.dir = prev.dir; };
  }, []);
}

const THEMES: { id: Theme; icon: string; label: string }[] = [
  { id: 'light', icon: 'sun', label: 'Light' },
  { id: 'dark', icon: 'moon', label: 'Dark' },
  { id: 'eyecare', icon: 'eye', label: 'Eye care' },
];

function IdleDialog() {
  const { warn, stay } = useStaffIdle();
  const { logout } = useStaff();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (warn && !d.open) d.showModal();
    if (!warn && d.open) d.close();
  }, [warn]);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="sidle" onCancel={(e) => { e.preventDefault(); stay(); }}>
      <div className="flex flex-col gap-4 p-6">
        <h2 id="sidle" className="text-xl font-bold">You'll be signed out in 1 minute</h2>
        <p className="text-muted">For security, committee sessions end after {STAFF_IDLE_MS / 60000} minutes without activity. Nothing you saved will be lost.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-quiet" onClick={() => logout()}>Sign out</button>
          <button type="button" className="btn btn-primary" onClick={stay}>Stay signed in</button>
        </div>
      </div>
    </dialog>
  );
}

export function StaffLayout({ children, wide = true }: { children: ReactNode; wide?: boolean }) {
  useEnglishLtr();
  const { me, logout, status } = useStaff();
  const { prefs, update } = useDisplay();
  const [display, setDisplay] = useState(false);
  const signedIn = status === 'in' && me;
  const nav = (me?.role === 'ADMIN'
    ? [
        { to: '/admin', icon: 'users', label: 'Accounts' },
        { to: '/admin/categories', icon: 'folder', label: 'Categories' },
        { to: '/admin/audit', icon: 'shield', label: 'Audit log' },
        { to: '/admin/stats', icon: 'chart', label: 'Statistics' },
        { to: '/admin/announcements', icon: 'info', label: 'Announcements' },
      ]
    : [{ to: '/staff', icon: 'folder', label: 'My cases' }]).concat([{ to: '/staff/account', icon: 'key', label: 'My account' }]);

  const home = signedIn ? (me.role === 'ADMIN' ? '/admin' : '/staff') : '/staff/login';
  const area = me?.role === 'ADMIN' ? 'Admin console' : 'Committee';
  return (
    <div className="flex min-h-screen bg-bg text-text">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:p-3">Skip to main content</a>
      {signedIn && (
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy px-3 py-5 text-on-navy md:flex">
          <Link to={home} className="mb-1 flex min-h-11 items-center gap-2.5 px-3 text-lg font-bold text-on-navy no-underline"><Logo onNavy />SpeakSafe</Link>
          <p className="mb-6 px-3 text-sm text-on-navy-muted">{area}</p>
          <p className="eyebrow mb-2 px-3 !text-on-navy-muted">Menu</p>
          <nav aria-label={area} className="flex flex-col gap-1">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 text-[.95rem] font-medium no-underline ${isActive ? 'bg-navy-2 text-on-navy' : 'text-on-navy-muted hover:bg-navy-2 hover:text-on-navy'}`}>
                <Icon name={n.icon} size={19} />{n.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-3 border-t border-white/10 px-3 pt-4">
            <span className="flex items-center gap-1.5 text-xs text-on-navy-muted"><Icon name="clock" size={14} />Signs out after 15 min idle</span>
            <button type="button" className="flex min-h-11 items-center gap-3 rounded-lg text-start text-[.95rem] font-medium text-on-navy-muted hover:text-on-navy" onClick={() => logout()}><Icon name="logout" size={19} />Sign out</button>
          </div>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
          <div className={`flex min-h-16 items-center gap-3 px-4 py-2 lg:px-8 ${signedIn ? '' : 'mx-auto w-full max-w-7xl'}`}>
            <Link to={home} className={`flex min-h-11 items-center gap-2 font-bold text-text no-underline ${signedIn ? 'md:hidden' : ''}`}>
              <Logo /> SpeakSafe <span className="hidden font-medium text-muted sm:inline">· {area}</span>
            </Link>
            <div className="ms-auto flex items-center gap-2">
              <div role="radiogroup" aria-label="Colours" className="hidden items-center gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5 xl:flex">
                {THEMES.map((x) => (
                  <button key={x.id} type="button" role="radio" aria-checked={prefs.theme === x.id} onClick={() => update({ theme: x.id })}
                    className={`flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium ${prefs.theme === x.id ? 'bg-surface text-text shadow-sm ring-1 ring-line' : 'text-muted hover:text-text'}`}>
                    <Icon name={x.icon} size={16} />{x.label}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-outline btn-sm !px-3" aria-label="Display" onClick={() => setDisplay(true)}><Icon name="sun" size={17} /><span className="hidden sm:inline">Display</span></button>
              {signedIn && (
                <>
                  <span className="ms-1 flex items-center gap-2 border-s border-line ps-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-sm font-bold text-on-navy">{me.displayName.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>
                    <span className="hidden flex-col leading-tight sm:flex"><span className="text-sm font-semibold">{me.displayName}</span><span className="text-xs text-muted">{me.role === 'ADMIN' ? 'Administrator' : 'Committee member'}</span></span>
                  </span>
                  <button type="button" className="btn btn-outline btn-sm whitespace-nowrap md:hidden" onClick={() => logout()}><Icon name="logout" size={16} />Sign out</button>
                </>
              )}
            </div>
          </div>
        </header>
        {signedIn && (
          <nav aria-label={area} className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-1.5 md:hidden">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end className={({ isActive }) => `flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium no-underline ${isActive ? 'bg-primary-soft text-primary' : 'text-text-2'}`}>
                <Icon name={n.icon} size={17} />{n.label}
              </NavLink>
            ))}
          </nav>
        )}
        <main id="main" className={`w-full min-w-0 flex-1 px-4 py-6 lg:px-8 lg:py-8 ${wide ? 'max-w-[90rem]' : 'mx-auto max-w-xl'}`}>{children}</main>
      </div>
      <DisplayPanel open={display} onClose={() => setDisplay(false)} />
      {signedIn && <IdleDialog />}
    </div>
  );
}
