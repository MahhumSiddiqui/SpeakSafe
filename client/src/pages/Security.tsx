import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Layout } from '../components/Layout';
import { Icon } from '../components/Icon';
import { Busy, FormError } from '../components/Field';
import { ReadAloud } from '../components/ReadAloud';
import { ScoreRing } from '../components/ScoreRing';
import { Reveal } from '../components/Motion';
import { useDisplay } from '../display/DisplayProvider';
import { api } from '../lib/api';
import { errorText } from '../lib/errors';
import { deriveKeys, normalizePhrase } from '../lib/keys';
import { useSecurity, type CheckId } from '../lib/security';

const ICON: Record<CheckId, 'shield' | 'key' | 'users' | 'eye'> = { safe: 'shield', words: 'key', sessions: 'users', tab: 'eye' };
const ALWAYS = [
  { k: 'a1', icon: 'lock' }, { k: 'a2', icon: 'globe' }, { k: 'a3', icon: 'clock' }, { k: 'a4', icon: 'x' }, { k: 'a5', icon: 'check' },
] as const;

// Security checkup: shows how well the private space is protected and fixes each gap in one step.
// Nothing on this page is visible to the committee or the admin.
export default function Security() {
  const { t, i18n } = useTranslation();
  const { update } = useDisplay();
  const { info, items, done, total, level, error, reload } = useSecurity();
  const [words, setWords] = useState('');
  const [openWords, setOpenWords] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const fmt = (d: string) => new Date(d).toLocaleString(i18n.language === 'ur' ? 'ur-PK' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fmtDay = (d: string) => new Date(d).toLocaleDateString(i18n.language === 'ur' ? 'ur-PK' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const others = info?.sessions.filter((s) => !s.current).length ?? 0;

  const checkWords = async (e: FormEvent) => {
    e.preventDefault();
    if (!info) return;
    setErr(''); setNotice('');
    const phrase = normalizePhrase(words);
    if (phrase.split(' ').length !== 6) return setErr(t('security.words.count'));
    setBusy('words');
    try {
      // The words never leave this device: only a check value derived from them (Argon2id) is sent.
      const { authKey } = await deriveKeys(phrase, info.recSalt);
      await api('/reporter/security/recovery-check', { body: { recAuthKey: authKey } });
      setWords(''); setOpenWords(false);
      setNotice(t('security.words.ok'));
      await reload();
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy('');
    }
  };

  const signOutOthers = async () => {
    setErr(''); setNotice(''); setBusy('sessions');
    try {
      await api('/reporter/security/sign-out-others', { method: 'POST' });
      setNotice(t('security.sessions.ok'));
      await reload();
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy('');
    }
  };

  const describe = (id: CheckId, isDone: boolean) => {
    if (id === 'words' && isDone && info?.recoveryCheckedAt) return t('security.words.doneOn', { date: fmtDay(info.recoveryCheckedAt) });
    if (id === 'sessions' && !isDone) return t('security.sessions.others', { count: others });
    return t(`security.${id}.b`);
  };

  const fix = (id: CheckId) => {
    if (id === 'safe') return <Link to="/account" className="btn btn-primary btn-sm">{t('security.safe.fix')}</Link>;
    if (id === 'words') return <button type="button" className="btn btn-primary btn-sm" aria-expanded={openWords} onClick={() => setOpenWords((o) => !o)}>{t('security.words.fix')}</button>;
    if (id === 'sessions') return <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={signOutOthers}>{busy === 'sessions' ? <Busy label={t('security.working')} /> : t('security.sessions.fix')}</button>;
    return <button type="button" className="btn btn-primary btn-sm" onClick={() => update({ discreetTab: true })}>{t('security.tab.fix')}</button>;
  };

  return (
    <Layout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 data-read className="page-title">{t('security.title')}</h1>
          <p data-read className="max-w-3xl text-muted">{t('security.sub')}</p>
          <ReadAloud />
        </div>
        {notice && <p role="status" className="flex items-center gap-2 font-semibold text-[var(--b-clo)]"><Icon name="check" size={18} />{notice}</p>}
        <FormError message={err || (error ? errorText(error, t) : '')} />

        {!items || !info ? <p className="text-muted"><Busy label={t('security.loading')} /></p> : (
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-4">
              <Reveal as="section" className="card flex flex-col items-start gap-5 sm:flex-row sm:items-center lg:!p-6" aria-labelledby="score-h">
                <ScoreRing done={done} total={total} size={104} label={t('security.score', { done, total })} />
                <span className="flex flex-col gap-1">
                  <span className={`badge self-start ${level === 'good' ? 'badge-clo' : level === 'ok' ? 'badge-rec' : 'badge-rev'}`}>{t(`security.level.${level}`)}</span>
                  <h2 id="score-h" data-read className="text-xl font-bold">{t('security.score', { done, total })}</h2>
                  <span data-read className="text-muted">{done === total ? t('security.allDone') : t('security.nextStep')}</span>
                </span>
              </Reveal>

              <ul className="flex flex-col gap-3">
                {items.map((it, i) => (
                  <Reveal as="li" key={it.id} delay={i * 80} className={`card flex flex-col gap-3 ${it.done ? '' : '!border-[var(--b-rev)]/40'}`}>
                    <div className="flex flex-wrap items-start gap-4">
                      <span className={`icon-tile ${it.done ? '' : 'accent'}`}><Icon name={ICON[it.id]} size={20} /></span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <b data-read className="text-[1.05rem] font-semibold">{t(it.done ? `security.${it.id}.done` : `security.${it.id}.t`)}</b>
                          {it.id === 'tab' && <span className="badge badge-pend">{t('security.thisDevice')}</span>}
                        </span>
                        <span data-read className="text-[.95rem] text-muted">{describe(it.id, it.done)}</span>
                      </span>
                      {it.done
                        ? <span className="flex items-center gap-1.5 self-center text-sm font-semibold text-[var(--b-clo)]"><Icon name="check" size={18} stroke={2.6} />{t('security.done')}</span>
                        : <span className="self-center">{fix(it.id)}</span>}
                    </div>
                    {it.id === 'words' && it.done && !openWords && (
                      <button type="button" className="self-start text-sm font-semibold text-primary underline" onClick={() => setOpenWords(true)}>{t('security.words.again')}</button>
                    )}
                    {it.id === 'words' && openWords && (
                      <form onSubmit={checkWords} className="flex flex-col gap-3 border-t border-line pt-4" noValidate>
                        <label htmlFor="rec-words" className="font-semibold">{t('security.words.label')}</label>
                        <textarea id="rec-words" className="input min-h-24 py-2 font-mono" dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false}
                          value={words} onChange={(e) => setWords(e.target.value)} placeholder={t('security.words.placeholder')} />
                        <span className="flex items-center gap-2 text-sm text-muted"><Icon name="lock" size={15} />{t('security.words.private')}</span>
                        <span className="flex flex-wrap gap-2">
                          <button type="submit" className="btn btn-primary" disabled={!!busy || !words.trim()}>{busy === 'words' ? <Busy label={t('security.words.checking')} /> : t('security.words.check')}</button>
                          <button type="button" className="btn btn-quiet" onClick={() => { setOpenWords(false); setWords(''); }}>{t('common.cancel')}</button>
                        </span>
                      </form>
                    )}
                  </Reveal>
                ))}
              </ul>
            </div>

            <aside className="flex flex-col gap-4 xl:sticky xl:top-24">
              <Reveal as="section" delay={100} className="card flex flex-col gap-3" aria-labelledby="dev-h">
                <h2 id="dev-h" className="section-title">{t('security.devices.title')}</h2>
                <ul className="flex flex-col divide-y divide-line">
                  {info.sessions.map((s, i) => (
                    <li key={i} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span className="icon-tile sm"><Icon name={s.current ? 'check' : 'users'} size={16} /></span>
                      <span className="flex flex-col text-[.95rem]">
                        <b>{s.current ? t('security.devices.this') : t('security.devices.other')}</b>
                        <span className="text-sm text-muted">{t('security.devices.since', { date: fmt(s.createdAt) })}</span>
                        <span className="text-sm text-muted">{t('security.devices.seen', { date: fmt(s.lastSeenAt) })}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <span className="text-xs text-muted">{t('security.devices.note')}</span>
              </Reveal>
              <Reveal as="section" delay={180} className="card flex flex-col gap-3" aria-labelledby="always-h">
                <h2 id="always-h" className="section-title">{t('security.always.title')}</h2>
                <ul className="flex flex-col gap-2.5 text-[.95rem]">
                  {ALWAYS.map((a) => (
                    <li key={a.k} className="flex items-start gap-3"><span className="icon-tile sm"><Icon name={a.icon} size={16} /></span><span data-read>{t(`security.always.${a.k}`)}</span></li>
                  ))}
                </ul>
              </Reveal>
            </aside>
          </div>
        )}
      </div>
    </Layout>
  );
}
