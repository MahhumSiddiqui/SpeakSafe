import request from 'supertest';
import { createHash } from 'node:crypto';
import type { Express } from 'express';

/** Solves the sign-up proof of work the same way the browser does. */
export async function altcha(app: Express) {
  const c = (await request(app).get('/api/reporter/challenge')).body as { algorithm: string; challenge: string; salt: string; signature: string; maxnumber: number };
  for (let n = 0; n <= c.maxnumber; n++) {
    if (createHash('sha256').update(c.salt + n).digest('hex') === c.challenge) {
      return Buffer.from(JSON.stringify({ algorithm: c.algorithm, challenge: c.challenge, number: n, salt: c.salt, signature: c.signature })).toString('base64');
    }
  }
  throw new Error('unsolved');
}
