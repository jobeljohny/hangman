import { createExecutionContext, env, runDurableObjectAlarm, waitOnExecutionContext } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { GRACE_MS, ROUND_MS, newRun } from '../src/game-logic';
import { mirrorUpsertStmt } from '../src/d1-mirror';
import { RENUMBER_PICK_NO_SQL } from './catalogue';
import {
  call,
  createProfile,
  inPlayer,
  liveRun,
  missingKeys,
  playerStub,
  rewindRound,
  setupAuth,
  userSession,
  userStats,
  wrongKeysFor,
} from './helpers';

beforeAll(setupAuth);

// ---------------------------------------------------------------------------------------------
// WebSocket test client
// ---------------------------------------------------------------------------------------------
interface TestSocket {
  ws: WebSocket;
  send(msg: unknown): void;
  /** Next server frame (parsed), in order. */
  next(): Promise<any>;
  closed: Promise<number>;
}

async function rawUpgrade(path: string, headers: Record<string, string> = {}): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(`https://api.test${path}`, { headers: { Upgrade: 'websocket', ...headers } }), env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

async function connect(token: string): Promise<TestSocket> {
  const ticket = await call('POST', '/api/games/ticket', { token });
  expect(ticket.status).toBe(200);
  const res = await rawUpgrade(`/api/games/ws?ticket=${encodeURIComponent(ticket.body.ticket)}`);
  expect(res.status).toBe(101);
  const ws = res.webSocket!;
  ws.accept();
  const inbox: any[] = [];
  const waiters: ((m: any) => void)[] = [];
  ws.addEventListener('message', (e) => {
    const data = typeof e.data === 'string' && e.data.startsWith('{') ? JSON.parse(e.data) : e.data;
    const w = waiters.shift();
    if (w) w(data);
    else inbox.push(data);
  });
  const closed = new Promise<number>((resolve) => ws.addEventListener('close', (e) => resolve(e.code)));
  return {
    ws,
    send: (msg) => ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)),
    next: () =>
      inbox.length
        ? Promise.resolve(inbox.shift())
        : new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('no frame within 2s')), 2000);
            waiters.push((m) => {
              clearTimeout(timer);
              resolve(m);
            });
          }),
    closed,
  };
}

const title = async (uid: string) => (await inPlayer(uid, async (g) => g.run.title)) as string;

// ---------------------------------------------------------------------------------------------
describe('PlayerGame (Durable Object)', () => {
  it('a guess mid-round never touches D1; the round result is recorded at the end', async () => {
    const token = await createProfile('u-do-mirror', 'mirror');
    const start = await call('POST', '/api/games/start', { token });
    const sessionId = start.body.sessionId;
    const before = await liveRun('u-do-mirror');
    const [wrong] = wrongKeysFor(before.title, 1);

    const res = await call('POST', '/api/games/guess', { token, body: { key: wrong, sessionId } });
    expect(res.body).toMatchObject({ outcome: 'wrong', lives: 5 });
    expect(res.headers.get('Server-Timing')).toMatch(/do;dur=.*total;dur=/);
    // D1 is untouched mid-round (and a start writes no mirror row).
    expect(await userSession('u-do-mirror')).toBeNull();

    for (const key of wrongKeysFor(before.title, 6).slice(1)) await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    expect(await userSession('u-do-mirror')).toMatchObject({ session_id: sessionId, status: 'lost', lives: 0 });
  });

  it('the alarm ends an abandoned round at its deadline and records the loss', async () => {
    const token = await createProfile('u-do-alarm', 'alarmed');
    await call('POST', '/api/games/start', { token });
    await env.DB.prepare('UPDATE statistics SET current_streak = 4 WHERE uid = ?').bind('u-do-alarm').run();
    await rewindRound('u-do-alarm', ROUND_MS + GRACE_MS + 10);

    expect(await runDurableObjectAlarm(playerStub('u-do-alarm') as any)).toBe(true);
    expect((await userSession('u-do-alarm')).status).toBe('lost');
    expect((await userStats('u-do-alarm')).current_streak).toBe(0);
    expect(await inPlayer('u-do-alarm', async (g) => g.run.status)).toBe('lost');
    // Nothing left to do: no further alarm.
    expect(await inPlayer('u-do-alarm', async (_g, state) => state.storage.getAlarm())).toBeNull();
  });

  it('a failed D1 write stays in the outbox and is retried by the alarm', async () => {
    const token = await createProfile('u-do-retry', 'retrier');
    const start = await call('POST', '/api/games/start', { token });
    const sessionId = start.body.sessionId;
    const t = await title('u-do-retry');

    // Break D1 for this object only.
    await inPlayer('u-do-retry', async (g) => {
      g.realEnv = g.env;
      g.env = { ...g.env, DB: { ...g.env.DB, batch: () => Promise.reject(new Error('D1 down')), prepare: g.env.DB.prepare.bind(g.env.DB) } };
    });
    let res: any;
    for (const key of missingKeys(t, start.body.guessedKeys)) res = await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    // The player still gets the result.
    expect(res.body.status).toBe('round_won');
    expect((await userStats('u-do-retry')).rounds_won).toBe(0);
    expect(await inPlayer('u-do-retry', async (g) => g.outbox.length)).toBe(1);
    expect(await inPlayer('u-do-retry', async (_g, state) => state.storage.getAlarm())).not.toBeNull();

    await inPlayer('u-do-retry', async (g) => {
      g.env = g.realEnv;
    });
    await runDurableObjectAlarm(playerStub('u-do-retry') as any);
    expect(await userStats('u-do-retry')).toMatchObject({ rounds_won: 1, current_streak: 1 });
    expect(await inPlayer('u-do-retry', async (g) => g.outbox.length)).toBe(0);

    // A repeated flush of the same result is a no-op (guarded on the mirror row).
    await inPlayer('u-do-retry', async (g) => {
      g.outbox.push({ id: 'dup', kind: 'round-end', prev: { ...g.run, status: 'active' }, next: g.run, timeout: false, at: Date.now() });
      await g.flush();
    });
    expect((await userStats('u-do-retry')).rounds_won).toBe(1);
  });

  it('picks up a run that was in progress in D1 before the object existed', async () => {
    const token = await createProfile('u-do-hydrate', 'hydrated');
    const movie = await env.DB.prepare("SELECT id, title FROM movies WHERE title = 'heat'").first<{ id: number; title: string }>();
    const legacy = newRun({ id: movie!.id, title: movie!.title }, Date.now());
    await mirrorUpsertStmt(env.DB, 'u-do-hydrate', legacy).run();

    const [wrong] = wrongKeysFor('heat', 1);
    const res = await call('POST', '/api/games/guess', { token, body: { key: wrong, sessionId: legacy.sessionId } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sessionId: legacy.sessionId, outcome: 'wrong', lives: 5 });
  });

  it('prefetches the next movie and uses it for the next round', async () => {
    const token = await createProfile('u-do-prefetch', 'prefetch');
    const start = await call('POST', '/api/games/start', { token });
    const sessionId = start.body.sessionId;
    let prefetched: { id: number } | null = null;
    for (let i = 0; i < 20 && !prefetched; i++) {
      prefetched = await inPlayer('u-do-prefetch', async (g) => g.nextMovie);
      if (!prefetched) await new Promise((r) => setTimeout(r, 10));
    }
    expect(prefetched).not.toBeNull();
    const t = await title('u-do-prefetch');
    for (const key of missingKeys(t, start.body.guessedKeys)) await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    const next = await call('POST', '/api/games/next', { token, body: { sessionId } });
    expect(next.body).toMatchObject({ round: 2, status: 'active' });
    expect((await liveRun('u-do-prefetch')).movieId).toBe(prefetched!.id);
  });

  it('ignores a prefetched movie that a catalogue import has since deleted', async () => {
    const token = await createProfile('u-do-stale-next', 'stalenext');
    await call('POST', '/api/games/start', { token });
    let prefetched: { id: number } | null = null;
    for (let i = 0; i < 20 && !prefetched; i++) {
      prefetched = await inPlayer('u-do-stale-next', async (g) => g.nextMovie);
      if (!prefetched) await new Promise((r) => setTimeout(r, 10));
    }
    expect(prefetched).not.toBeNull();
    // What `import` does to a retired movie no session points at. With the tiny test catalogue,
    // an earlier test's session may hold the same movie, so detach those first.
    await env.DB.batch([
      env.DB.prepare('DELETE FROM game_sessions WHERE movie_id = ?').bind(prefetched!.id),
      env.DB.prepare('DELETE FROM movies WHERE id = ?').bind(prefetched!.id),
    ]);

    const restart = await call('POST', '/api/games/start', { token });
    expect(restart.status).toBe(200);
    expect(restart.body).toMatchObject({ round: 1, status: 'active' });
    expect((await liveRun('u-do-stale-next')).movieId).not.toBe(prefetched!.id);
  });

  it('starts a new run on an easy movie, not on a leftover prefetch from later rounds', async () => {
    const token = await createProfile('u-do-pool-next', 'poolnext');
    await call('POST', '/api/games/start', { token });
    let prefetched: { id: number } | null = null;
    for (let i = 0; i < 20 && !prefetched; i++) {
      prefetched = await inPlayer('u-do-pool-next', async (g) => g.nextMovie);
      if (!prefetched) await new Promise((r) => setTimeout(r, 10));
    }
    expect(prefetched).not.toBeNull();
    // As if the movie had been prefetched for round 11+: far down a big catalogue, outside round 1's pool.
    await env.DB.prepare('UPDATE movies SET pick_no = 5000 WHERE id = ?').bind(prefetched!.id).run();
    try {
      const restart = await call('POST', '/api/games/start', { token });
      expect(restart.body).toMatchObject({ round: 1, status: 'active' });
      expect((await liveRun('u-do-pool-next')).movieId).not.toBe(prefetched!.id);
    } finally {
      await env.DB.prepare(RENUMBER_PICK_NO_SQL).run();
    }
  });

  it('account deletion wipes the object', async () => {
    const token = await createProfile('u-do-delete', 'deleteme');
    await call('POST', '/api/games/start', { token });
    expect((await call('DELETE', '/api/me', { token })).status).toBe(200);
    expect(await inPlayer('u-do-delete', async (_g, state) => (await state.storage.list()).size)).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------
describe('game WebSocket', () => {
  it('requires a valid ticket, a signed-in caller and an allowed origin', async () => {
    expect((await call('POST', '/api/games/ticket')).status).toBe(401);
    expect((await rawUpgrade('/api/games/ws')).status).toBe(401);
    expect((await rawUpgrade('/api/games/ws?ticket=forged')).status).toBe(401);
    const token = await createProfile('u-ws-auth', 'wsauth');
    const { body } = await call('POST', '/api/games/ticket', { token });
    expect(body.expiresIn).toBe(60);
    // A guest state token is not a ticket (different key purpose).
    const guest = await call('POST', '/api/games/start');
    expect((await rawUpgrade(`/api/games/ws?ticket=${guest.body.stateToken}`)).status).toBe(401);
    expect((await rawUpgrade(`/api/games/ws?ticket=${body.ticket}`, { Origin: 'https://evil.example' })).status).toBe(403);
    const ctx = createExecutionContext();
    const plain = await app.fetch(new Request(`https://api.test/api/games/ws?ticket=${body.ticket}`), env, ctx);
    expect(plain.status).toBe(426);
  });

  it('plays a round: hello, start, pipelined guesses in order, pushed achievements', async () => {
    const token = await createProfile('u-ws-play', 'wsplay');
    const s = await connect(token);
    s.send({ t: 'hello', v: 1 });
    expect(await s.next()).toEqual({ t: 'idle' });

    s.send({ t: 'start', rid: 'r1' });
    const started = await s.next();
    expect(started).toMatchObject({ t: 'view', rid: 'r1', view: { round: 1, status: 'active' } });
    expect(started.view.newAchievements).toEqual(['games_1']);
    expect(started.view.answer).toBeUndefined();

    // Fire every remaining letter without waiting for replies.
    const keys = missingKeys(await title('u-ws-play'), started.view.guessedKeys);
    for (const key of keys) s.send({ t: 'guess', key });
    const views = [];
    for (const _ of keys) views.push(await s.next());
    expect(views.map((m) => m.view.key)).toEqual(keys);
    expect(views.every((m) => m.view.outcome === 'correct')).toBe(true);
    expect(views.at(-1).view).toMatchObject({ status: 'round_won', roundsWon: 1 });
    expect(views.at(-1).view.answer).toBeTruthy();

    const pushed = await s.next();
    expect(pushed).toMatchObject({ t: 'achievements' });
    expect(pushed.ids).toEqual(expect.arrayContaining(['rounds_1']));
    expect(await userStats('u-ws-play')).toMatchObject({ rounds_won: 1 });

    // Snapshot after a reconnect-style hello.
    s.send({ t: 'hello', v: 1 });
    expect(await s.next()).toMatchObject({ t: 'view', view: { status: 'round_won' } });

    s.send({ t: 'next', rid: 'r2' });
    expect(await s.next()).toMatchObject({ t: 'view', rid: 'r2', view: { round: 2, status: 'active' } });
    s.ws.close(1000);
  });

  it('replies with errors in the HTTP vocabulary', async () => {
    const token = await createProfile('u-ws-err', 'wserr');
    const s = await connect(token);
    s.send({ t: 'guess', key: 'a' });
    expect(await s.next()).toMatchObject({ t: 'error', code: 'NO_SESSION' });
    s.send({ t: 'start' });
    await s.next();
    s.send({ t: 'guess', key: '!!' });
    expect(await s.next()).toMatchObject({ t: 'error', code: 'INVALID_KEY' });
    s.send({ t: 'timeout', rid: 'x' });
    const early = await s.next();
    expect(early).toMatchObject({ t: 'error', code: 'TOO_EARLY', rid: 'x' });
    expect(early.retryAfterMs).toBeGreaterThan(0);
    s.send('not json');
    expect(await s.next()).toMatchObject({ t: 'error', code: 'INVALID_MESSAGE' });
    s.ws.close(1000);
  });

  it('the alarm pushes the timeout to the connected player', async () => {
    const token = await createProfile('u-ws-alarm', 'wsalarm');
    const s = await connect(token);
    s.send({ t: 'start' });
    await s.next();
    await rewindRound('u-ws-alarm', ROUND_MS + GRACE_MS + 10);
    await runDurableObjectAlarm(playerStub('u-ws-alarm') as any);
    expect(await s.next()).toMatchObject({ t: 'view', view: { status: 'lost', outcome: 'timeout' } });
    s.ws.close(1000);
  });

  it('one socket per player: a new connection or an HTTP start replaces it', async () => {
    const token = await createProfile('u-ws-one', 'wsone');
    const first = await connect(token);
    const second = await connect(token);
    expect(await first.closed).toBe(4001);
    await call('POST', '/api/games/start', { token });
    expect(await second.closed).toBe(4001);
  });

  it('closes on an unsupported protocol version, on deletion and when flooded', async () => {
    const token = await createProfile('u-ws-close', 'wsclose');
    const old = await connect(token);
    old.send({ t: 'hello', v: 99 });
    expect(await old.closed).toBe(4400);

    const flood = await connect(token);
    for (let i = 0; i < 40; i++) flood.send({ t: 'hello', v: 1 });
    expect(await flood.closed).toBe(4008);

    const doomed = await connect(token);
    await call('DELETE', '/api/me', { token });
    expect(await doomed.closed).toBe(4003);
  });
});

// ---------------------------------------------------------------------------------------------
describe('free-plan budget (storage rows written)', () => {
  const storedRun = (uid: string) => inPlayer(uid, async (_g, state) => (await state.storage.get<any>('state')).run);

  /** Counts this object's storage writes while `fn` runs. */
  async function countWrites(uid: string, fn: () => Promise<void>): Promise<{ puts: number; alarms: number; deletes: number }> {
    await inPlayer(uid, async (_g, state) => {
      const storage = state.storage as any;
      const counts = { puts: 0, alarms: 0, deletes: 0 };
      storage.__counts = counts;
      for (const [name, key] of [['put', 'puts'], ['setAlarm', 'alarms'], ['delete', 'deletes']] as const) {
        const original = storage[name].bind(storage);
        storage[name] = (...args: unknown[]) => {
          counts[key]++;
          return original(...args);
        };
      }
    });
    await fn();
    return inPlayer(uid, async (_g, state) => (state.storage as any).__counts);
  }

  it('a won round over the socket writes storage only at its boundaries', async () => {
    const token = await createProfile('u-budget', 'budget');
    const s = await connect(token);
    s.send({ t: 'hello', v: 1 });
    await s.next();
    const writes = await countWrites('u-budget', async () => {
      s.send({ t: 'start' });
      const started = await s.next();
      const keys = missingKeys(await title('u-budget'), started.view.guessedKeys);
      const [wrong] = wrongKeysFor(await title('u-budget'), 1);
      for (const key of [wrong!, ...keys]) s.send({ t: 'guess', key });
      for (const _ of [wrong, ...keys]) await s.next();
      await s.next(); // achievements push, once the result is recorded
      s.send({ t: 'next', rid: 'n' });
      expect(await s.next()).toMatchObject({ rid: 'n', view: { round: 2, status: 'active' } });
    });
    // start, round end, next: one `state` write each; an alarm per round; no deletes.
    expect(writes).toEqual({ puts: 3, alarms: 2, deletes: 0 });
    s.ws.close(1000);
  });

  it('mid-round guesses live in the socket attachment, survive a wake, and are saved when it closes', async () => {
    const token = await createProfile('u-hot', 'hotround');
    const s = await connect(token);
    s.send({ t: 'start' });
    await s.next();
    const [wrong] = wrongKeysFor(await title('u-hot'), 1);
    s.send({ t: 'guess', key: wrong });
    expect((await s.next()).view).toMatchObject({ outcome: 'wrong', lives: 5 });
    expect((await storedRun('u-hot')).guessedKeys).not.toContain(wrong);

    // As after hibernation: memory comes from storage, then the attachment folds the guess back in.
    const woken = await inPlayer('u-hot', async (g) => {
      g.run = null;
      g.dirty = false;
      await g.load();
      return g.run;
    });
    expect(woken).toMatchObject({ lives: 5 });
    expect(woken.guessedKeys).toContain(wrong);

    // Disconnecting can't undo a wrong guess: the close saves it.
    s.ws.close(1000);
    let saved: any;
    for (let i = 0; i < 50; i++) {
      saved = await storedRun('u-hot');
      if (saved.guessedKeys.includes(wrong)) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(saved).toMatchObject({ lives: 5 });
    expect(saved.guessedKeys).toContain(wrong);
  });

  it('a new connection saves the previous socket\'s unsaved guesses before replacing it', async () => {
    const token = await createProfile('u-hot-replace', 'hotreplace');
    const first = await connect(token);
    first.send({ t: 'start' });
    await first.next();
    const [wrong] = wrongKeysFor(await title('u-hot-replace'), 1);
    first.send({ t: 'guess', key: wrong });
    await first.next();
    const second = await connect(token);
    expect(await first.closed).toBe(4001);
    expect((await storedRun('u-hot-replace')).guessedKeys).toContain(wrong);
    second.send({ t: 'hello', v: 1 });
    expect((await second.next()).view).toMatchObject({ lives: 5 });
    second.ws.close(1000);
  });

  it('moves the pre-`state` storage layout into one key on the first write', async () => {
    const token = await createProfile('u-legacy', 'legacykeys');
    const movie = await env.DB.prepare("SELECT id, title FROM movies WHERE title = 'heat'").first<{ id: number; title: string }>();
    const run = newRun({ id: movie!.id, title: movie!.title }, Date.now());
    const loaded = await inPlayer('u-legacy', async (g, state) => {
      await state.storage.put({ meta: { uid: 'u-legacy' }, run, recent: [movie!.id] });
      await g.load();
      return { run: g.run, recent: g.recent, legacy: g.legacy };
    });
    expect(loaded).toMatchObject({ run: { sessionId: run.sessionId }, recent: [movie!.id], legacy: true });

    const [wrong] = wrongKeysFor('heat', 1);
    const res = await call('POST', '/api/games/guess', { token, body: { key: wrong, sessionId: run.sessionId } });
    expect(res.body).toMatchObject({ sessionId: run.sessionId, lives: 5 });
    expect(await inPlayer('u-legacy', async (_g, state) => [...(await state.storage.list()).keys()])).toEqual(['state']);
  });

  it('records each round once: a stale outbox entry replayed after a later round changes nothing', async () => {
    const token = await createProfile('u-replay', 'replayer');
    const start = await call('POST', '/api/games/start', { token });
    const sessionId = start.body.sessionId;
    let t = await title('u-replay');
    for (const key of missingKeys(t, start.body.guessedKeys)) await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    const round1 = await inPlayer('u-replay', async (g) => g.run);
    await call('POST', '/api/games/next', { token, body: { sessionId } });
    t = await title('u-replay');
    const live = await liveRun('u-replay');
    for (const key of missingKeys(t, live.guessedKeys)) await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    expect(await userStats('u-replay')).toMatchObject({ rounds_won: 2, current_streak: 2 });

    // Round 1's result, flushed again (as after a wake that lost the "done" marker).
    await inPlayer('u-replay', async (g) => {
      g.outbox.push({ id: 'stale', kind: 'round-end', prev: { ...round1, status: 'active' }, next: round1, timeout: false, at: Date.now() });
      await g.flush();
    });
    expect(await userStats('u-replay')).toMatchObject({ rounds_won: 2, current_streak: 2 });
    expect(await userSession('u-replay')).toMatchObject({ round: 2, status: 'round_won' });
  });
});
