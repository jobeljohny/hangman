import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import app from '../src/index';
import { call, missingKeys, readGuest, wrongKeysFor } from './helpers';

interface TestSocket {
  ws: WebSocket;
  send(msg: unknown): void;
  next(): Promise<any>;
  closed: Promise<number>;
}

async function upgrade(headers: Record<string, string> = {}): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await app.fetch(
    new Request('https://api.test/api/games/guest-ws', { headers: { Upgrade: 'websocket', ...headers } }),
    env,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}

async function connectGuest(): Promise<TestSocket> {
  const res = await upgrade();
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

describe('guest game WebSocket', () => {
  it('needs an upgrade and an allowed origin; no credentials', async () => {
    const ctx = createExecutionContext();
    const plain = await app.fetch(new Request('https://api.test/api/games/guest-ws'), env, ctx);
    expect(plain.status).toBe(426);
    expect((await upgrade({ Origin: 'https://evil.example' })).status).toBe(403);
    expect((await upgrade({ Origin: 'https://api.test' })).status).toBe(101);
  });

  it('plays a run: hello, start, pipelined guesses, next; every reply carries the token', async () => {
    const s = await connectGuest();
    s.send({ t: 'hello', v: 1 });
    expect(await s.next()).toEqual({ t: 'idle' });

    s.send({ t: 'start', rid: 's' });
    const started = await s.next();
    expect(started).toMatchObject({ t: 'view', rid: 's', view: { round: 1, status: 'active' } });
    expect(started.view.sessionId).toBeUndefined();
    expect(started.view.answer).toBeUndefined();
    const title = (await readGuest(started.view.stateToken)).title;

    const keys = missingKeys(title, started.view.guessedKeys);
    for (const key of keys) s.send({ t: 'guess', key });
    const views = [];
    for (const _ of keys) views.push(await s.next());
    expect(views.map((m) => m.view.key)).toEqual(keys);
    expect(views.every((m) => typeof m.view.stateToken === 'string')).toBe(true);
    expect(views.at(-1).view).toMatchObject({ status: 'round_won', roundsWon: 1, answer: title });

    s.send({ t: 'next', rid: 'n' });
    const next = await s.next();
    expect(next).toMatchObject({ rid: 'n', view: { round: 2, status: 'active' } });
    const round2 = await readGuest(next.view.stateToken);
    expect(round2.usedMovieIds).toHaveLength(2);

    // The token works with the HTTP routes too (the client's fallback).
    const [wrong] = wrongKeysFor(round2.title, 1);
    const http = await call('POST', '/api/games/guess', { body: { key: wrong, stateToken: next.view.stateToken } });
    expect(http.body).toMatchObject({ round: 2, outcome: 'wrong', lives: 5 });
    s.ws.close(1000);
  });

  it('a reconnect restores the run from the token sent in hello', async () => {
    const first = await connectGuest();
    first.send({ t: 'start' });
    const started = (await first.next()).view;
    const title = (await readGuest(started.stateToken)).title;
    const [wrong] = wrongKeysFor(title, 1);
    first.send({ t: 'guess', key: wrong });
    const after = (await first.next()).view;
    first.ws.close(1000);

    const second = await connectGuest();
    second.send({ t: 'hello', v: 1, token: after.stateToken });
    const restored = await second.next();
    expect(restored, JSON.stringify(restored)).toMatchObject({ t: 'view', view: { round: 1, lives: 5, guessedKeys: after.guessedKeys } });
    second.send({ t: 'guess', key: wrong });
    expect((await second.next()).view).toMatchObject({ outcome: 'repeat', lives: 5 });
    second.ws.close(1000);
  });

  it('replies with errors in the HTTP vocabulary; a lost run has no token', async () => {
    const s = await connectGuest();
    s.send({ t: 'hello', v: 1, token: 'forged' });
    expect(await s.next()).toEqual({ t: 'idle' });
    s.send({ t: 'start' });
    const started = (await s.next()).view;
    s.send({ t: 'next', rid: 'x' });
    expect(await s.next()).toMatchObject({ t: 'error', code: 'ROUND_NOT_WON', rid: 'x' });
    s.send({ t: 'timeout', rid: 't' });
    const early = await s.next();
    expect(early).toMatchObject({ t: 'error', code: 'TOO_EARLY', rid: 't' });
    expect(early.retryAfterMs).toBeGreaterThan(0);
    s.send({ t: 'guess', key: '!!' });
    expect(await s.next()).toMatchObject({ t: 'error', code: 'INVALID_KEY' });

    const title = (await readGuest(started.stateToken)).title;
    let last: any;
    for (const key of wrongKeysFor(title, 6)) s.send({ t: 'guess', key });
    for (let i = 0; i < 6; i++) last = await s.next();
    expect(last.view).toMatchObject({ status: 'lost', answer: title });
    expect(last.view.stateToken).toBeUndefined();
    s.ws.close(1000);
  });

  it('without a run (a fresh or evicted object) a command closes the socket so the client reconnects with its token', async () => {
    const s = await connectGuest();
    s.send({ t: 'guess', key: 'a' });
    expect(await s.closed).toBe(4009);
  });

  it('closes on an unsupported protocol version and when flooded', async () => {
    const old = await connectGuest();
    old.send({ t: 'hello', v: 99 });
    expect(await old.closed).toBe(4400);
    const flood = await connectGuest();
    for (let i = 0; i < 60; i++) flood.send({ t: 'hello', v: 1 });
    expect(await flood.closed).toBe(4008);
  });
});
