import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { Busy, FormError } from './Field';
import { api } from '../lib/api';
import { errorText } from '../lib/errors';

const SCORES = [1, 2, 3, 4, 5] as const;

/**
 * Feedback after a case is closed (HCI evaluation). Native radio buttons, so it works with a keyboard
 * and screen readers. The server stores the rating without the case ID and with the month only.
 */
export function FeedbackCard({ caseId, authKey, given, onDone }: { caseId: string; authKey: string; given: boolean; onDone: () => void }) {
  const { t } = useTranslation();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [thanks, setThanks] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (window.location.hash === '#feedback') ref.current?.scrollIntoView({ block: 'center' }); }, []);

  if (given || thanks) {
    return (
      <section ref={ref} id="feedback" className="card flex items-center gap-3" aria-live="polite">
        <span className="icon-tile sm"><Icon name="check" size={17} /></span>
        <span data-read>{t('feedback.thanks')}</span>
      </section>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) return setError(t('feedback.pick'));
    setBusy(true); setError('');
    try {
      await api(`/reporter/cases/${caseId}/feedback`, { body: { rating, comment: comment.trim() || undefined }, headers: { 'X-Case-Auth': authKey } });
      setThanks(true);
      onDone();
    } catch (x) {
      setError(errorText(x, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section ref={ref} id="feedback" className="card flex scroll-mt-24 flex-col gap-4 !border-primary/40 lg:p-6" aria-labelledby="fb-h">
      <div className="flex flex-col gap-1">
        <h2 id="fb-h" data-read className="text-lg font-bold">{t('feedback.title')}</h2>
        <p data-read className="text-muted">{t('feedback.sub')}</p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">{t('feedback.question')}</legend>
          <div className="grid grid-cols-5 gap-2">
            {SCORES.map((n) => (
              <label key={n} className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-1 py-3 text-center text-sm transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)] ${rating === n ? 'border-primary bg-primary-soft font-semibold text-primary' : 'border-input hover:border-primary'}`}>
                <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => { setRating(n); setError(''); }} className="sr-only" />
                <span className="text-xl font-bold">{n}</span>
                <span className="leading-tight">{t(`feedback.r${n}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">{t('feedback.comment')} <span className="font-normal text-muted">({t('feedback.optional')})</span></span>
          <textarea className="input min-h-24 py-2" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('feedback.commentHint')} />
          <span className="self-end text-xs text-muted" aria-live="polite">{comment.length}/500</span>
        </label>
        <p className="flex items-start gap-2 text-sm text-muted"><Icon name="lock" size={15} />{t('feedback.private')}</p>
        <FormError message={error} />
        <button type="submit" className="btn btn-primary self-start" disabled={busy}>{busy ? <Busy label={t('feedback.sending')} /> : <><Icon name="send" size={17} />{t('feedback.send')}</>}</button>
      </form>
    </section>
  );
}
