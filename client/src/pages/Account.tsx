import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Layout } from '../components/Layout';
import { Icon } from '../components/Icon';
import { Busy, FormError, PasswordField } from '../components/Field';
import { ReadAloud } from '../components/ReadAloud';
import { useReporter } from '../auth/ReporterAuth';
import { api } from '../lib/api';
import { errorText } from '../lib/errors';
import { createDecoyKeys, deriveKeys } from '../lib/keys';
import { MIN_PASSWORD } from './Signup';

// My account: the safe ("duress") password. If someone forces the reporter to open SpeakSafe, typing the
// safe password on the normal login page opens an empty, normal-looking space instead of the real one.
export default function Account() {
  const { t } = useTranslation();
  const { session } = useReporter();
  const [me, setMe] = useState<{ pwSalt: string; safePassword: boolean } | null>(null);
  const [current, setCurrent] = useState('');
  const [safe, setSafe] = useState('');
  const [again, setAgain] = useState('');
  const [removeCurrent, setRemoveCurrent] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');

  const load = () => api<{ pwSalt: string; safePassword: boolean }>('/reporter/me').then(setMe).catch((e) => setError(errorText(e, t)));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const turnOn = async (e: FormEvent) => {
    e.preventDefault();
    if (!me) return;
    setError('');
    setNotice('');
    if (safe.length < MIN_PASSWORD) return setError(t('auth.err.passwordShort', { n: MIN_PASSWORD }));
    if (safe !== again) return setError(t('account.mismatch'));
    if (safe === current) return setError(t('account.same'));
    setBusy(t('account.saving'));
    try {
      const [{ authKey }, decoy] = await Promise.all([deriveKeys(current, me.pwSalt), createDecoyKeys(safe, me.pwSalt)]);
      await api('/reporter/safe-password', { method: 'PUT', body: { currentAuthKey: authKey, ...decoy } });
      setCurrent(''); setSafe(''); setAgain('');
      setNotice(me.safePassword ? t('account.changed') : t('account.on'));
      await load();
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy('');
    }
  };

  const turnOff = async (e: FormEvent) => {
    e.preventDefault();
    if (!me) return;
    setError('');
    setNotice('');
    setBusy(t('account.saving'));
    try {
      const { authKey } = await deriveKeys(removeCurrent, me.pwSalt);
      await api('/reporter/safe-password', { method: 'DELETE', body: { currentAuthKey: authKey } });
      setRemoveCurrent('');
      setNotice(t('account.off'));
      await load();
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy('');
    }
  };

  return (
    <Layout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 data-read className="page-title">{t('account.title')}</h1>
          <p data-read className="text-muted">{t('account.loggedInAs', { name: session?.username ?? '' })}</p>
          <ReadAloud />
        </div>
        {notice && <p role="status" className="flex items-center gap-2 font-semibold text-primary"><Icon name="check" size={18} />{notice}</p>}
        <FormError message={error} />

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="card flex flex-col gap-4 lg:p-6" aria-labelledby="safe-h">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="safe-h" data-read className="flex items-center gap-2 text-xl font-bold"><Icon name="shield" size={22} />{t('account.safeTitle')}</h2>
            {me && <span className={`badge ${me.safePassword ? 'badge-clo' : 'badge-rev'}`}>{me.safePassword ? t('account.statusOn') : t('account.statusOff')}</span>}
          </div>
          <p data-read>{t('account.safeWhat')}</p>
          <ol className="flex flex-col gap-2">
            {(['s1', 's2', 's3'] as const).map((k, i) => (
              <li key={k} className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">{i + 1}</span><span data-read>{t(`account.${k}`)}</span></li>
            ))}
          </ol>
          <div className="card-soft flex flex-col gap-2 text-[.95rem]">
            <b data-read>{t('account.limitsTitle')}</b>
            <ul className="flex list-disc flex-col gap-1 ps-5">
              {(['l1', 'l2', 'l3'] as const).map((k) => <li key={k} data-read>{t(`account.${k}`)}</li>)}
            </ul>
          </div>

          {!me ? <p className="text-muted"><Busy label={t('account.loading')} /></p> : (
            <form onSubmit={turnOn} className="flex flex-col gap-4 border-t border-line pt-4" noValidate>
              <h3 className="font-bold">{me.safePassword ? t('account.changeTitle') : t('account.setTitle')}</h3>
              <PasswordField label={t('account.current')} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
              <PasswordField label={t('account.safe')} hint={t('account.safeHint')} value={safe} onChange={(e) => setSafe(e.target.value)} autoComplete="new-password" required />
              <PasswordField label={t('account.again')} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required />
              <button type="submit" className="btn btn-primary self-start" disabled={!!busy || !current || !safe}>{busy ? <Busy label={busy} /> : <><Icon name="shield" size={18} />{me.safePassword ? t('account.changeBtn') : t('account.setBtn')}</>}</button>
            </form>
          )}

          {me?.safePassword && (
            <form onSubmit={turnOff} className="flex flex-col gap-3 border-t border-line pt-4" noValidate>
              <h3 className="font-bold">{t('account.offTitle')}</h3>
              <PasswordField label={t('account.current')} value={removeCurrent} onChange={(e) => setRemoveCurrent(e.target.value)} autoComplete="current-password" required />
              <button type="submit" className="btn btn-outline self-start" disabled={!!busy || !removeCurrent}>{t('account.offBtn')}</button>
            </form>
          )}
        </section>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-24">
          <section className="card flex flex-col gap-3">
            <span className="eyebrow">{t('account.yourSpace')}</span>
            <span className="flex items-center gap-3"><span className="icon-tile sm"><Icon name="users" size={17} /></span><b className="font-mono" dir="ltr">{session?.username}</b></span>
            <span className="text-sm text-muted">{t('account.noPersonal')}</span>
          </section>
          <section className="card flex items-start gap-3">
            <span className="icon-tile sm"><Icon name="key" size={17} /></span>
            <span className="flex flex-col gap-1">
              <b data-read>{t('account.wordsTitle')}</b>
              <span data-read className="text-[.95rem] text-muted">{t('account.wordsBody')}</span>
            </span>
          </section>
          <Link to="/space" className="btn btn-outline self-start"><span className="rtl:rotate-180"><Icon name="back" size={18} /></span>{t('placeholder.back')}</Link>
        </aside>
        </div>
      </div>
    </Layout>
  );
}
