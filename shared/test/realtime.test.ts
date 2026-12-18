import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GameSession,
  RECONNECT_BACKOFF_MS,
  gameSocketUrl,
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
});
