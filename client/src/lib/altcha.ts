import { api } from './api';

// Sign-up anti-bot check (proof of work). The browser searches for the number n where
// SHA-256(salt + n) equals the server's challenge: about a second here, but costly for a bot making
// thousands of accounts. It starts quietly when the sign-up page opens, so people rarely wait for it.
interface Challenge { algorithm: string; challenge: string; salt: string; signature: string; maxnumber: number }
let pending: { at: number; result: Promise<string> } | null = null;
const FRESH_MS = 8 * 60 * 1000; // challenges expire after 10 minutes

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

async function solve(): Promise<string> {
  const c = await api<Challenge>('/reporter/challenge');
  const enc = new TextEncoder();
  for (let n = 0; n <= c.maxnumber; n++) {
    if (hex(await crypto.subtle.digest('SHA-256', enc.encode(c.salt + n))) === c.challenge) {
      return btoa(JSON.stringify({ algorithm: c.algorithm, challenge: c.challenge, number: n, salt: c.salt, signature: c.signature }));
    }
    if (n % 2000 === 0) await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
  }
  throw new Error('altcha');
}

/** Starts solving in the background (call when the sign-up page opens). */
export function prepareAltcha() {
  if (!pending || Date.now() - pending.at > FRESH_MS) {
    pending = { at: Date.now(), result: solve() };
    pending.result.catch(() => { pending = null; });
  }
}

/** The solved challenge for one sign-up. Each solution works once, so the next sign-up gets a new one. */
export async function takeAltcha() {
  prepareAltcha();
  const p = pending!;
  pending = null;
  return p.result;
}
