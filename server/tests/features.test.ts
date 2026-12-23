import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { authenticator } from 'otplib';
import { createHash, randomBytes } from 'node:crypto';
import { altcha } from './altcha.js';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { addWorkingDays, nextDeadline } from '../src/lib/deadlines.js';

// Features v10: Security checkup, Feedback after closure, Announcements, Deadline alerts, PDF export log.
const app = createApp();
const PW = process.env.STAFF_PASSWORD ?? 'Local-Test-Pass-1';
const b = (n = 32) => randomBytes(n).toString('base64');
const cookieOf = (r: request.Response) => (r.headers['set-cookie'] as unknown as string[]).map((x) => x.split(';')[0]).join('; ');
type Sess = { cookie: string; csrf: string; id: string };
const as = (s: Sess) => ({
  get: (u: string) => request(app).get(u).set('Cookie', s.cookie),
  post: (u: string) => request(app).post(u).set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf),
  put: (u: string) => request(app).put(u).set('Cookie', s.cookie).set('X-CSRF-Token', s.csrf),
});

const newAccount = () => ({ username: `ft-${randomBytes(4).toString('hex')}`, pwSalt: b(16), authKey: b(), masterKeyEnc: b(72), recSalt: b(16), recAuthKey: b(), masterKeyRecEnc: b(72), publicKey: b(), secretKeyEnc: b(72) });

async function reporter(acc = newAccount()): Promise<Sess & { acc: ReturnType<typeof newAccount> }> {
  const r = await request(app).post('/api/reporter/signup').send({ altcha: await altcha(app), ...acc });
  return { cookie: cookieOf(r), csrf: r.body.csrfToken, id: '', acc };
}
async function staff(email: string): Promise<Sess> {
  const u = await prisma.user.findUniqueOrThrow({ where: { email } });
  await prisma.mfaFactor.deleteMany({ where: { userId: u.id } });
  const l = await request(app).post('/api/staff/login').send({ email, password: PW });
  const s = await request(app).post('/api/staff/mfa/setup').send({ token: l.body.token });
  const c = await request(app).post('/api/staff/mfa/confirm').send({ token: l.body.token, code: authenticator.generate(s.body.secret) });
  return { cookie: cookieOf(c), csrf: c.body.me.csrfToken, id: c.body.me.id };
}
async function submit(rep: Sess) {
  const prep = await as(rep).post('/api/reports/prepare').send({ excluded: [] });
  const nonce = b(24);
  const ciphertext = b(200);
  const fingerprint = createHash('sha256').update(Buffer.concat([Buffer.from(nonce, 'base64'), Buffer.from(ciphertext, 'base64')])).digest('hex');
  const cat = (await request(app).get('/api/categories')).body[0].id;
  const caseAuthKey = b();
  const res = await as(rep).post('/api/reports').send({
    token: prep.body.token, categoryId: cat, mode: 'ANONYMOUS', aboutOther: false, nonce, ciphertext, fingerprint,
    sealedKeys: Object.fromEntries(prep.body.readers.map((x: { id: string }) => [x.id, b(80)])), reporterPublicKey: b(), reporterSealedKey: b(80), caseAuthKey,
  });
  expect(res.status).toBe(201);
  return { id: res.body.caseId as string, caseAuthKey, readers: prep.body.readers.map((x: { id: string }) => x.id) as string[] };
}

const DEMO = ['handler1@speaksafe.test', 'handler2@speaksafe.test', 'handler3@speaksafe.test'];
let paused: string[] = [];
const handlers: Record<string, Sess> = {};
let admin: Sess;
beforeAll(async () => {
  paused = (await prisma.user.findMany({ where: { role: 'HANDLER', active: true, email: { notIn: DEMO } }, select: { id: true } })).map((u) => u.id);
  if (paused.length) await prisma.user.updateMany({ where: { id: { in: paused } }, data: { active: false } });
  for (const e of DEMO) { const h = await staff(e); handlers[h.id] = h; }
  admin = await staff('admin@speaksafe.test');
});
afterAll(async () => {
  if (paused.length) await prisma.user.updateMany({ where: { id: { in: paused } }, data: { active: true } });
});

describe('Security checkup', () => {
  it('needs a reporter session and reports the starting state', async () => {
    expect((await request(app).get('/api/reporter/security')).status).toBe(401);
    const r = await reporter();
    const s = await as(r).get('/api/reporter/security');
    expect(s.status).toBe(200);
    expect(s.body).toMatchObject({ safePassword: false, recoveryCheckedAt: null, recSalt: r.acc.recSalt });
    expect(s.body.sessions).toHaveLength(1);
    expect(s.body.sessions[0].current).toBe(true);
    expect(JSON.stringify(s.body)).not.toMatch(/ip|userAgent|device/i);
  });

  it('checks the recovery words against the stored hash, and needs CSRF', async () => {
    const r = await reporter();
    expect((await request(app).post('/api/reporter/security/recovery-check').set('Cookie', r.cookie).send({ recAuthKey: r.acc.recAuthKey })).status).toBe(403);
    expect((await as(r).post('/api/reporter/security/recovery-check').send({ recAuthKey: b() })).status).toBe(401);
    const ok = await as(r).post('/api/reporter/security/recovery-check').send({ recAuthKey: r.acc.recAuthKey });
    expect(ok.status).toBe(200);
    expect((await as(r).get('/api/reporter/security')).body.recoveryCheckedAt).toBeTruthy();
  });

  it('signs out every other session, never the current one', async () => {
    const r = await reporter();
    const other = await request(app).post('/api/reporter/login').send({ username: r.acc.username, authKey: r.acc.authKey });
    const otherCookie = cookieOf(other);
    expect((await as(r).get('/api/reporter/security')).body.sessions).toHaveLength(2);
    const out = await as(r).post('/api/reporter/security/sign-out-others');
    expect(out.body.ended).toBe(1);
    expect((await as(r).get('/api/reporter/security')).status).toBe(200);
    expect((await request(app).get('/api/reporter/me').set('Cookie', otherCookie)).status).toBe(401);
  });

  it('in a decoy space it behaves like a real one (same recovery salt, real words still match)', async () => {
    const r = await reporter();
    const safeKey = b();
    await as(r).put('/api/reporter/safe-password').send({ currentAuthKey: r.acc.authKey, duressAuthKey: safeKey, masterKeyEnc: b(72), publicKey: b(), secretKeyEnc: b(72) });
    const d = await request(app).post('/api/reporter/login').send({ username: r.acc.username, authKey: safeKey });
    const decoy = { cookie: cookieOf(d), csrf: d.body.csrfToken, id: '' };
    const s = await as(decoy).get('/api/reporter/security');
    expect(s.body.recSalt).toBe(r.acc.recSalt);
    expect(s.body.safePassword).toBe(false); // the decoy looks like a space without a safe password
    expect((await as(decoy).post('/api/reporter/security/recovery-check').send({ recAuthKey: r.acc.recAuthKey })).status).toBe(200);
  });
});

describe('Feedback after closure', () => {
  it('is accepted once, only for a closed case, and is stored without the case ID', async () => {
    const r = await reporter();
    const c = await submit(r);
    const fb = (key: string, body: object) => as(r).post(`/api/reporter/cases/${c.id}/feedback`).set('X-Case-Auth', key).send(body);
    expect((await fb(c.caseAuthKey, { rating: 5 })).status).toBe(400); // not closed yet
    await prisma.case.update({ where: { id: c.id }, data: { status: 'CLOSED' } });
    expect((await fb(b(), { rating: 5 })).status).toBe(404); // wrong case key
    expect((await fb(c.caseAuthKey, { rating: 6 })).status).toBe(400);
    expect((await fb(c.caseAuthKey, { rating: 4, comment: 'x'.repeat(501) })).status).toBe(400);
    const before = await prisma.feedback.count();
    expect((await fb(c.caseAuthKey, { rating: 4, comment: 'Clear steps.' })).status).toBe(201);
    expect((await fb(c.caseAuthKey, { rating: 1 })).status).toBe(409);
    expect(await prisma.feedback.count()).toBe(before + 1);
    expect(Object.keys((await prisma.feedback.findFirstOrThrow()) as object).sort()).toEqual(['comment', 'id', 'period', 'rating']);
    expect((await as(r).get(`/api/reporter/cases/${c.id}`).set('X-Case-Auth', c.caseAuthKey)).body.feedbackGiven).toBe(true);
    expect(await prisma.auditLog.count({ where: { targetId: c.id, action: { contains: 'FEEDBACK' } } })).toBe(0);
  });

  it('can never be edited or deleted (database trigger)', async () => {
    await prisma.feedback.create({ data: { rating: 3, period: '2026-12' } });
    await expect(prisma.feedback.updateMany({ data: { rating: 1 } })).rejects.toThrow();
    await expect(prisma.feedback.deleteMany({})).rejects.toThrow();
  });

  it('appears in admin statistics', async () => {
    const s = await as(admin).get('/api/admin/stats');
    expect(s.status).toBe(200);
    expect(s.body.feedback).toHaveProperty('byRating');
  });
});

describe('Announcements', () => {
  it('only admins can post; reporters see active ones without the author', async () => {
    const h = Object.values(handlers)[0];
    expect((await as(h).post('/api/admin/announcements').send({ title: 'x', body: 'y' })).status).toBe(403);
    expect((await as(admin).post('/api/admin/announcements').send({ title: 't'.repeat(121), body: 'y' })).status).toBe(400);
    const p = await as(admin).post('/api/admin/announcements').send({ title: 'Office closed Friday', body: 'Replies may be slower.', important: true });
    expect(p.status).toBe(201);
    const r = await reporter();
    const list = (await as(r).get('/api/reporter/announcements')).body as { id: string }[];
    const mine = list.find((a) => a.id === p.body.id);
    expect(mine).toMatchObject({ title: 'Office closed Friday', important: true });
    expect(mine).not.toHaveProperty('createdById');
    expect(await prisma.auditLog.count({ where: { action: 'ANNOUNCEMENT_POSTED', targetId: p.body.id } })).toBe(1);
    expect((await as(admin).put(`/api/admin/announcements/${p.body.id}/active`).send({ active: false })).status).toBe(200);
    expect(((await as(r).get('/api/reporter/announcements')).body as { id: string }[]).some((a) => a.id === p.body.id)).toBe(false);
  });
});

describe('Deadline alerts and PDF export log', () => {
  it('counts working days only', () => {
    const fri = new Date('2026-12-18T10:00:00');
    expect(addWorkingDays(fri, 2).getDay()).toBe(2); // Friday + 2 working days = Tuesday
    expect(nextDeadline({ status: 'CLOSED', submittedAt: fri, releasedAt: null, lastHandlerActionAt: null })).toBeNull();
    expect(nextDeadline({ status: 'RECEIVED', submittedAt: fri, releasedAt: null, lastHandlerActionAt: null }, new Date('2026-12-30T10:00:00'))?.state).toBe('overdue');
    expect(nextDeadline({ status: 'INQUIRY', submittedAt: fri, releasedAt: fri, lastHandlerActionAt: fri }, fri)?.kind).toBe('update');
  });

  it('shows a deadline in the case list and records PDF exports by readers only', async () => {
    const r = await reporter();
    const c = await submit(r);
    const reader = handlers[c.readers[0]];
    const row = ((await as(reader).get('/api/staff/cases')).body as { id: string; deadline: { kind: string } }[]).find((x) => x.id === c.id);
    expect(row?.deadline.kind).toBe('first');
    expect((await as(reader).post(`/api/staff/cases/${c.id}/exported`)).status).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: 'CASE_EXPORTED', targetId: c.id, actorId: reader.id } })).toBe(1);
    const outsider = Object.values(handlers).find((h) => !c.readers.includes(h.id))!;
    expect((await as(outsider).post(`/api/staff/cases/${c.id}/exported`)).status).toBe(404);
  });
});
