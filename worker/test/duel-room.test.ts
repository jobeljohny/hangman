import { createExecutionContext, env, runDurableObjectAlarm, runInDurableObject, waitOnExecutionContext } from 'cloudflare:test';
import { DUEL_CLOSE, DUEL_PROTOCOL_VERSION, WS_CLOSE, isRoomCode, type DuelRoom as DuelRoomView } from '@hangman/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import app from '../src/index';
import { DUEL_GRACE_MS, LOBBY_DISCONNECT_GRACE_MS, type DuelRoom, type RoomState } from '../src/duel-room';
import { ROUND_MS } from '../src/game-logic';
import { call, createProfile, missingKeys, setupAuth, wrongKeysFor } from './helpers';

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
    // The live room: storage can lag behind by the guesses kept in socket attachments.
    const live = instance as unknown as { room: RoomState | null };
    const room = live.room ?? (await state.storage.get<RoomState>('room'))!;
    fn(room);
    await state.storage.put('room', room);
    live.room = room;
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

// ---------------------------------------------------------------------------------------------
// Game loop
// ---------------------------------------------------------------------------------------------

/** Moves the current timed phase past its deadline and runs the alarm. */
async function fastForward(code: string) {
  await patch(code, (r) => {
    const past = Date.now() - ROUND_MS - DUEL_GRACE_MS - 1;
    if (r.phase === 'playing') r.roundStartedAt = past;
    r.phaseEndsAt = past;
  });
  await runDurableObjectAlarm(stub(code));
}

const currentTitle = async (code: string) => {
  const r = (await stored(code))!;
  return r.movies[r.round - 1]!.title;
};

async function duelStats(uid: string) {
  return env.DB.prepare('SELECT duels_played AS played, duels_won AS won FROM statistics WHERE uid = ?')
    .bind(uid)
    .first<{ played: number; won: number }>();
}

type Seat = { uid: string; token: string; s: TestSocket };

/** n players in a started duel, at round 1 (`playing`). The first one is the host. */
async function startedDuel(n: number, rounds = 3): Promise<{ code: string; seats: Seat[]; rooms: DuelRoomView[] }> {
  const ps = await Promise.all(Array.from({ length: n }, () => player('duelist')));
  const code = await createRoom(ps[0]!.token, rounds);
  const seats: Seat[] = [];
  for (const p of ps) seats.push({ ...p, s: (await join(p.token, code)).s });
  seats[0]!.s.send({ t: 'start' });
  for (const seat of seats) await seat.s.until((m) => m.t === 'room' && m.room.phase === 'splash');
  await fastForward(code);
  const rooms: DuelRoomView[] = [];
  for (const seat of seats) rooms.push((await seat.s.until((m) => m.t === 'room' && m.room.phase === 'playing')).room);
  return { code, seats, rooms };
}

/** Plays every missing key; resolves with the board that solved it. */
async function solve(code: string, seat: Seat) {
  const title = await currentTitle(code);
  const room = (await stored(code))!;
  const keys = missingKeys(title, room.boards[seat.uid]!.guessedKeys);
  for (const k of keys) seat.s.send({ t: 'guess', key: k });
  return (await seat.s.until((m) => m.t === 'board' && m.board.status === 'solved')).board;
}

/** Plays wrong keys until the board fails. */
async function fail(code: string, seat: Seat) {
  for (const k of wrongKeysFor(await currentTitle(code), 6)) seat.s.send({ t: 'guess', key: k });
  return (await seat.s.until((m) => m.t === 'board' && m.board.status === 'failed')).board;
}

const phaseOf = (seat: Seat, phase: string) => seat.s.until((m) => m.t === 'room' && m.room.phase === phase).then((m) => m.room as DuelRoomView);

describe('DuelRoom game loop', () => {
  it('plays a full duel: same movie, title hidden until the reveal, standings, final and stats', async () => {
    const { code, seats, rooms } = await startedDuel(2, 3);
    const [a, b] = seats as [Seat, Seat];
    const title = await currentTitle(code);

    // 3 distinct movies, picked at start.
    const r1 = (await stored(code))!;
    expect(r1.movies).toHaveLength(3);
    expect(new Set(r1.movies.map((m) => m.id)).size).toBe(3);

    // Round 1: everyone gets their own board with the same free letter, and never the answer.
    for (const room of rooms) {
      expect(room).toMatchObject({ round: 1, phaseEndsAt: expect.any(Number), reveal: null, result: null });
      expect(room.board).toMatchObject({ round: 1, lives: 6, status: 'playing', points: 0, revealedKey: r1.revealedKey });
      expect(room.board!.template).toContain('_');
      expect(JSON.stringify(room)).not.toContain(`"${title}"`);
    }

    // A solves without a mistake: 29 points. B only hears that A finished.
    const solved = await solve(code, a);
    expect(solved).toMatchObject({ status: 'solved', points: 29, lives: 6, round: 1 });
    expect(solved.template).not.toContain('_'); // their own letters only: the board never carries an answer field
    expect(await b.s.until((m) => m.t === 'peer')).toEqual({ t: 'peer', uid: a.uid, status: 'solved', connected: true });

    // B fails: the round ends at once and the answer is revealed to everyone.
    await fail(code, b);
    const reveal = await phaseOf(a, 'reveal');
    expect(reveal.reveal).toMatchObject({ round: 1, title, solvers: [a.uid], points: { [a.uid]: 29, [b.uid]: 0 } });
    expect(reveal.reveal!.standings.map((s) => [s.uid, s.rank, s.prevRank])).toEqual([
      [a.uid, 1, null],
      [b.uid, 2, null],
    ]);
    expect(reveal.players.map((p) => [p.status, p.score])).toEqual([
      ['solved', 29],
      ['failed', 0],
    ]);

    await fastForward(code);
    expect((await phaseOf(b, 'standings')).reveal!.round).toBe(1);

    // Rounds 2 and 3 time out for both.
    for (const round of [2, 3]) {
      await fastForward(code);
      expect((await phaseOf(a, 'playing')).round).toBe(round);
      await fastForward(code);
      const r = await phaseOf(a, 'reveal');
      expect(r.reveal).toMatchObject({ round, solvers: [] });
      if (round < 3) await fastForward(code);
    }

    // The last reveal goes straight to the final.
    await fastForward(code);
    const final = await phaseOf(b, 'final');
    expect(final.result).toMatchObject({ winnerUid: a.uid, shared: false });
    expect(final.board).toBeNull();
    expect(await duelStats(a.uid)).toEqual({ played: 1, won: 1 });
    expect(await duelStats(b.uid)).toEqual({ played: 1, won: 0 });
    expect((await stored(code))!.outbox).toEqual([]);

    // One duel log row, in the same batch as the counters.
    const log = await env.DB.prepare('SELECT * FROM duels WHERE winner = ?').bind(a.uid).first<Record<string, any>>();
    expect(log).toMatchObject({ rounds: 3, winner: a.uid });
    expect(Math.floor(log!.id / 1024)).toBe(log!.ended_at);
    expect(JSON.parse(log!.players)).toEqual([
      { uid: a.uid, score: 29, rank: 1, left: false },
      { uid: b.uid, score: 0, rank: 2, left: false },
    ]);
  });

  it('a tie for first is a shared win that counts for nobody', async () => {
    const { code, seats } = await startedDuel(2, 3);
    for (let round = 1; round <= 3; round++) {
      await fastForward(code); // playing → reveal (both time out)
      await fastForward(code); // reveal → standings / final
      if (round < 3) await fastForward(code); // standings → next round
    }
    const final = await phaseOf(seats[0]!, 'final');
    expect(final.result).toMatchObject({ winnerUid: null, shared: true });
    for (const s of seats) expect(await duelStats(s.uid)).toEqual({ played: 1, won: 0 });
  });

  it('rejects guesses outside an active board', async () => {
    const ps = await Promise.all([player(), player()]);
    const code = await createRoom(ps[0]!.token);
    const a = (await join(ps[0]!.token, code)).s;
    await join(ps[1]!.token, code);
    a.send({ t: 'guess', key: 'a' });
    expect(await a.until((m) => m.t === 'error')).toEqual({ t: 'error', code: 'ROUND_NOT_ACTIVE' });

    const { code: c2, seats } = await startedDuel(2);
    seats[0]!.s.send({ t: 'guess', key: '#' });
    expect(await seats[0]!.s.until((m) => m.t === 'error')).toEqual({ t: 'error', code: 'INVALID_KEY' });
    await solve(c2, seats[0]!);
    seats[0]!.s.send({ t: 'guess', key: 'z' });
    expect(await seats[0]!.s.until((m) => m.t === 'error')).toEqual({ t: 'error', code: 'ROUND_NOT_ACTIVE' });
  });

  it('a repeated key costs nothing', async () => {
    const { code, seats } = await startedDuel(2);
    const [wrong] = wrongKeysFor(await currentTitle(code), 1);
    seats[0]!.s.send({ t: 'guess', key: wrong });
    expect((await seats[0]!.s.until((m) => m.t === 'board')).board).toMatchObject({ outcome: 'wrong', lives: 5 });
    seats[0]!.s.send({ t: 'guess', key: wrong });
    expect((await seats[0]!.s.until((m) => m.t === 'board')).board).toMatchObject({ outcome: 'repeat', lives: 5 });
  });

  it('a player who leaves stays listed, can not win, but the duel counts as played', async () => {
    const { code, seats } = await startedDuel(3, 3);
    const [a, b, c] = seats as [Seat, Seat, Seat];
    await solve(code, a); // A leads, then leaves
    a.s.send({ t: 'leave' });
    expect(await a.s.closed).toBe(DUEL_CLOSE.LEFT);
    const after = await b.s.until((m) => m.t === 'room' && m.room.players[0].status === 'left');
    expect(after.room.hostUid).toBe(b.uid); // the host left: B is next in join order

    // The round ends when B and C (still in) are done.
    await fail(code, b);
    await solve(code, c);
    const reveal = await phaseOf(b, 'reveal');
    expect(reveal.reveal!.standings.map((s) => [s.uid, s.left])).toEqual([
      [c.uid, false],
      [b.uid, false],
      [a.uid, true],
    ]);

    // A who left can't rejoin.
    const back = await open(a.token, code);
    back.send({ t: 'hello', v: DUEL_PROTOCOL_VERSION });
    expect(await back.next()).toEqual({ t: 'error', code: 'ROOM_LOCKED' });

    for (let round = 2; round <= 3; round++) {
      await fastForward(code);
      await fastForward(code);
      await fastForward(code);
    }
    await fastForward(code);
    expect((await phaseOf(b, 'final')).result).toMatchObject({ winnerUid: c.uid });
    expect(await duelStats(a.uid)).toEqual({ played: 1, won: 0 });
    expect(await duelStats(c.uid)).toEqual({ played: 1, won: 1 });
  });

  it('the last player standing wins by forfeit once a round was played', async () => {
    const { code, seats } = await startedDuel(2, 5);
    const [a, b] = seats as [Seat, Seat];
    await fastForward(code); // round 1 ends
    await phaseOf(b, 'reveal');
    a.s.send({ t: 'leave' });
    const final = await phaseOf(b, 'final');
    expect(final.result).toMatchObject({ winnerUid: b.uid, shared: false });
    expect(await duelStats(b.uid)).toEqual({ played: 1, won: 1 });
    expect(await duelStats(a.uid)).toEqual({ played: 1, won: 0 });
  });

  it('back to the lobby (no stats) if everyone else leaves before a round finished', async () => {
    const { seats } = await startedDuel(2);
    const [a, b] = seats as [Seat, Seat];
    b.s.send({ t: 'leave' });
    const lobby = await phaseOf(a, 'lobby');
    expect(lobby.players.map((p) => p.uid)).toEqual([a.uid]);
    expect(lobby.round).toBe(0);
    expect(await duelStats(a.uid)).toEqual({ played: 0, won: 0 });
  });

  it('players still disconnected at the end count as left', async () => {
    const { code, seats } = await startedDuel(2, 3);
    const [a, b] = seats as [Seat, Seat];
    await solve(code, a);
    await fail(code, b);
    await phaseOf(b, 'reveal');
    a.s.close();
    await b.s.until((m) => m.t === 'peer' && m.connected === false);
    for (let round = 2; round <= 3; round++) {
      await fastForward(code);
      await fastForward(code);
      await fastForward(code);
    }
    await fastForward(code);
    const final = await phaseOf(b, 'final');
    expect(final.result).toMatchObject({ winnerUid: b.uid });
    expect(final.players.find((p) => p.uid === a.uid)!.status).toBe('left');
    expect(await duelStats(a.uid)).toEqual({ played: 1, won: 0 });
  });

  it('the host can start a rematch with the same players', async () => {
    const { code, seats } = await startedDuel(2, 3);
    const [a, b] = seats as [Seat, Seat];
    for (let round = 1; round <= 3; round++) {
      await fastForward(code);
      await fastForward(code);
      if (round < 3) await fastForward(code);
    }
    await phaseOf(a, 'final');
    b.s.send({ t: 'rematch' });
    expect(await b.s.until((m) => m.t === 'error')).toEqual({ t: 'error', code: 'NOT_HOST' });
    a.s.send({ t: 'rematch' });
    const lobby = await phaseOf(b, 'lobby');
    expect(lobby.players.map((p) => [p.uid, p.score, p.status])).toEqual([
      [a.uid, 0, 'waiting'],
      [b.uid, 0, 'waiting'],
    ]);
    expect(lobby.result).toBeNull();
    a.s.send({ t: 'start' });
    expect((await phaseOf(b, 'splash')).round).toBe(0);
  });
});

describe('duel stats', () => {
  it('GET /api/me/stats includes duel counts', async () => {
    const { token } = await player();
    const res = await call('GET', '/api/me/stats', { token });
    expect(res.body.statistics).toMatchObject({ duelsPlayed: 0, duelsWon: 0 });
  });

  it('a retried stats batch counts the duel once', async () => {
    const { code, seats } = await startedDuel(2, 3);
    const [a, b] = seats as [Seat, Seat];
    await solve(code, a);
    await fail(code, b);
    await phaseOf(a, 'reveal');
    for (let round = 1; round <= 3; round++) {
      if (round > 1) await fastForward(code); // playing → reveal
      await fastForward(code); // reveal → standings / final
      if (round < 3) await fastForward(code); // standings → next round
    }
    await phaseOf(a, 'final');
    const row = await env.DB.prepare('SELECT * FROM duels WHERE winner = ?').bind(a.uid).first<Record<string, any>>();
    expect(row).not.toBeNull();

    // The batch landed but (say) the outbox save failed: the same entry is flushed again.
    await patch(code, (r) => {
      r.outbox.push({
        id: 'retry',
        played: [a.uid, b.uid],
        winner: a.uid,
        log: { id: row!.id, endedAt: row!.ended_at, rounds: 3, players: JSON.parse(row!.players), winner: a.uid },
      });
      r.retry = null;
    });
    await runDurableObjectAlarm(stub(code));
    expect((await stored(code))!.outbox).toEqual([]);
    expect(await duelStats(a.uid)).toEqual({ played: 1, won: 1 });
    expect(await duelStats(b.uid)).toEqual({ played: 1, won: 0 });
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM duels WHERE winner = ?').bind(a.uid).first<{ n: number }>();
    expect(n!.n).toBe(1);
  });

  it('an entry queued before the duel log is written without it', async () => {
    const { code, seats } = await startedDuel(2, 3);
    const [a, b] = seats as [Seat, Seat];
    await patch(code, (r) => {
      r.outbox.push({ id: 'legacy', played: [a.uid, b.uid], winner: b.uid });
      r.retry = null;
    });
    await runDurableObjectAlarm(stub(code));
    expect(await duelStats(b.uid)).toEqual({ played: 1, won: 1 });
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM duels WHERE winner = ?').bind(b.uid).first<{ n: number }>();
    expect(n!.n).toBe(0);
  });
});

describe('DuelRoom free-plan budget', () => {
  it('a guess that does not finish the board stays off storage, survives a wake and is saved on close', async () => {
    const { code, seats } = await startedDuel(2);
    const seat = seats[0]!;
    const [wrong] = wrongKeysFor(await currentTitle(code), 1);
    seat.s.send({ t: 'guess', key: wrong });
    expect((await seat.s.until((m) => m.t === 'board')).board).toMatchObject({ outcome: 'wrong', lives: 5 });
    expect((await stored(code))!.boards[seat.uid]!.guessedKeys).not.toContain(wrong);

    // As after hibernation: the room comes from storage, the socket attachment adds the guess back.
    const woken = await runInDurableObject(stub(code), async (instance: DuelRoom, state) => {
      const live = instance as unknown as { room: RoomState | null; recoverBoard(ws: WebSocket): void };
      live.room = (await state.storage.get<RoomState>('room'))!;
      for (const ws of state.getWebSockets()) live.recoverBoard(ws);
      return live.room.boards[seat.uid]!;
    });
    expect(woken).toMatchObject({ lives: 5 });
    expect(woken.guessedKeys).toContain(wrong);

    seat.s.close();
    let saved: RoomState | undefined;
    for (let i = 0; i < 50; i++) {
      saved = await stored(code);
      if (saved!.boards[seat.uid]!.guessedKeys.includes(wrong!)) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(saved!.boards[seat.uid]).toMatchObject({ lives: 5 });
  });
});
