import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { randomBytes } from 'node:crypto';
import { altcha } from './altcha.js';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db.js';

const app = createApp();
const b = (n = 32) => randomBytes(n).toString('base64');
const cookieOf = (r: request.Response) => (r.headers['set-cookie'] as unknown as string[]).map((x) => x.split(';')[0]).join('; ');
const account = () => ({ username: `sp-${randomBytes(4).toString('hex')}`, pwSalt: b(16), authKey: b(), masterKeyEnc: b(72), recSalt: b(16), recAuthKey: b(), masterKeyRecEnc: b(72), publicKey: b(), secretKeyEnc: b(72) });

describe('anti-bot check on sign-up (ALTCHA)', () => {
  it('refuses sign-up without a solved challenge', async () => {
    expect((await request(app).post('/api/reporter/signup').send(account())).status).toBe(400);
    expect((await request(app).post('/api/reporter/signup').send({ ...account(), altcha: Buffer.from('{"x":1}').toString('base64') })).status).toBe(400);
  });

  it('refuses a wrong answer and a reused one', async () => {
    const good = await altcha(app);
    const p = JSON.parse(Buffer.from(good, 'base64').toString());
    const wrong = Buffer.from(JSON.stringify({ ...p, number: p.number + 1 })).toString('base64');
    expect((await request(app).post('/api/reporter/signup').send({ ...account(), altcha: wrong })).status).toBe(400);
    expect((await request(app).post('/api/reporter/signup').send({ ...account(), altcha: good })).status).toBe(201);
    expect((await request(app).post('/api/reporter/signup').send({ ...account(), altcha: good })).status).toBe(400);
  });

  it('refuses a challenge the server did not sign', async () => {
    const p = JSON.parse(Buffer.from(await altcha(app), 'base64').toString());
    const forged = Buffer.from(JSON.stringify({ ...p, signature: 'a'.repeat(64) })).toString('base64');
    expect((await request(app).post('/api/reporter/signup').send({ ...account(), altcha: forged })).status).toBe(400);
  });
});

describe('safe (duress) password', () => {
  const acc = account();
  const safeKey = b();
  const decoyMaster = b(72);
  let cookie = '';
  let csrf = '';
  const put = (body: object) => request(app).put('/api/reporter/safe-password').set('Cookie', cookie).set('X-CSRF-Token', csrf).send(body);
  const decoyBody = () => ({ duressAuthKey: safeKey, masterKeyEnc: decoyMaster, publicKey: b(), secretKeyEnc: b(72) });

  it('can be set only with the current password, and must differ from it', async () => {
    const s = await request(app).post('/api/reporter/signup').send({ altcha: await altcha(app), ...acc });
    cookie = cookieOf(s);
    csrf = s.body.csrfToken;
    expect((await request(app).get('/api/reporter/me').set('Cookie', cookie)).body.safePassword).toBe(false);
    expect((await put({ currentAuthKey: b(), ...decoyBody() })).status).toBe(401);
    expect((await put({ currentAuthKey: acc.authKey, ...decoyBody(), duressAuthKey: acc.authKey })).status).toBe(400);
    expect((await put({ currentAuthKey: acc.authKey, ...decoyBody() })).status).toBe(200);
    expect((await request(app).get('/api/reporter/me').set('Cookie', cookie)).body.safePassword).toBe(true);
  });

  it('logging in with it opens the decoy space, showing the same username', async () => {
    const r = await request(app).post('/api/reporter/login').send({ username: acc.username, authKey: safeKey });
    expect(r.status).toBe(200);
    expect(r.body.username).toBe(acc.username);
    expect(r.body.masterKeyEnc).toBe(decoyMaster);
    const me = await request(app).get('/api/reporter/me').set('Cookie', cookieOf(r));
    expect(me.body.username).toBe(acc.username);
    expect(me.body.safePassword).toBe(false);
    expect(Object.keys(me.body).sort()).toEqual(Object.keys((await request(app).get('/api/reporter/me').set('Cookie', cookie)).body).sort());
  });

  it('the real password still opens the real space; anything else is refused', async () => {
    const real = await request(app).post('/api/reporter/login').send({ username: acc.username, authKey: acc.authKey });
    expect(real.body.masterKeyEnc).toBe(acc.masterKeyEnc);
    expect((await request(app).post('/api/reporter/login').send({ username: acc.username, authKey: b() })).status).toBe(401);
  });

  it('the decoy cannot be reached by its own name', async () => {
    const decoy = await prisma.reporterAccount.findFirstOrThrow({ where: { decoyOf: { username: acc.username } } });
    expect((await request(app).post('/api/reporter/prelogin').send({ username: decoy.username })).status).toBe(400);
  });

  it('can be removed with the current password', async () => {
    const del = await request(app).delete('/api/reporter/safe-password').set('Cookie', cookie).set('X-CSRF-Token', csrf).send({ currentAuthKey: acc.authKey });
    expect(del.status).toBe(200);
    expect((await request(app).post('/api/reporter/login').send({ username: acc.username, authKey: safeKey })).status).toBe(401);
    expect(await prisma.reporterAccount.count({ where: { decoyOf: { username: acc.username } } })).toBe(0);
  });

  it('is removed when the password is reset with the recovery words', async () => {
    expect((await put({ currentAuthKey: acc.authKey, ...decoyBody() })).status).toBe(200);
    const v = await request(app).post('/api/reporter/recover/verify').send({ username: acc.username, recAuthKey: acc.recAuthKey });
    const r = await request(app).post('/api/reporter/recover/reset').send({ resetToken: v.body.resetToken, pwSalt: b(16), authKey: b(), masterKeyEnc: b(72) });
    expect(r.status).toBe(200);
    expect(r.body.safePasswordRemoved).toBe(true);
    expect((await request(app).post('/api/reporter/login').send({ username: acc.username, authKey: safeKey })).status).toBe(401);
  });
});
