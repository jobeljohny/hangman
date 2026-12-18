import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DUEL_CLOSE,
  DUEL_PROTOCOL_VERSION,
  DuelSession,
  RECONNECT_BACKOFF_MS,
  WS_CLOSE,
  duelSocketUrl,
  secondsLeft,
  type DuelBoard,
  type DuelEvent,
  type DuelPlayer,
  type DuelRoom,
  type DuelServerMessage,
  type WebSocketLike,
} from '../src';

class FakeSocket implements WebSocketLike {
  readyState = 0;
  sent: any[] = [];
  closedWith: number | null = null;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code: number; reason?: string }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(data.startsWith('{') ? JSON.parse(data) : data);
  }
  close(code = 1000) {
    this.readyState = 3;
    this.closedWith = code;
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(msg: DuelServerMessage) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  last(t: string) {
    return [...this.sent].reverse().find((m) => typeof m === 'object' && m.t === t);
  }
}

const ME = 'me';
const OTHER = 'other';
const NOW = 1_000_000;

const player = (uid: string, patch: Partial<DuelPlayer> = {}): DuelPlayer => ({
  uid,
  username: uid,
  rank: null,
  roundsWon: 0,
  status: 'waiting',
  connected: true,
  score: 0,
  ...patch,
});

const board = (patch: Partial<DuelBoard> = {}): DuelBoard => ({
  round: 1,
  template: '____',
  revealedKey: 'a',
  guessedKeys: ['a'],
  wrongKeys: [],
  hasDigit: false,
  lives: 6,
  maxLives: 6,
  status: 'playing',
  points: 0,
  ...patch,
});

const room = (patch: Partial<DuelRoom> = {}): DuelRoom => ({
  code: 'ABC234',
  phase: 'lobby',
  phaseEndsAt: null,
  serverNow: NOW,
  hostUid: ME,
  rounds: 3,
  round: 0,
  players: [player(ME), player(OTHER)],
  board: null,
  reveal: null,
  result: null,
  ...patch,
});

const playing = (patch: Partial<DuelRoom> = {}) =>
  room({ phase: 'playing', round: 1, phaseEndsAt: NOW + 60_000, board: board(), ...patch });

const tick = () => vi.advanceTimersByTimeAsync(0);

describe('DuelSession', () => {
  let sockets: FakeSocket[];
  let session: DuelSession;
  let events: DuelEvent[];
  let clock: number;
  const snap = () => session.getSnapshot();
  const sock = () => sockets.at(-1)!;

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    clock = NOW;
    session = new DuelSession({
      uid: ME,
      getTicket: async () => ({ ticket: 'tk', expiresIn: 60 }),
      url: (t) => duelSocketUrl('https://hangmanonline.in/api/', 'ABC234', t),
      createSocket: (url) => {
        const s = new FakeSocket(url);
        sockets.push(s);
        return s;
      },
      now: () => clock,
    });
    events = [];
    session.onEvent((e) => events.push(e));
  });

  afterEach(() => {
    session.dispose();
    vi.useRealTimers();
  });

  /** Connects and answers the handshake with `r`. */
  async function join(r: DuelRoom = room()) {
    const joined = session.connect();
    await tick();
    sock().open();
    expect(sock().sent[0]).toEqual({ t: 'hello', v: DUEL_PROTOCOL_VERSION });
    sock().receive({ t: 'room', room: r });
    await joined;
  }

  it('joins the room and derives me / host', async () => {
    expect(snap().connection).toBe('idle');
    await join();
    expect(sock().url).toBe('wss://hangmanonline.in/api/duels/ABC234/ws?ticket=tk');
    expect(snap()).toMatchObject({ connection: 'open', isHost: true, deadline: null, end: null });
    expect(snap().me?.uid).toBe(ME);
    expect(events).toEqual([{ type: 'phase', phase: 'lobby', round: 0 }]);
  });

  it('ends with the server reason when the join is refused', async () => {
    const joined = session.connect();
    await tick();
    sock().open();
    sock().receive({ t: 'error', code: 'ROOM_FULL' });
    await joined;
    sock().drop(DUEL_CLOSE.ROOM_CLOSED);
    expect(snap()).toMatchObject({ connection: 'ended', end: { reason: 'room-closed', error: 'ROOM_FULL' } });
    expect(events.at(-1)).toEqual({ type: 'ended', end: { reason: 'room-closed', error: 'ROOM_FULL' } });
  });

  it('ends as failed when it cannot connect', async () => {
    const joined = session.connect();
    await tick();
    sock().drop(1006);
    await joined;
    expect(snap().end).toEqual({ reason: 'failed' });
  });

  it('sends host commands', async () => {
    await join();
    session.configure(5);
    session.start();
    session.rematch();
    expect(sock().sent.slice(1)).toEqual([{ t: 'config', rounds: 5 }, { t: 'start' }, { t: 'rematch' }]);
  });

  it('reports refused commands, but not guesses racing the end of a round', async () => {
    await join();
    sock().receive({ t: 'error', code: 'NOT_ENOUGH_PLAYERS' });
    sock().receive({ t: 'error', code: 'ROUND_NOT_ACTIVE' });
    expect(events.filter((e) => e.type === 'error')).toEqual([{ type: 'error', code: 'NOT_ENOUGH_PLAYERS' }]);
  });

  it('corrects the phase deadline for the server clock', async () => {
    // The server's clock is 5 s ahead of this device.
    await join(playing({ serverNow: NOW + 5_000, phaseEndsAt: NOW + 5_000 + 60_000 }));
    expect(snap().deadline).toBe(NOW + 60_000);
    expect(secondsLeft(snap().deadline, NOW + 500)).toBe(60);
    expect(secondsLeft(snap().deadline, NOW + 59_001)).toBe(1);
    expect(secondsLeft(snap().deadline, NOW + 70_000)).toBe(0);
    expect(secondsLeft(null, NOW)).toBe(0);
  });

  it('sends guesses once, applies the board reply and gives feedback', async () => {
    await join(playing());
    session.guess('B');
    session.guess('b'); // in flight: not sent twice
    expect(sock().sent.filter((m) => m.t === 'guess')).toEqual([{ t: 'guess', key: 'b' }]);
    expect([...snap().pendingKeys]).toEqual(['b']);

    sock().receive({ t: 'board', board: board({ guessedKeys: ['a', 'b'], template: 'b___', outcome: 'correct', key: 'b' }) });
    expect(snap().pendingKeys.size).toBe(0);
    expect(snap().board?.template).toBe('b___');
    expect(events.at(-1)).toEqual({ type: 'feedback', feedback: { kind: 'correct', key: 'b' } });

    sock().receive({ t: 'board', board: board({ guessedKeys: ['a', 'b', 'z'], wrongKeys: ['z'], lives: 5, outcome: 'wrong', key: 'z' }) });
    expect(events.at(-1)).toEqual({ type: 'feedback', feedback: { kind: 'wrong', key: 'z' } });
  });

  it('answers repeats locally and ignores guesses outside an active board', async () => {
    await join(playing({ board: board({ guessedKeys: ['a', 'z'], wrongKeys: ['z'] }) }));
    session.guess('a');
    session.guess('z');
    session.guess('#');
    expect(sock().sent.filter((m) => m.t === 'guess')).toEqual([]);
    expect(events.slice(-2)).toEqual([
      { type: 'feedback', feedback: { kind: 'repeat-correct', key: 'a' } },
      { type: 'feedback', feedback: { kind: 'repeat-wrong', key: 'z' } },
    ]);

    sock().receive({ t: 'board', board: board({ status: 'solved', points: 29 }) });
    session.guess('q');
    sock().receive({ t: 'room', room: room({ phase: 'reveal', round: 1 }) });
    session.guess('q');
    expect(sock().sent.filter((m) => m.t === 'guess')).toEqual([]);
  });

  it('patches peers into the room and reports them', async () => {
    await join(playing());
    sock().receive({ t: 'peer', uid: OTHER, status: 'solved', connected: true });
    expect(snap().room?.players.find((p) => p.uid === OTHER)?.status).toBe('solved');
    expect(events.at(-1)).toEqual({ type: 'peer', uid: OTHER, status: 'solved', connected: true });

    // My own status echo updates the room but is not a peer event.
    const count = events.length;
    sock().receive({ t: 'peer', uid: ME, status: 'failed', connected: true });
    expect(snap().me?.status).toBe('failed');
    expect(events).toHaveLength(count);
  });

  it('emits a phase event on each phase or round change', async () => {
    await join(playing());
    sock().receive({ t: 'room', room: playing({ players: [player(ME), player(OTHER, { connected: false })] }) });
    sock().receive({ t: 'room', room: room({ phase: 'reveal', round: 1 }) });
    sock().receive({ t: 'room', room: playing({ round: 2, board: board({ round: 2 }) }) });
    expect(events.filter((e) => e.type === 'phase')).toEqual([
      { type: 'phase', phase: 'playing', round: 1 },
      { type: 'phase', phase: 'reveal', round: 1 },
      { type: 'phase', phase: 'playing', round: 2 },
    ]);
  });

  it('ignores a board from another round', async () => {
    await join(playing({ round: 2, board: board({ round: 2 }) }));
    sock().receive({ t: 'board', board: board({ round: 1, template: 'old!' }) });
    expect(snap().board?.round).toBe(2);
  });

  it('reconnects after a drop and resyncs from the snapshot', async () => {
    await join(playing());
    session.guess('b');
    sock().drop(1006);
    expect(snap()).toMatchObject({ connection: 'reconnecting' });
    expect(snap().pendingKeys.size).toBe(0);
    await vi.advanceTimersByTimeAsync(RECONNECT_BACKOFF_MS[0]!);
    sock().open();
    sock().receive({ t: 'room', room: playing({ board: board({ guessedKeys: ['a', 'b'] }) }) });
    await tick();
    expect(snap()).toMatchObject({ connection: 'open' });
    expect(snap().board?.guessedKeys).toEqual(['a', 'b']);
  });

  it('ends when a reconnect is refused (e.g. the room expired)', async () => {
    await join(playing());
    sock().drop(1006);
    await tick();
    sock().open();
    sock().receive({ t: 'error', code: 'ROOM_NOT_FOUND' });
    await tick();
    sock().drop(DUEL_CLOSE.ROOM_CLOSED);
    expect(snap().end).toEqual({ reason: 'room-closed', error: 'ROOM_NOT_FOUND' });
    expect(events.filter((e) => e.type === 'error')).toEqual([]);
  });

  it('leaves: the server closes with LEFT', async () => {
    await join();
    session.leave();
    expect(sock().last('leave')).toEqual({ t: 'leave' });
    sock().drop(DUEL_CLOSE.LEFT);
    expect(snap().end).toEqual({ reason: 'left' });
  });

  it('leaving while disconnected ends locally', async () => {
    session.leave();
    expect(snap().end).toEqual({ reason: 'left' });
  });

  it('stops for good when replaced by another tab or device', async () => {
    await join();
    sock().drop(WS_CLOSE.REPLACED);
    expect(snap().end).toEqual({ reason: 'replaced' });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sockets).toHaveLength(1);
  });

  it('suspends in the background and resyncs when back', async () => {
    await join(playing());
    session.setForeground(false);
    expect(sock().closedWith).toBe(1000);
    session.setForeground(true);
    await tick();
    expect(sockets).toHaveLength(2);
    sock().open();
    sock().receive({ t: 'room', room: room({ phase: 'standings', round: 1, phaseEndsAt: NOW + 5_000 }) });
    await tick();
    expect(snap().room?.phase).toBe('standings');
    expect(snap().board).toBeNull();
  });
});
