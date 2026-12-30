import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONNECT_TIMEOUT_MS,
  GameSession,
  IDLE_DISCONNECT_MS,
  RECONNECT_BACKOFF_MS,
  RECONNECT_SLOW_BACKOFF_MS,
  SEND_BURST,
  WS_RETRY_AFTER_MS,
  gameSocketUrl,
  guestSocketUrl,
  type GameEvent,
  type GameView,
  type ServerMessage,
  type WebSocketLike,
} from '../src';

const view = (patch: Partial<GameView> = {}): GameView => ({
  round: 1,
  score: 0,
  lives: 6,
  maxLives: 6,
  template: '___',
  revealedKey: 'e',
  guessedKeys: ['e'],
  wrongKeys: [],
  hasDigit: false,
  status: 'active',
  roundsWon: 0,
  timeLeft: 60,
  roundSeconds: 60,
  sessionId: 's1',
  ...patch,
});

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
  // ---- test controls ----
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(msg: ServerMessage) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  /** Last frame of a type. */
  last(t: string) {
    return [...this.sent].reverse().find((m) => typeof m === 'object' && m.t === t);
  }
}

const tick = () => vi.advanceTimersByTimeAsync(0);

describe('GameSession over the WebSocket', () => {
  const api = { startGame: vi.fn(), submitGuess: vi.fn(), reportTimeout: vi.fn(), nextRound: vi.fn() };
  let sockets: FakeSocket[];
  let enabled: boolean;
  let getTicket: ReturnType<typeof vi.fn>;
  let session: GameSession;
  let events: GameEvent[];
  const snap = () => session.getSnapshot();
  const sock = () => sockets.at(-1)!;

  beforeEach(() => {
    vi.useFakeTimers();
    Object.values(api).forEach((fn) => fn.mockReset());
    sockets = [];
    enabled = true;
    getTicket = vi.fn(async () => ({ ticket: 'tk', expiresIn: 60 }));
    session = new GameSession({
      api,
      sleep: async () => undefined,
      realtime: {
        enabled: () => enabled,
        getTicket,
        url: (t) => gameSocketUrl('https://hangmanonline.in/api/', t),
        createSocket: (url) => {
          const s = new FakeSocket(url);
          sockets.push(s);
          return s;
        },
      },
    });
    events = [];
    session.onEvent((e) => events.push(e));
  });

  afterEach(() => {
    session.dispose();
    vi.useRealTimers();
  });

  /** Connects, handshakes and answers `start` with `v`. */
  async function begin(v = view()) {
    const started = session.start();
    await tick();
    sock().open();
    expect(sock().sent[0]).toEqual({ t: 'hello', v: 1 });
    sock().receive({ t: 'idle' });
    await tick();
    const req = sock().last('start');
    sock().receive({ t: 'view', view: v, rid: req.rid });
    await started;
  }

  it('builds the socket URL from the API base', () => {
    expect(gameSocketUrl('https://hangmanonline.in/api/', 'a b')).toBe('wss://hangmanonline.in/api/games/ws?ticket=a%20b');
    expect(gameSocketUrl('http://localhost:8787/api', 't')).toBe('ws://localhost:8787/api/games/ws?ticket=t');
  });

  it('starts the run over the socket', async () => {
    await begin(view({ timeLeft: 59 }));
    expect(sock().url).toBe('wss://hangmanonline.in/api/games/ws?ticket=tk');
    expect(api.startGame).not.toHaveBeenCalled();
    expect(snap()).toMatchObject({ transport: 'ws', busy: false, reconnecting: false });
    expect(snap().view?.sessionId).toBe('s1');
    expect(snap().deadline).toBe(Date.now() + 59_000);
  });

  it('uses HTTP when realtime is disabled for this run (e.g. a guest)', async () => {
    enabled = false;
    api.startGame.mockResolvedValue(view({ sessionId: undefined, stateToken: 't' }));
    await session.start();
    expect(sockets).toHaveLength(0);
    expect(snap().transport).toBe('http');
  });

  it('falls back to HTTP when the socket cannot connect', async () => {
    api.startGame.mockResolvedValue(view());
    const started = session.start();
    await tick();
    await vi.advanceTimersByTimeAsync(4_000); // never opens
    await started;
    expect(api.startGame).toHaveBeenCalledOnce();
    expect(snap().transport).toBe('http');
  });

  it('pipelines guesses and applies the replies in order', async () => {
    await begin();
    session.guess('a');
    session.guess('B');
    const [ga, gb] = sock().sent.filter((m) => m.t === 'guess');
    expect([ga.key, gb.key]).toEqual(['a', 'b']); // both sent before any reply
    expect([...snap().pendingKeys]).toEqual(['a', 'b']);

    sock().receive({ t: 'view', rid: ga.rid, view: view({ outcome: 'correct', key: 'a', guessedKeys: ['e', 'a'] }) });
    sock().receive({ t: 'view', rid: gb.rid, view: view({ outcome: 'wrong', key: 'b', lives: 5, guessedKeys: ['e', 'a', 'b'], wrongKeys: ['b'] }) });
    expect(snap().pendingKeys.size).toBe(0);
    expect(snap().view?.lives).toBe(5);
    expect(events).toEqual([
      { type: 'feedback', feedback: { kind: 'correct', key: 'a' } },
      { type: 'feedback', feedback: { kind: 'wrong', key: 'b' } },
    ]);
    expect(api.submitGuess).not.toHaveBeenCalled();
  });

  it('a late reply after the winning guess neither repeats round-over nor resets the points', async () => {
    await begin();
    session.guess('a');
    session.guess('z');
    const [ga, gz] = sock().sent.filter((m) => m.t === 'guess');
    const won = view({ outcome: 'correct', key: 'a', status: 'round_won', score: 40, answer: 'Up' });
    sock().receive({ t: 'view', rid: ga.rid, view: won });
    sock().receive({ t: 'error', rid: gz.rid, code: 'ROUND_NOT_ACTIVE', view: { ...won, outcome: undefined } });
    expect(events.filter((e) => e.type === 'round-over')).toEqual([{ type: 'round-over', won: true }]);
    expect(snap().roundPoints).toBe(40);
    expect(snap().pendingKeys.size).toBe(0);
  });

  it('reports a server-side timeout and pushed achievements', async () => {
    await begin();
    sock().receive({ t: 'view', view: view({ status: 'lost', outcome: 'timeout', answer: 'Up' }) });
    sock().receive({ t: 'achievements', ids: ['sleepwalker'] });
    expect(events).toEqual([
      { type: 'round-over', won: false },
      { type: 'achievements', ids: ['sleepwalker'] },
    ]);
    expect(snap().deadline).toBeNull();
  });

  it('expire() asks the server and retries TOO_EARLY', async () => {
    await begin();
    vi.setSystemTime(Date.now() + 60_000);
    const done = session.expire();
    await tick();
    const first = sock().last('timeout');
    sock().receive({ t: 'error', rid: first.rid, code: 'TOO_EARLY', retryAfterMs: 300 });
    await tick();
    const second = sock().last('timeout');
    expect(second.rid).not.toBe(first.rid);
    sock().receive({ t: 'view', rid: second.rid, view: view({ status: 'lost', outcome: 'timeout' }) });
    await done;
    expect(events.at(-1)).toEqual({ type: 'round-over', won: false });
    expect(snap().busy).toBe(false);
  });

  it('nextRound() goes over the socket', async () => {
    await begin(view({ status: 'round_won', score: 30 }));
    const next = session.nextRound();
    sock().receive({ t: 'view', rid: sock().last('next').rid, view: view({ round: 2, score: 30 }) });
    await next;
    expect(snap().view?.round).toBe(2);
    expect(api.nextRound).not.toHaveBeenCalled();
  });

  it('reconnects after a drop, resyncs from the snapshot and re-sends unanswered guesses', async () => {
    await begin();
    session.guess('a'); // the server got this one before the drop
    const old = sock();
    old.drop(1012); // e.g. a deploy restarting the object
    expect(snap().reconnecting).toBe(true);
    session.guess('b'); // pressed while reconnecting: kept

    await tick();
    expect(sockets).toHaveLength(2);
    sock().open();
    sock().receive({ t: 'view', view: view({ guessedKeys: ['e', 'a'], template: '_a_', timeLeft: 40 }) });
    await tick();

    expect(snap().reconnecting).toBe(false);
    expect(snap().view?.template).toBe('_a_');
    expect(snap().deadline).toBe(Date.now() + 40_000); // re-anchored on the server's clock
    expect(events).toContainEqual({ type: 'feedback', feedback: { kind: 'correct', key: 'a' } });
    const resent = sock().sent.filter((m) => m.t === 'guess').map((m) => m.key);
    expect(resent).toEqual(['b']); // 'a' already counted
    expect([...snap().pendingKeys]).toEqual(['b']);
  });

  it('answers an in-flight next() from the snapshot when it already happened', async () => {
    await begin(view({ status: 'round_won', score: 30 }));
    const next = session.nextRound();
    sock().drop();
    await tick();
    sock().open();
    sock().receive({ t: 'view', view: view({ round: 2, score: 30 }) });
    await next;
    expect(snap().view?.round).toBe(2);
    expect(sock().sent.some((m) => m.t === 'next')).toBe(false); // not sent twice
  });

  it('gives up after the backoff and finishes the run over HTTP', async () => {
    await begin();
    session.guess('a');
    getTicket.mockRejectedValue(new Error('offline'));
    sock().drop();
    // The first attempt reuses the still-valid ticket and times out; the rest fail to get one.
    await vi.advanceTimersByTimeAsync(CONNECT_TIMEOUT_MS + 1);
    for (const ms of RECONNECT_BACKOFF_MS) await vi.advanceTimersByTimeAsync(ms + 1);
    await tick();
    expect(snap()).toMatchObject({ transport: 'http', reconnecting: false });

    // The unanswered guess went over HTTP, with the run's session id.
    expect(api.submitGuess).toHaveBeenCalledWith({ sessionId: 's1' }, 'a');
  });

  it('a replaced connection aborts the run as session-replaced', async () => {
    await begin();
    sock().drop(4001);
    expect(events.at(-1)).toEqual({ type: 'abort', reason: 'session-replaced' });
    expect(sockets).toHaveLength(1); // no reconnect
  });

  it('disconnects in the background and resyncs on return', async () => {
    await begin();
    session.setForeground(false);
    expect(sock().closedWith).toBe(1000);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sockets).toHaveLength(1); // stays down while backgrounded

    session.setForeground(true);
    await tick();
    expect(sockets).toHaveLength(2);
    sock().open();
    sock().receive({ t: 'view', view: view({ timeLeft: 12 }) });
    await tick();
    expect(snap().deadline).toBe(Date.now() + 12_000);
  });

  it('pings to keep the connection alive', async () => {
    await begin();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sock().sent).toContain('ping');
  });

  it('closes the socket on dispose', async () => {
    await begin();
    session.dispose();
    expect(sock().closedWith).toBe(1000);
  });

  it('reuses a still-valid ticket to reconnect', async () => {
    await begin();
    sock().drop();
    await tick();
    expect(sockets).toHaveLength(2);
    expect(getTicket).toHaveBeenCalledTimes(1);
  });

  it('waits before reconnecting after a rate-limit close', async () => {
    await begin();
    sock().drop(4008);
    await tick();
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(RECONNECT_SLOW_BACKOFF_MS[0]! + 1);
    expect(sockets).toHaveLength(2);
  });

  it('slows down reconnects when the connection keeps dropping', async () => {
    await begin();
    for (let i = 0; i < 2; i++) {
      sock().drop();
      await tick();
      sock().open();
      sock().receive({ t: 'view', view: view() });
      await tick();
    }
    const before = sockets.length;
    sock().drop();
    await tick();
    expect(sockets).toHaveLength(before); // third drop within a minute: no immediate retry
    await vi.advanceTimersByTimeAsync(RECONNECT_SLOW_BACKOFF_MS[0]! + 1);
    expect(sockets).toHaveLength(before + 1);
  });

  it('paces a burst of frames instead of flooding the server', async () => {
    await begin();
    const keys = 'abcdfghijklmnopqrstuvwxyz'.split(''); // 25 keys ('e' is revealed)
    for (const k of keys) session.guess(k);
    const guesses = () => sock().sent.filter((m) => m.t === 'guess').length;
    expect(guesses()).toBeLessThanOrEqual(SEND_BURST - 2); // hello and start used two
    await vi.advanceTimersByTimeAsync(1_000);
    expect(guesses()).toBe(keys.length);
  });

  it('disconnects when idle and reconnects on the next command', async () => {
    await begin(view({ status: 'round_won', score: 30 }));
    await vi.advanceTimersByTimeAsync(IDLE_DISCONNECT_MS + 1);
    expect(sock().closedWith).toBe(1000);
    session.setForeground(true); // coming back to the tab doesn't reconnect an idle socket
    await tick();
    expect(sockets).toHaveLength(1);

    const next = session.nextRound();
    await tick();
    expect(sockets).toHaveLength(2);
    sock().open();
    sock().receive({ t: 'view', view: view({ status: 'round_won', score: 30 }) });
    await tick();
    const req = sock().last('next');
    expect(req).toBeTruthy();
    sock().receive({ t: 'view', view: view({ round: 2, score: 30 }), rid: req.rid });
    await next;
    expect(snap().view?.round).toBe(2);
  });

  it('keeps the socket while a round is in play', async () => {
    await begin();
    await vi.advanceTimersByTimeAsync(IDLE_DISCONNECT_MS + 1);
    expect(sock().closedWith).toBeNull();
  });

  it('uses HTTP for a while after the socket failed to connect', async () => {
    api.startGame.mockResolvedValue(view());
    const first = session.start();
    await tick();
    sock().drop(1006);
    await first;
    expect(snap().transport).toBe('http');

    await session.start();
    expect(sockets).toHaveLength(1); // no new attempt yet
    expect(api.startGame).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(WS_RETRY_AFTER_MS);
    void session.start();
    await tick();
    expect(sockets).toHaveLength(2);
  });
});

describe('GameSession: guests over the guest WebSocket', () => {
  const api = { startGame: vi.fn(), submitGuess: vi.fn(), reportTimeout: vi.fn(), nextRound: vi.fn() };
  let sockets: FakeSocket[];
  let signedIn: boolean;
  let session: GameSession;
  let events: GameEvent[];
  const snap = () => session.getSnapshot();
  const sock = () => sockets.at(-1)!;
  const guestView = (patch: Partial<GameView> = {}) => view({ sessionId: undefined, stateToken: 'tok1', ...patch });
  let offline = false;
  const createSocket = (url: string) => {
    if (offline) throw new Error('offline');
    const s = new FakeSocket(url);
    sockets.push(s);
    return s;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    Object.values(api).forEach((fn) => fn.mockReset());
    sockets = [];
    signedIn = false;
    offline = false;
    session = new GameSession({
      api,
      sleep: async () => undefined,
      realtime: {
        enabled: () => signedIn,
        getTicket: async () => ({ ticket: 'tk', expiresIn: 60 }),
        url: (t) => gameSocketUrl('https://hangmanonline.in/api/', t),
        createSocket,
      },
      guestRealtime: { url: () => guestSocketUrl('https://hangmanonline.in/api/'), createSocket },
    });
    events = [];
    session.onEvent((e) => events.push(e));
  });

  afterEach(() => {
    session.dispose();
    vi.useRealTimers();
  });

  async function begin(v = guestView()) {
    const started = session.start();
    await tick();
    sock().open();
    sock().receive({ t: 'idle' });
    await tick();
    sock().receive({ t: 'view', view: v, rid: sock().last('start').rid });
    await started;
  }

  it('builds the guest socket URL from the API base', () => {
    expect(guestSocketUrl('https://hangmanonline.in/api/')).toBe('wss://hangmanonline.in/api/games/guest-ws');
    expect(guestSocketUrl('http://localhost:8787/api')).toBe('ws://localhost:8787/api/games/guest-ws');
  });

  it('plays a guest run over the socket without any HTTP request', async () => {
    await begin();
    expect(sock().url).toBe('wss://hangmanonline.in/api/games/guest-ws');
    expect(sock().sent[0]).toEqual({ t: 'hello', v: 1 }); // no token before the first start
    expect(snap()).toMatchObject({ transport: 'ws', isGuestRun: true });

    session.guess('a');
    session.guess('b'); // pipelined: no waiting on the token chain
    const guesses = sock().sent.filter((m) => m.t === 'guess');
    expect(guesses.map((m) => m.key)).toEqual(['a', 'b']);
    sock().receive({ t: 'view', view: guestView({ guessedKeys: ['e', 'a'], stateToken: 'tok2', outcome: 'correct', key: 'a' }), rid: guesses[0].rid });
    sock().receive({ t: 'view', view: guestView({ guessedKeys: ['e', 'a', 'b'], stateToken: 'tok3', outcome: 'wrong', key: 'b' }), rid: guesses[1].rid });
    expect(snap().view?.guessedKeys).toEqual(['e', 'a', 'b']);
    expect(Object.values(api).every((fn) => fn.mock.calls.length === 0)).toBe(true);
  });

  it('a reconnect sends the latest token in hello and re-sends unanswered guesses', async () => {
    await begin();
    session.guess('a');
    sock().receive({ t: 'view', view: guestView({ guessedKeys: ['e', 'a'], stateToken: 'tok2' }), rid: sock().last('guess').rid });
    session.guess('b');
    sock().drop(4009); // the object lost the run
    await tick();
    expect(sockets).toHaveLength(2);
    sock().open();
    expect(sock().sent[0]).toEqual({ t: 'hello', v: 1, token: 'tok2' });
    sock().receive({ t: 'view', view: guestView({ guessedKeys: ['e', 'a'], stateToken: 'tok2' }) });
    await tick();
    expect(sock().sent.filter((m) => m.t === 'guess').map((m) => m.key)).toEqual(['b']);
  });

  it('falls back to HTTP with the run token when the socket gives up', async () => {
    await begin();
    session.guess('a');
    offline = true;
    sock().drop();
    for (const ms of RECONNECT_BACKOFF_MS) await vi.advanceTimersByTimeAsync(ms + 1);
    await tick();
    expect(snap().transport).toBe('http');
    expect(api.submitGuess).toHaveBeenCalledWith({ stateToken: 'tok1' }, 'a');
  });

  it('switches to the signed-in socket when the player signs in before the next run', async () => {
    await begin(guestView({ status: 'lost', stateToken: undefined }));
    signedIn = true;
    const started = session.start();
    await tick();
    expect(sockets.at(-2)!.closedWith).not.toBeNull(); // the guest socket is closed
    expect(sock().url).toBe('wss://hangmanonline.in/api/games/ws?ticket=tk');
    sock().open();
    sock().receive({ t: 'idle' });
    await tick();
    sock().receive({ t: 'view', view: view(), rid: sock().last('start').rid });
    await started;
    expect(snap()).toMatchObject({ transport: 'ws', isGuestRun: false });
  });
});
