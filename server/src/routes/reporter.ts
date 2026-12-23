import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { prisma } from '../db.js';
import { audit } from '../lib/audit.js';
import { hmac, signToken, verifyToken } from '../lib/tokens.js';
import { endReporterSession, requireReporter, startReporterSession } from '../lib/reporterSession.js';
import { authLimiter, signupLimiter } from '../middleware/rateLimit.js';
import { HttpError } from '../middleware/error.js';
import { createChallenge, verifySolution } from '../lib/altcha.js';
import { randomBytes, randomUUID } from 'node:crypto';

// Reporter "private space" accounts. The browser derives keys from the password with Argon2id;
// the server only ever sees an auth key (which it hashes again) and ciphertext it cannot open.
export const reporterRouter = Router();

const b64 = (max = 512) => z.string().min(16).max(max).regex(/^[A-Za-z0-9+/=_-]+$/, 'Invalid encoding');
const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(32, 'Username must be at most 32 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use only letters, numbers and single hyphens');

const ARGON = { type: argon2.argon2id } as const;
const DUMMY_HASH = argon2.hash('speaksafe-dummy-auth-key', ARGON); // equal work for unknown usernames
const fakeSalt = (purpose: string, name: string) => hmac(purpose, name).subarray(0, 16).toString('base64');
const RESET_PURPOSE = 'reporter-reset';

function keyBundle(a: { username: string; masterKeyEnc: string; secretKeyEnc: string; publicKey: string }, shownName = a.username) {
  return { username: shownName, masterKeyEnc: a.masterKeyEnc, secretKeyEnc: a.secretKeyEnc, publicKey: a.publicKey };
}

/** A decoy space shows the real username, so nothing on screen gives it away. */
async function shownUsername(a: { username: string; decoyOfId: string | null }) {
  if (!a.decoyOfId) return a.username;
  return (await prisma.reporterAccount.findUniqueOrThrow({ where: { id: a.decoyOfId }, select: { username: true } })).username;
}

// ---- Anti-bot check for sign-up (proof of work, solved in the browser) ----
reporterRouter.get('/challenge', (_req, res) => {
  res.set('Cache-Control', 'no-store').json(createChallenge());
});

// ---- Sign up ----
const signupBody = z.object({
  username,
  pwSalt: b64(64),
  authKey: b64(128),
  masterKeyEnc: b64(),
  recSalt: b64(64),
  recAuthKey: b64(128),
  masterKeyRecEnc: b64(),
  publicKey: b64(128),
  secretKeyEnc: b64(),
  altcha: z.string().min(20).max(2000),
});

reporterRouter.post('/signup', signupLimiter, async (req, res, next) => {
  try {
    const b = signupBody.parse(req.body);
    if (!verifySolution(b.altcha)) throw new HttpError(400, 'The page needs a moment to check that you are a person. Please press the button again.');
    const exists = await prisma.reporterAccount.findUnique({ where: { username: b.username }, select: { id: true } });
    if (exists) throw new HttpError(409, 'That username is already taken. Please choose another one.');
    const account = await prisma.reporterAccount.create({
      data: {
        username: b.username,
        pwSalt: b.pwSalt,
        authHash: await argon2.hash(b.authKey, ARGON),
        masterKeyEnc: b.masterKeyEnc,
        recSalt: b.recSalt,
        recAuthHash: await argon2.hash(b.recAuthKey, ARGON),
        masterKeyRecEnc: b.masterKeyRecEnc,
        publicKey: b.publicKey,
        secretKeyEnc: b.secretKeyEnc,
      },
    });
    // No account ID or username in the audit log: it must never link a person to a report.
    await audit({ actorType: 'REPORTER', action: 'REPORTER_ACCOUNT_CREATED' });
    const csrfToken = await startReporterSession(res, account.id);
    res.status(201).json({ ...keyBundle(account), csrfToken });
  } catch (e) {
    next(e);
  }
});

// ---- Log in (two steps: fetch salt, then prove the password-derived key) ----
reporterRouter.post('/prelogin', authLimiter, async (req, res, next) => {
  try {
    const { username: name } = z.object({ username }).parse(req.body);
    const a = await prisma.reporterAccount.findUnique({ where: { username: name }, select: { pwSalt: true } });
    // Unknown usernames get a stable fake salt, so this step does not reveal who has an account.
    res.json({ pwSalt: a?.pwSalt ?? fakeSalt('pwsalt', name) });
  } catch (e) {
    next(e);
  }
});

reporterRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const b = z.object({ username, authKey: b64(128) }).parse(req.body);
    const a = await prisma.reporterAccount.findUnique({ where: { username: b.username } });
    const ok = a ? await argon2.verify(a.authHash, b.authKey) : (await argon2.verify(await DUMMY_HASH, b.authKey), false);
    // Safe password: same login, same screen, but it opens the empty decoy space instead.
    // A wrong password always costs a second check, so timing never shows whether a safe password exists.
    const safeOk = !ok && (a?.duressAuthHash ? await argon2.verify(a.duressAuthHash, b.authKey) : (await argon2.verify(await DUMMY_HASH, b.authKey), false));
    if (a && safeOk) {
      const decoy = await prisma.reporterAccount.findUnique({ where: { decoyOfId: a.id } });
      if (decoy) {
        const csrfToken = await startReporterSession(res, decoy.id);
        return void res.json({ ...keyBundle(decoy, a.username), csrfToken });
      }
    }
    if (!a || !ok) throw new HttpError(401, "That username and password don't match. Please check and try again.");
    const csrfToken = await startReporterSession(res, a.id);
    res.json({ ...keyBundle(a), csrfToken });
  } catch (e) {
    next(e);
  }
});

// ---- Safe ("duress") password ----
// The person proves they know their current password, then the browser sends the decoy space's keys,
// derived from the safe password with the same salt. Nothing is written to the audit log, on purpose.
const safeBody = z.object({ currentAuthKey: b64(128), duressAuthKey: b64(128), masterKeyEnc: b64(), publicKey: b64(128), secretKeyEnc: b64() });

reporterRouter.put('/safe-password', requireReporter, authLimiter, async (req, res, next) => {
  try {
    const b = safeBody.parse(req.body);
    const a = await prisma.reporterAccount.findUniqueOrThrow({ where: { id: req.reporter!.accountId } });
    if (!(await argon2.verify(a.authHash, b.currentAuthKey))) throw new HttpError(401, "That isn't your current password. Please try again.");
    if (await argon2.verify(a.authHash, b.duressAuthKey)) throw new HttpError(400, 'Your safe password must be different from your real password.');
    const duressAuthHash = await argon2.hash(b.duressAuthKey, ARGON);
    await prisma.$transaction(async (tx) => {
      await tx.reporterAccount.deleteMany({ where: { decoyOfId: a.id } });
      await tx.reporterAccount.create({
        data: {
          username: `~decoy-${randomUUID()}`, // cannot be typed at login (usernames never contain "~")
          pwSalt: a.pwSalt,
          authHash: duressAuthHash,
          masterKeyEnc: b.masterKeyEnc,
          recSalt: randomBytes(16).toString('base64'),
          recAuthHash: await argon2.hash(randomBytes(32).toString('base64'), ARGON),
          masterKeyRecEnc: randomBytes(72).toString('base64'),
          publicKey: b.publicKey,
          secretKeyEnc: b.secretKeyEnc,
          decoyOfId: a.id,
        },
      });
      await tx.reporterAccount.update({ where: { id: a.id }, data: { duressAuthHash } });
    });
    res.json({ safePassword: true });
  } catch (e) {
    next(e);
  }
});

reporterRouter.delete('/safe-password', requireReporter, authLimiter, async (req, res, next) => {
  try {
    const { currentAuthKey } = z.object({ currentAuthKey: b64(128) }).parse(req.body);
    const a = await prisma.reporterAccount.findUniqueOrThrow({ where: { id: req.reporter!.accountId } });
    if (!(await argon2.verify(a.authHash, currentAuthKey))) throw new HttpError(401, "That isn't your current password. Please try again.");
    await prisma.$transaction([
      prisma.reporterAccount.deleteMany({ where: { decoyOfId: a.id } }),
      prisma.reporterAccount.update({ where: { id: a.id }, data: { duressAuthHash: null } }),
    ]);
    res.json({ safePassword: false });
  } catch (e) {
    next(e);
  }
});

// ---- Security checkup (usable security: makes the hidden protections visible, with a fix for each) ----
// For a decoy space every answer is computed exactly as for a real one, so the page looks normal.
// Recovery words are checked against the REAL account (a decoy has no words of its own), which
// only answers "they match" and never unlocks anything.
async function recoveryOwner(accountId: string) {
  const a = await prisma.reporterAccount.findUniqueOrThrow({ where: { id: accountId }, select: { id: true, decoyOfId: true } });
  return prisma.reporterAccount.findUniqueOrThrow({ where: { id: a.decoyOfId ?? a.id }, select: { recSalt: true, recAuthHash: true } });
}

reporterRouter.get('/security', requireReporter, async (req, res, next) => {
  try {
    const { accountId, sessionId } = req.reporter!;
    const a = await prisma.reporterAccount.findUniqueOrThrow({ where: { id: accountId } });
    const sessions = await prisma.reporterSession.findMany({
      where: { accountId, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, lastSeenAt: true },
      orderBy: { lastSeenAt: 'desc' },
    });
    res.json({
      safePassword: !!a.duressAuthHash,
      recoveryCheckedAt: a.recoveryCheckedAt,
      recSalt: (await recoveryOwner(accountId)).recSalt,
      createdAt: a.createdAt,
      // Only times: SpeakSafe never stores IP addresses or device names, so there is nothing else to show.
      sessions: sessions.map((s) => ({ current: s.id === sessionId, createdAt: s.createdAt, lastSeenAt: s.lastSeenAt })),
    });
  } catch (e) {
    next(e);
  }
});

reporterRouter.post('/security/recovery-check', requireReporter, authLimiter, async (req, res, next) => {
  try {
    const { recAuthKey } = z.object({ recAuthKey: b64(128) }).parse(req.body);
    const owner = await recoveryOwner(req.reporter!.accountId);
    if (!(await argon2.verify(owner.recAuthHash, recAuthKey))) {
      throw new HttpError(401, "Those words don't match. Check the spelling and the order, then try again.");
    }
    const at = new Date();
    await prisma.reporterAccount.update({ where: { id: req.reporter!.accountId }, data: { recoveryCheckedAt: at } });
    res.json({ recoveryCheckedAt: at });
  } catch (e) {
    next(e);
  }
});

reporterRouter.post('/security/sign-out-others', requireReporter, async (req, res, next) => {
  try {
    const { accountId, sessionId } = req.reporter!;
    const r = await prisma.reporterSession.deleteMany({ where: { accountId, id: { not: sessionId } } });
    await audit({ actorType: 'REPORTER', action: 'REPORTER_OTHER_SESSIONS_ENDED', details: { count: r.count } });
    res.json({ ended: r.count });
  } catch (e) {
    next(e);
  }
});

reporterRouter.post('/logout', async (req, res, next) => {
  try {
    await endReporterSession(req, res);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

reporterRouter.get('/me', requireReporter, async (req, res, next) => {
  try {
    const a = await prisma.reporterAccount.findUniqueOrThrow({ where: { id: req.reporter!.accountId } });
    const s = await prisma.reporterSession.findUniqueOrThrow({ where: { id: req.reporter!.sessionId } });
    res.json({ ...keyBundle(a, await shownUsername(a)), createdAt: a.createdAt, csrfToken: s.csrfToken, pwSalt: a.pwSalt, safePassword: !!a.duressAuthHash });
  } catch (e) {
    next(e);
  }
});

// Keeps the session alive while the person is active in the browser.
reporterRouter.post('/ping', requireReporter, (_req, res) => {
  res.json({ ok: true });
});

// ---- Forgotten password: recovery words ----
reporterRouter.post('/recover/start', authLimiter, async (req, res, next) => {
  try {
    const { username: name } = z.object({ username }).parse(req.body);
    const a = await prisma.reporterAccount.findUnique({ where: { username: name }, select: { recSalt: true } });
    res.json({ recSalt: a?.recSalt ?? fakeSalt('recsalt', name) });
  } catch (e) {
    next(e);
  }
});

reporterRouter.post('/recover/verify', authLimiter, async (req, res, next) => {
  try {
    const b = z.object({ username, recAuthKey: b64(128) }).parse(req.body);
    const a = await prisma.reporterAccount.findUnique({ where: { username: b.username } });
    const ok = a ? await argon2.verify(a.recAuthHash, b.recAuthKey) : (await argon2.verify(await DUMMY_HASH, b.recAuthKey), false);
    if (!a || !ok) throw new HttpError(401, "Those recovery words don't match this username. Please check the spelling and order.");
    res.json({ masterKeyRecEnc: a.masterKeyRecEnc, resetToken: signToken(RESET_PURPOSE, a.id, 10 * 60 * 1000) });
  } catch (e) {
    next(e);
  }
});

reporterRouter.post('/recover/reset', authLimiter, async (req, res, next) => {
  try {
    const b = z.object({ resetToken: z.string().max(512), pwSalt: b64(64), authKey: b64(128), masterKeyEnc: b64() }).parse(req.body);
    const accountId = verifyToken(RESET_PURPOSE, b.resetToken);
    if (!accountId) throw new HttpError(401, 'This recovery took too long. Please start again.');
    const a = await prisma.reporterAccount.update({
      where: { id: accountId },
      data: { pwSalt: b.pwSalt, authHash: await argon2.hash(b.authKey, ARGON), masterKeyEnc: b.masterKeyEnc, passwordChangedAt: new Date(), duressAuthHash: null },
    });
    // A new password means a new salt, so any safe password stops working: remove it and its decoy.
    const hadSafe = (await prisma.reporterAccount.deleteMany({ where: { decoyOfId: accountId } })).count > 0;
    // Anyone who was logged in with the old password is logged out everywhere.
    await prisma.reporterSession.deleteMany({ where: { accountId } });
    await audit({ actorType: 'REPORTER', action: 'REPORTER_PASSWORD_RESET' });
    const csrfToken = await startReporterSession(res, a.id);
    res.json({ ...keyBundle(a), csrfToken, safePasswordRemoved: hadSafe });
  } catch (e) {
    next(e);
  }
});
