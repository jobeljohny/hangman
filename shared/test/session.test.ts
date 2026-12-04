import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, GameSession, type GameEvent, type GameView } from '../src';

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

/** A promise you resolve/reject from the test, to control response order. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const apiError = (status: number, body: Record<string, unknown>) =>
  new ApiError(status, body['error'] as never, body);

describe('GameSession', () => {
  const api = { startGame: vi.fn(), submitGuess: vi.fn(), reportTimeout: vi.fn(), nextRound: vi.fn() };
  let now: number;
  let session: GameSession;
  let events: GameEvent[];
  const sleep = vi.fn(async () => undefined);

  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    sleep.mockClear();
    now = 1_000_000;
    session = new GameSession({ api, now: () => now, sleep });
    events = [];
    session.onEvent((e) => events.push(e));
  });

  const begin = async (v = view()) => {
    api.startGame.mockResolvedValue(v);
    await session.start();
  };
  const snap = () => session.getSnapshot();

  it('start() loads the first round and sets the deadline', async () => {
    await begin(view({ timeLeft: 58 }));
    expect(snap().view?.status).toBe('active');
    expect(snap().busy).toBe(false);
    expect(snap().deadline).toBe(now + 58_000);
    expect(snap().isGuestRun).toBe(false);
  });

  it('waits until ready before starting', async () => {
    const ready = deferred<void>();
    session = new GameSession({ api, waitUntilReady: () => ready.promise });
    api.startGame.mockResolvedValue(view());
    const started = session.start();
    await flush();
    expect(api.startGame).not.toHaveBeenCalled();
    expect(session.getSnapshot().busy).toBe(true);
    ready.resolve();
    await started;
    expect(api.startGame).toHaveBeenCalledOnce();
  });

  it('sends a correct guess and emits feedback', async () => {
    await begin();
    api.submitGuess.mockResolvedValue(view({ outcome: 'correct', guessedKeys: ['e', 'a'], template: '_a_' }));
    session.guess('A'); // case-insensitive
    expect(snap().pendingKeys.has('a')).toBe(true);
    await flush();
    expect(api.submitGuess).toHaveBeenCalledWith({ sessionId: 's1' }, 'a');
    expect(snap().view?.template).toBe('_a_');
    expect(snap().pendingKeys.size).toBe(0);
    expect(events).toEqual([{ type: 'feedback', feedback: { kind: 'correct', key: 'a' } }]);
  });

  it('answers repeats locally', async () => {
    await begin(view({ guessedKeys: ['e', 'x'], wrongKeys: ['x'] }));
    session.guess('e');
    session.guess('x');
    expect(api.submitGuess).not.toHaveBeenCalled();
    expect(events).toEqual([
      { type: 'feedback', feedback: { kind: 'repeat-correct', key: 'e' } },
      { type: 'feedback', feedback: { kind: 'repeat-wrong', key: 'x' } },
    ]);
  });

  it('ignores invalid keys and keys already pending', async () => {
    await begin();
    api.submitGuess.mockReturnValue(new Promise(() => undefined));
    session.guess('!');
    session.guess('ab');
    session.guess('z');
    session.guess('z');
    await flush();
    expect(api.submitGuess).toHaveBeenCalledTimes(1);
  });

  it('sends guesses one at a time, chaining the guest token', async () => {
    await begin(view({ sessionId: undefined, stateToken: 't1' }));
    expect(snap().isGuestRun).toBe(true);
    const first = deferred<GameView>();
    api.submitGuess
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(view({ sessionId: undefined, stateToken: 't3', outcome: 'wrong', guessedKeys: ['e', 'a', 'b'] }));
    session.guess('a');
    session.guess('b');
    await flush();
    expect(api.submitGuess).toHaveBeenCalledTimes(1); // b waits for a's response
    first.resolve(view({ sessionId: undefined, stateToken: 't2', outcome: 'correct', guessedKeys: ['e', 'a'] }));
    await flush();
    expect(api.submitGuess).toHaveBeenLastCalledWith({ stateToken: 't2' }, 'b');
  });

  it('retries a guess once on CONFLICT', async () => {
    await begin();
    api.submitGuess
      .mockRejectedValueOnce(apiError(409, { error: 'CONFLICT' }))
      .mockResolvedValueOnce(view({ outcome: 'correct', guessedKeys: ['e', 'a'] }));
    session.guess('a');
    await flush();
    expect(sleep).toHaveBeenCalledWith(150);
    expect(api.submitGuess).toHaveBeenCalledTimes(2);
    expect(events.at(-1)).toEqual({ type: 'feedback', feedback: { kind: 'correct', key: 'a' } });
  });

  it('emits round-over and clears the deadline when a round ends', async () => {
    await begin();
    api.submitGuess.mockResolvedValue(view({ outcome: 'correct', status: 'round_won', score: 40, guessedKeys: ['e', 'a'] }));
    session.guess('a');
    await flush();
    expect(events.at(-1)).toEqual({ type: 'round-over', won: true });
    expect(snap().deadline).toBeNull();
    expect(snap().roundPoints).toBe(40);
  });

  it('renders the server verdict on ROUND_NOT_ACTIVE', async () => {
    await begin();
    const ended = view({ status: 'lost', answer: 'Alien', lives: 0 });
    api.submitGuess.mockRejectedValue(apiError(409, { ...ended, error: 'ROUND_NOT_ACTIVE' }));
    session.guess('q');
    await flush();
    expect(snap().view?.status).toBe('lost');
    expect(events.at(-1)).toEqual({ type: 'round-over', won: false });
  });

  it('aborts with session-replaced or error', async () => {
    await begin();
    api.submitGuess.mockRejectedValueOnce(apiError(409, { error: 'SESSION_MISMATCH' }));
    session.guess('q');
    await flush();
    expect(events.at(-1)).toEqual({ type: 'abort', reason: 'session-replaced' });
    expect(snap().pendingKeys.size).toBe(0);

    await begin();
    api.submitGuess.mockRejectedValueOnce(new ApiError(0, undefined, new Error('offline')));
    session.guess('w');
    await flush();
    expect(events.at(-1)).toEqual({ type: 'abort', reason: 'error' });
  });

  it('announces unlocked achievements', async () => {
    await begin(view({ newAchievements: ['games_1'] }));
    expect(events).toEqual([{ type: 'achievements', ids: ['games_1'] }]);
  });

  it('nextRound() continues the same run', async () => {
    await begin();
    api.nextRound.mockResolvedValue(view({ round: 2 }));
    await session.nextRound();
    expect(api.nextRound).toHaveBeenCalledWith({ sessionId: 's1' });
    expect(snap().view?.round).toBe(2);
  });

  it('ignores a superseded round request', async () => {
    const slow = deferred<GameView>();
    api.startGame.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(view({ round: 1, template: 'new' }));
    const first = session.start();
    await session.start();
    slow.resolve(view({ template: 'old' }));
    await first;
    expect(snap().view?.template).toBe('new');
  });

  it('locks input while a round request is in flight', async () => {
    await begin();
    api.nextRound.mockReturnValue(new Promise(() => undefined));
    void session.nextRound();
    session.guess('a');
    await flush();
    expect(api.submitGuess).not.toHaveBeenCalled();
  });

  describe('expire()', () => {
    it('does nothing before the deadline', async () => {
      await begin();
      now += 59_000;
      await session.expire();
      expect(api.reportTimeout).not.toHaveBeenCalled();
    });

    it('reports the timeout once the deadline passed, retrying TOO_EARLY', async () => {
      await begin();
      now += 60_000;
      api.reportTimeout
        .mockRejectedValueOnce(apiError(409, { error: 'TOO_EARLY', retryAfterMs: 400 }))
        .mockResolvedValueOnce(view({ status: 'lost', outcome: 'timeout', answer: 'Up' }));
      const done = session.expire();
      void session.expire(); // repeated ticks while in flight are ignored
      await done;
      expect(sleep).toHaveBeenCalledWith(400);
      expect(api.reportTimeout).toHaveBeenCalledTimes(2);
      expect(events.at(-1)).toEqual({ type: 'round-over', won: false });
      expect(snap().busy).toBe(false);
    });
  });

  it('stops emitting after dispose()', async () => {
    await begin();
    api.submitGuess.mockResolvedValue(view({ outcome: 'correct', guessedKeys: ['e', 'a'] }));
    session.guess('a');
    session.dispose();
    await flush();
    expect(events).toEqual([]);
  });
});
