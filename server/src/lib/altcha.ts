import { createHash, randomBytes } from 'node:crypto';
import { hmac, safeEqual } from './tokens.js';

// ALTCHA-style proof of work (no third party, no tracking, no puzzles to click).
// The server picks a secret number n and publishes SHA-256(salt + n). The browser tries numbers until it
// finds n: about a second for one person, but expensive for a bot creating thousands of accounts.
// The challenge is signed (HMAC with SERVER_SECRET), expires after 10 minutes and can be used once.
const MAX_NUMBER = 50_000;
const TTL_MS = 10 * 60 * 1000;
const used = new Map<string, number>(); // challenge -> expiry (memory only)

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const sign = (challenge: string) => hmac('altcha', challenge).toString('hex');

export function createChallenge() {
  const expires = Math.floor((Date.now() + TTL_MS) / 1000);
  const salt = `${randomBytes(12).toString('hex')}?expires=${expires}`;
  const number = randomBytes(4).readUInt32BE() % (MAX_NUMBER + 1);
  const challenge = sha256(salt + number);
  return { algorithm: 'SHA-256', challenge, salt, signature: sign(challenge), maxnumber: MAX_NUMBER };
}

/** Checks a solved challenge (base64 JSON). Each challenge works once. */
export function verifySolution(payloadB64: string): boolean {
  let p: { algorithm?: string; challenge?: string; number?: number; salt?: string; signature?: string };
  try {
    p = JSON.parse(Buffer.from(payloadB64, 'base64').toString('utf8'));
  } catch {
    return false;
  }
  if (p.algorithm !== 'SHA-256' || typeof p.challenge !== 'string' || typeof p.salt !== 'string' || typeof p.signature !== 'string' || !Number.isInteger(p.number)) return false;
  if (!safeEqual(p.signature, sign(p.challenge))) return false;
  const expires = Number(/[?&]expires=(\d+)/.exec(p.salt)?.[1] ?? 0) * 1000;
  const now = Date.now();
  if (!expires || expires < now) return false;
  if (sha256(p.salt + p.number) !== p.challenge) return false;
  for (const [c, exp] of used) if (exp < now) used.delete(c);
  if (used.has(p.challenge)) return false;
  used.set(p.challenge, expires);
  return true;
}
