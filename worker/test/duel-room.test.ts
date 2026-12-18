import { createExecutionContext, env, runDurableObjectAlarm, runInDurableObject, waitOnExecutionContext } from 'cloudflare:test';
import { DUEL_CLOSE, DUEL_PROTOCOL_VERSION, WS_CLOSE, isRoomCode, type DuelRoom as DuelRoomView } from '@hangman/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { LOBBY_DISCONNECT_GRACE_MS, type DuelRoom, type RoomState } from '../src/duel-room';
import { call, createProfile, setupAuth } from './helpers';

beforeAll(setupAuth);

// ---------------------------------------------------------------------------------------------
// WebSocket test client
// ---------------------------------------------------------------------------------------------
interface TestSocket {
  send(msg: unknown): void;
  /** Next server frame, in order. */
  next(): Promise<any>;
  /** Skips frames until one matches. */
  until(pred: (m: any) => boolean): Promise<any>;
  /** Next `room` snapshot. */
  room(): Promise<DuelRoomView>;
  close(): void;
  closed: Promise<number>;
}

async function upgrade(path: string): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(`https://api.test${path}`, { headers: { Upgrade: 'websocket' } }), env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

async function open(token: string, code: string): Promise<TestSocket> {
  const ticket = await call('POST', '/api/games/ticket', { token });
  const res = await upgrade(`/api/duels/${code}/ws?ticket=${encodeURIComponent(ticket.body.ticket)}`);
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
  const next = () =>
    inbox.length
      ? Promise.resolve(inbox.shift())
      : new Promise<any>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('no frame within 2s')), 2000);
          waiters.push((m) => {
            clearTimeout(timer);
            resolve(m);
          });
        });
  const until = async (pred: (m: any) => boolean) => {
    for (;;) {
      const m = await next();
      if (pred(m)) return m;
    }
  };
  return {
    send: (msg) => ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)),
    next,
    until,
    room: async () => (await until((m) => m.t === 'room')).room,
    close: () => ws.close(1000, 'bye'),
    closed,
  };
}

/** Opens a socket and says hello; returns it with the first snapshot. */
async function join(token: string, code: string) {
  const s = await open(token, code);
  s.send({ t: 'hello', v: DUEL_PROTOCOL_VERSION });
  return { s, room: await s.room() };
}

async function createRoom(token: string, rounds = 3): Promise<string> {
  const res = await call('POST', '/api/duels', { token, body: { rounds } });
  expect(res.status).toBe(201);
  return res.body.code;
}

const stub = (code: string) => env.DUEL.get(env.DUEL.idFromName(code)) as DurableObjectStub<DuelRoom>;
const stored = (code: string) =>
  runInDurableObject(stub(code), (_i, state) => state.storage.get<RoomState>('room'));
const patch = (code: string, fn: (r: RoomState) => void) =>
  runInDurableObject(stub(code), async (instance: DuelRoom, state) => {
    const room = (await state.storage.get<RoomState>('room'))!;
    fn(room);
    await state.storage.put('room', room);
    (instance as unknown as { room: RoomState }).room = room;
  });

let n = 0;
/** A fresh signed-in player with a profile. */
async function player(name = 'player'): Promise<{ uid: string; token: string }> {
  const uid = `u-duel-${++n}`;
  return { uid, token: await createProfile(uid, `${name}${n}`) };
}

// ---------------------------------------------------------------------------------------------
describe('POST /api/duels', () => {
  it('needs a signed-in player with a profile and 3 or 5 rounds', async () => {
    expect((await call('POST', '/api/duels', { body: { rounds: 3 } })).status).toBe(401);

    const { token } = await player();
    const bad = await call('POST', '/api/duels', { token, body: { rounds: 10 } });
    expect(bad).toMatchObject({ status: 400, body: { error: 'INVALID_ROUNDS' } });

    const { idToken } = await import('./helpers');
    const noProfile = await call('POST', '/api/duels', { token: await idToken('u-duel-noprofile'), body: { rounds: 3 } });
    expect(noProfile).toMatchObject({ status: 404, body: { error: 'PROFILE_REQUIRED' } });
  });

  it('creates a lobby with the caller as host', async () => {
    const host = await player('host');
    const code = await createRoom(host.token, 5);
    expect(isRoomCode(code)).toBe(true);
    const room = (await stored(code))!;
    expect(room).toMatchObject({ code, hostUid: host.uid, rounds: 5, phase: 'lobby', round: 0 });
    expect(room.players.map((p) => p.uid)).toEqual([host.uid]);
  });
});

describe('DuelRoom lobby', () => {
  it('rejects bad codes over HTTP and unknown rooms with an error frame', async () => {
    const { token } = await player();
    const ticket = (await call('POST', '/api/games/ticket', { token })).body.ticket;
    expect((await upgrade(`/api/duels/abc/ws?ticket=${ticket}`)).status).toBe(404);
    expect((await upgrade('/api/duels/ABC234/ws?ticket=nope')).status).toBe(401);

    const s = await open(token, 'ZZZZZZ');
    s.send({ t: 'hello', v: DUEL_PROTOCOL_VERSION });
    expect(await s.next()).toEqual({ t: 'error', code: 'ROOM_NOT_FOUND' });
    expect(await s.closed).toBe(DUEL_CLOSE.ROOM_CLOSED);
    // Probing an unknown code stores nothing.
    expect(await stored('ZZZZZZ')).toBeUndefined();
  });

  it('closes on an unsupported protocol version', async () => {
    const host = await player();
    const code = await createRoom(host.token);
    const s = await open(host.token, code);
    s.send({ t: 'hello', v: 999 });
    expect(await s.closed).toBe(WS_CLOSE.UNSUPPORTED);
  });

  it('players join in order and everyone gets the snapshot', async () => {
    const host = await player('host');
    const guest = await player('guest');
    const code = await createRoom(host.token);

    const h = await join(host.token, code);
    expect(h.room).toMatchObject({ code, phase: 'lobby', hostUid: host.uid, rounds: 3, round: 0, board: null });
    expect(h.room.players).toEqual([
      { uid: host.uid, username: expect.any(String), rank: null, roundsWon: 0, status: 'waiting', connected: true, score: 0 },
    ]);

    const g = await join(guest.token, code);
    expect(g.room.players.map((p) => p.uid)).toEqual([host.uid, guest.uid]);
    expect((await h.s.room()).players).toHaveLength(2);
  });

  it('shows the global rank of ranked players', async () => {
    const top = await player('top');
    await env.DB.prepare('UPDATE statistics SET highscore = 999999, rounds_won = 42 WHERE uid = ?').bind(top.uid).run();
    const code = await createRoom(top.token);
    const { room } = await join(top.token, code);
    expect(room.players[0]).toMatchObject({ rank: 1, roundsWon: 42 });
  });

  it('only the host configures and starts; start needs 2 connected players and locks the room', async () => {
    const host = await player('host');
    const guest = await player('guest');
    const late = await player('late');
    const code = await createRoom(host.token);
    const h = await join(host.token, code);

    h.s.send({ t: 'start' });
    expect(await h.s.next()).toEqual({ t: 'error', code: 'NOT_ENOUGH_PLAYERS' });

    const g = await join(guest.token, code);
    await h.s.room();
    g.s.send({ t: 'config', rounds: 5 });
    expect(await g.s.next()).toEqual({ t: 'error', code: 'NOT_HOST' });
    g.s.send({ t: 'start' });
    expect(await g.s.next()).toEqual({ t: 'error', code: 'NOT_HOST' });

    h.s.send({ t: 'config', rounds: 4 });
    expect(await h.s.next()).toEqual({ t: 'error', code: 'INVALID_ROUNDS' });
    h.s.send({ t: 'config', rounds: 5 });
    expect((await h.s.room()).rounds).toBe(5);
    expect((await g.s.room()).rounds).toBe(5);

    h.s.send({ t: 'start' });
    const started = await h.s.room();
    expect(started.phase).toBe('splash');
    expect(started.phaseEndsAt).toBeGreaterThan(started.serverNow);
    expect((await g.s.room()).phase).toBe('splash');

    const l = await open(late.token, code);
    l.send({ t: 'hello', v: DUEL_PROTOCOL_VERSION });
    expect(await l.next()).toEqual({ t: 'error', code: 'ROOM_LOCKED' });
    expect(await l.closed).toBe(DUEL_CLOSE.ROOM_CLOSED);
  });

  it('holds at most 5 players', async () => {
    const players = await Promise.all([1, 2, 3, 4, 5, 6].map(() => player('full')));
    const code = await createRoom(players[0]!.token);
    for (const p of players.slice(0, 5)) await join(p.token, code);
    const sixth = await open(players[5]!.token, code);
    sixth.send({ t: 'hello', v: DUEL_PROTOCOL_VERSION });
    expect(await sixth.next()).toEqual({ t: 'error', code: 'ROOM_FULL' });
    expect((await stored(code))!.players).toHaveLength(5);
  });

  it('passes the host role on when the host leaves, and deletes the room when everyone left', async () => {
    const host = await player('host');
    const guest = await player('guest');
    const code = await createRoom(host.token);
    const h = await join(host.token, code);
    const g = await join(guest.token, code);

    h.s.send({ t: 'leave' });
    expect(await h.s.closed).toBe(DUEL_CLOSE.LEFT);
    const after = await g.s.until((m) => m.t === 'room' && m.room.players.length === 1);
    expect(after.room.hostUid).toBe(guest.uid);

    g.s.send({ t: 'leave' });
    expect(await g.s.closed).toBe(DUEL_CLOSE.LEFT);
    expect(await stored(code)).toBeUndefined();
  });

  it('a second connection of the same player replaces the first', async () => {
    const host = await player('host');
    const code = await createRoom(host.token);
    const first = await join(host.token, code);
    const second = await join(host.token, code);
    expect(await first.s.closed).toBe(WS_CLOSE.REPLACED);
    expect(second.room.players).toHaveLength(1);
    expect(second.room.players[0]!.connected).toBe(true);
    // The replaced socket's close doesn't mark the player as disconnected.
    expect((await stored(code))!.players[0]!.disconnectedAt).toBeNull();
  });

  it('marks disconnects, and drops players gone longer than the grace period', async () => {
    const host = await player('host');
    const guest = await player('guest');
    const code = await createRoom(host.token);
    const h = await join(host.token, code);
    const g = await join(guest.token, code);
    await h.s.room();

    h.s.close();
    expect(await g.s.until((m) => m.t === 'peer')).toEqual({ t: 'peer', uid: host.uid, status: 'waiting', connected: false });

    // Not yet past the grace period: the alarm keeps them.
    await runDurableObjectAlarm(stub(code));
    expect((await stored(code))!.players).toHaveLength(2);

    await patch(code, (r) => {
      r.players[0]!.disconnectedAt = Date.now() - LOBBY_DISCONNECT_GRACE_MS - 1;
    });
    await runDurableObjectAlarm(stub(code));
    const room = await g.s.room();
    expect(room.players.map((p) => p.uid)).toEqual([guest.uid]);
    expect(room.hostUid).toBe(guest.uid);
  });

  it('deletes a room whose host never connected', async () => {
    const host = await player('host');
    const code = await createRoom(host.token);
    await patch(code, (r) => {
      r.players[0]!.disconnectedAt = Date.now() - LOBBY_DISCONNECT_GRACE_MS - 1;
    });
    await runDurableObjectAlarm(stub(code));
    expect(await stored(code)).toBeUndefined();
  });

  it('expires idle rooms', async () => {
    const host = await player('host');
    const code = await createRoom(host.token);
    const h = await join(host.token, code);
    await patch(code, (r) => {
      r.lastActivity = 0;
    });
    await runDurableObjectAlarm(stub(code));
    expect(await h.s.closed).toBe(DUEL_CLOSE.ROOM_CLOSED);
    expect(await stored(code)).toBeUndefined();
  });

  it('rejects malformed frames and commands before hello', async () => {
    const host = await player('host');
    const code = await createRoom(host.token);
    const s = await open(host.token, code);
    s.send('not json');
    expect(await s.next()).toEqual({ t: 'error', code: 'INVALID_MESSAGE' });
    s.send({ t: 'start' });
    expect(await s.next()).toEqual({ t: 'error', code: 'INVALID_STATE' });
  });
});

describe('duel stats', () => {
  it('GET /api/me/stats includes duel counts', async () => {
    const { token } = await player();
    const res = await call('GET', '/api/me/stats', { token });
    expect(res.body.statistics).toMatchObject({ duelsPlayed: 0, duelsWon: 0 });
  });
});
