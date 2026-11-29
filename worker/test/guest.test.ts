import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { call, missingKeys, readGuest, setupAuth, writeGuest, wrongKeysFor } from './helpers';

beforeAll(setupAuth);

async function countRows(table: string): Promise<number> {
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
  return row!.n;
}

/** Plays the current round to a win using the decrypted state. */
async function winRound(stateToken: string) {
  const state = await readGuest(stateToken);
  let res: any;
  let token = stateToken;
  for (const key of missingKeys(state.title, state.guessedKeys)) {
    res = await call('POST', '/api/games/guess', { body: { key, stateToken: token } });
    expect(res.status).toBe(200);
    token = res.body.stateToken;
  }
  return res;
}

describe('guest flow', () => {
  it('starts a run without touching D1 and never leaks the answer', async () => {
    const res = await call('POST', '/api/games/start');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ round: 1, score: 0, lives: 6, status: 'active', timeLeft: 60 });
    expect(typeof res.body.stateToken).toBe('string');
    expect(res.body.sessionId).toBeUndefined();
    expect(res.body.answer).toBeUndefined();
    expect(res.body.template).toMatch(/^[a-z0-9_/]+$/);
    expect(res.body.template).toContain(res.body.revealedKey);

    const state = await readGuest(res.body.stateToken);
    // The title is not readable in the token (JWE ciphertext, not a plain JWT).
    expect(res.body.stateToken.split('.')).toHaveLength(5);
    expect(atob(res.body.stateToken.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).not.toContain(state.title);
    expect(await countRows('game_sessions')).toBe(0);
  });

  it('handles correct, wrong (life lost) and repeated (free) guesses, normalising case', async () => {
    const start = await call('POST', '/api/games/start');
    const state = await readGuest(start.body.stateToken);
    const [wrong] = wrongKeysFor(state.title, 1);

    const w = await call('POST', '/api/games/guess', { body: { key: wrong.toUpperCase(), stateToken: start.body.stateToken } });
    expect(w.body).toMatchObject({ outcome: 'wrong', lives: 5, wrongKeys: [wrong] });

    const again = await call('POST', '/api/games/guess', { body: { key: wrong, stateToken: w.body.stateToken } });
    expect(again.body).toMatchObject({ outcome: 'repeat', lives: 5 });

    const right = missingKeys(state.title, state.guessedKeys)[0];
    if (right) {
      const r = await call('POST', '/api/games/guess', { body: { key: right, stateToken: again.body.stateToken } });
      expect(r.body.outcome).toBe('correct');
      expect(r.body.lives).toBe(5);
      expect(r.body.template).toContain(right);
    }
  });

  it('rejects invalid keys and tampered tokens', async () => {
    const start = await call('POST', '/api/games/start');
    expect((await call('POST', '/api/games/guess', { body: { key: '!', stateToken: start.body.stateToken } })).status).toBe(400);
    expect((await call('POST', '/api/games/guess', { body: { key: 'ab', stateToken: start.body.stateToken } })).status).toBe(400);
    const tampered = start.body.stateToken.slice(0, -4) + 'AAAA';
    const res = await call('POST', '/api/games/guess', { body: { key: 'a', stateToken: tampered } });
    expect(res).toMatchObject({ status: 400, body: { error: 'INVALID_STATE' } });
    expect((await call('POST', '/api/games/guess', { body: { key: 'a' } })).body.error).toBe('MISSING_STATE');
  });

  it('start -> win -> next -> loss is never persisted and issues no claim token', async () => {
    const start = await call('POST', '/api/games/start');
    const won = await winRound(start.body.stateToken);
    expect(won.body.status).toBe('round_won');
    expect(won.body.answer).toBeTruthy();
    // Round 1 scored with round = 1 (legacy bug used round 2): 10 + round(60 * 1 / 4) = 25 (allowing a 1s tick).
    expect([24, 25]).toContain(won.body.score);
    expect(won.body.roundsWon).toBe(1);

    const next = await call('POST', '/api/games/next', { body: { stateToken: won.body.stateToken } });
    expect(next.body).toMatchObject({ round: 2, lives: 6, status: 'active', score: won.body.score });
    const r2 = await readGuest(next.body.stateToken);
    expect(r2.usedMovieIds).toHaveLength(2);
    expect(r2.title).not.toBe(won.body.answer);

    let token = next.body.stateToken;
    let res: any;
    for (const key of wrongKeysFor(r2.title, 6)) {
      res = await call('POST', '/api/games/guess', { body: { key, stateToken: token } });
      token = res.body.stateToken;
    }
    expect(res.body).toMatchObject({ status: 'lost', lives: 0, answer: r2.title, round: 2, roundsWon: 1 });
    expect(res.body.stateToken).toBeUndefined();
    expect(res.body.claimToken).toBeUndefined();
    expect(await countRows('game_sessions')).toBe(0);
    expect(await countRows('statistics')).toBe(0);
  });

  it('the claim endpoint no longer exists', async () => {
    expect((await call('POST', '/api/games/claim', { body: { claimToken: 'x' } })).status).toBe(404);
  });

  it('a guest can lose in round 1', async () => {
    const start = await call('POST', '/api/games/start');
    const state = await readGuest(start.body.stateToken);
    let token = start.body.stateToken;
    let res: any;
    for (const key of wrongKeysFor(state.title, 6)) {
      res = await call('POST', '/api/games/guess', { body: { key, stateToken: token } });
      token = res.body.stateToken;
    }
    expect(res.body.status).toBe('lost');
    expect(res.body.claimToken).toBeUndefined();
  });

  it('enforces the round timer server-side', async () => {
    const start = await call('POST', '/api/games/start');
    const early = await call('POST', '/api/games/timeout', { body: { stateToken: start.body.stateToken } });
    expect(early).toMatchObject({ status: 409, body: { error: 'TOO_EARLY' } });

    // Pretend round 2 started 64s ago, with round 1 already won.
    const state = await readGuest(start.body.stateToken);
    const stale = await writeGuest({ ...state, round: 2, score: 25, roundStartedAt: Date.now() - 64_000 });
    const late = await call('POST', '/api/games/guess', { body: { key: state.revealedKey === 'z' ? 'y' : 'z', stateToken: stale } });
    expect(late.body).toMatchObject({ status: 'lost', outcome: 'timeout', answer: state.title });
    expect(late.body.claimToken).toBeUndefined();

    const timedOut = await writeGuest({ ...state, roundStartedAt: Date.now() - 60_000 });
    const t = await call('POST', '/api/games/timeout', { body: { stateToken: timedOut } });
    expect(t.body).toMatchObject({ status: 'lost', answer: state.title });
  });

  it('rejects /next unless the round was won', async () => {
    const start = await call('POST', '/api/games/start');
    const res = await call('POST', '/api/games/next', { body: { stateToken: start.body.stateToken } });
    expect(res).toMatchObject({ status: 409, body: { error: 'ROUND_NOT_WON' } });
  });
});
