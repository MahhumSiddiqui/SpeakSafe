import { useEffect, useState, type FormEvent } from 'react';
import { StaffLayout } from '../StaffLayout';
import { Busy, FormError } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { api, ApiError } from '../../lib/api';
import { AdminNote } from './Users';

interface A { id: string; title: string; body: string; important: boolean; active: boolean; createdAt: string; by: string }
const msg = (e: unknown) => (e instanceof ApiError && !e.message.startsWith('errors.') ? e.message : 'Something went wrong. Please try again.');
const date = (d: string) => new Date(d).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// Announcements: short notices reporters see at the top of My space and in their notifications.
// Plain text only (shown as text, never as HTML), so a notice can't carry scripts or tracking links.
export default function Announcements() {
  const [rows, setRows] = useState<A[] | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [important, setImportant] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = () => api<A[]>('/admin/announcements').then(setRows).catch((e) => { setError(msg(e)); setRows([]); });
  useEffect(() => { load(); }, []);

  const post = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setNotice(''); setBusy('post');
    try {
      await api('/admin/announcements', { body: { title, body, important } });
      setTitle(''); setBody(''); setImportant(false);
      setNotice('Announcement posted. Reporters will see it the next time they open My space.');
      await load();
    } catch (x) { setError(msg(x)); } finally { setBusy(''); }
  };
  const toggle = async (a: A) => {
    setError(''); setNotice(''); setBusy(a.id);
    try { await api(`/admin/announcements/${a.id}/active`, { method: 'PUT', body: { active: !a.active } }); await load(); }
    catch (x) { setError(msg(x)); } finally { setBusy(''); }
  };

  return (
    <StaffLayout>
      <div className="flex flex-col gap-6">
        <div><h1 className="page-title">Announcements</h1><p className="text-muted">Short notices for reporters, for example office hours or a holiday. They appear at the top of My space and in reporters' notifications.</p></div>
        <AdminNote />
        {notice && <p role="status" className="flex items-center gap-2 font-semibold text-[var(--b-clo)]"><Icon name="check" size={18} />{notice}</p>}
        <FormError message={error} />
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <form onSubmit={post} className="card flex flex-col gap-4 lg:p-6" noValidate>
            <h2 className="section-title">New announcement</h2>
            <label className="flex flex-col gap-1.5"><span className="font-semibold">Title</span>
              <input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Committee office closed on Friday" />
            </label>
            <label className="flex flex-col gap-1.5"><span className="font-semibold">Message</span>
              <textarea className="input min-h-32 py-2" value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} placeholder="Replies may take one extra working day. In an emergency, call 15." />
              <span className="self-end text-xs text-muted">{body.length}/1000</span>
            </label>
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--primary)]" checked={important} onChange={(e) => setImportant(e.target.checked)} />
              <span><b>Mark as important</b><span className="block text-sm text-muted">Shown with a red border. Use it rarely, so it still gets attention.</span></span>
            </label>
            <p className="flex items-start gap-2 text-sm text-muted"><Icon name="info" size={16} />Plain text only. Don't include names or case details: every reporter can see announcements.</p>
            <button type="submit" className="btn btn-primary self-start" disabled={busy === 'post' || !title.trim() || !body.trim()}>{busy === 'post' ? <Busy label="Posting…" /> : <><Icon name="send" size={17} />Post announcement</>}</button>
          </form>

          <section className="flex flex-col gap-3" aria-labelledby="list-h">
            <h2 id="list-h" className="section-title">Posted</h2>
            {!rows ? <p className="text-muted"><Busy label="Loading…" /></p> : rows.length === 0 ? (
              <div className="card-soft py-8 text-center text-muted">No announcements yet.</div>
            ) : rows.map((a) => (
              <article key={a.id} className={`card flex flex-col gap-2 ${a.important ? '!border-accent/50' : ''} ${a.active ? '' : 'opacity-70'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-[1.05rem]">{a.title}</b>
                  {a.important && <span className="badge badge-inq"><Icon name="alert" size={13} />Important</span>}
                  <span className={`badge ${a.active ? 'badge-clo' : 'badge-rev'}`}>{a.active ? 'Showing' : 'Hidden'}</span>
                </div>
                <p className="whitespace-pre-line text-[.95rem] text-text-2">{a.body}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                  <span className="text-xs text-muted">Posted by {a.by} · {date(a.createdAt)}</span>
                  <button type="button" className="btn btn-quiet btn-sm" disabled={busy === a.id} onClick={() => toggle(a)}>{a.active ? 'Hide from reporters' : 'Show again'}</button>
                </div>
              </article>
            ))}
          </section>
        </div>
      </div>
    </StaffLayout>
  );
}
