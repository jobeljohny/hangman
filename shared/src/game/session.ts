import { ApiError } from '../api/client';
import type { ApiClient } from '../api/client';
import type { GameRef, GameView } from '../api/types';
import type { GameEvent } from './events';
import { GUESSABLE_KEY } from './rules';
import { nextRunRef, requestRef, roundPoints } from './view';

/**
 * Framework-agnostic driver for one run against the Worker API. It is the client mirror of the
 * server-authoritative game: nothing here decides a guess. It sends requests in the right order,
 * keeps the latest `GameView`, and reports what happened as `GameEvent`s. Used by the mobile app
 * (wrapped in a React hook); same behaviour as the web's GameSessionService.
 *
 * Ordering rules:
 *  - Guesses go out strictly one at a time: a guest's `stateToken` chains from one response to the
 *    next, so parallel requests would drop guesses.
 *  - A new `start()`/`nextRound()` supersedes anything still in flight (stale responses are ignored).
 *  - No guesses while a round request or a timeout report is in flight (`busy`).
 *
 * Time: the session doesn't tick. It exposes the round's `deadline` (epoch ms); the UI renders the
 * countdown and calls `expire()` once `now >= deadline`. A wall-clock deadline also stays correct
 * while the app is backgrounded (JS timers pause there).
 */

export interface GameSessionDeps {
  api: Pick<ApiClient, 'startGame' | 'submitGuess' | 'reportTimeout' | 'nextRound'>;
  /** Resolves when a new run may start (e.g. the auth session is restored). Defaults to immediately. */
  waitUntilReady?: () => Promise<void>;
  /** Defaults to `Date.now`. */
  now?: () => number;
  /** Defaults to `setTimeout`. Injected so tests don't wait. */
  sleep?: (ms: number) => Promise<void>;
}

export interface GameSnapshot {
  /** Latest server view; null until the first round has loaded. */
  readonly view: GameView | null;
  /** Keys sent but not answered yet (greyed out optimistically; never sent twice). */
  readonly pendingKeys: ReadonlySet<string>;
  /** A round request or timeout report is in flight: input is locked. */
  readonly busy: boolean;
  /** Points earned by the round that was just won. */
  readonly roundPoints: number;
  /** Unsaved guest run (it stays one even if the player signs in mid-run). */
  readonly isGuestRun: boolean;
  /** Epoch ms at which the local countdown reaches zero; null when no round is running. */
  readonly deadline: number | null;
}

const EMPTY_KEYS: ReadonlySet<string> = /* @__PURE__ */ new Set();

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    (globalThis as unknown as { setTimeout: (fn: () => void, ms: number) => unknown }).setTimeout(resolve, ms);
  });

const isActive = (view: GameView | null) => view?.status === 'active';

export class GameSession {
  private readonly api: GameSessionDeps['api'];
  private readonly waitUntilReady: () => Promise<void>;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  private snapshot: GameSnapshot = {
    view: null,
    pendingKeys: EMPTY_KEYS,
    busy: false,
    roundPoints: 0,
    isGuestRun: false,
    deadline: null,
  };
  private ref: GameRef = {};
  /** Bumped by every start/next: responses from an older generation are ignored. */
  private generation = 0;
  private guessQueue: Promise<void> = Promise.resolve();
  private disposed = false;

  private readonly stateListeners = new Set<() => void>();
  private readonly eventListeners = new Set<(event: GameEvent) => void>();

  constructor(deps: GameSessionDeps) {
    this.api = deps.api;
    this.waitUntilReady = deps.waitUntilReady ?? (() => Promise.resolve());
    this.now = deps.now ?? Date.now;
    this.sleep = deps.sleep ?? defaultSleep;
  }

  // ---- observation (shaped for React's useSyncExternalStore) -------------------------
  readonly getSnapshot = (): GameSnapshot => this.snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  };

  onEvent(listener: (event: GameEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  /** Stops emitting; in-flight responses are ignored. */
  dispose() {
    this.disposed = true;
    this.generation++;
    this.stateListeners.clear();
    this.eventListeners.clear();
  }

  // ---- commands ---------------------------------------------------------------------
  /** Begins a brand new run. */
  start(): Promise<void> {
    this.ref = {};
    this.set({ view: null, pendingKeys: EMPTY_KEYS, busy: true, roundPoints: 0, isGuestRun: false, deadline: null });
    return this.requestRound(async () => {
      await this.waitUntilReady();
      return this.api.startGame();
    });
  }

  /** Continues the run after a won round. */
  nextRound(): Promise<void> {
    this.set({ busy: true });
    const ref = requestRef(this.ref);
    return this.requestRound(() => this.api.nextRound(ref));
  }

  /** Guesses a key (case-insensitive). Invalid, locked or duplicate presses are ignored. */
  guess(rawKey: string) {
    const key = rawKey.toLowerCase();
    const { view, busy, pendingKeys } = this.snapshot;
    if (!GUESSABLE_KEY.test(key) || !view || !isActive(view) || busy) return;

    if (view.guessedKeys.includes(key)) {
      // Repeats never cost a life; answer locally without a round-trip.
      const kind = view.wrongKeys.includes(key) ? 'repeat-wrong' : 'repeat-correct';
      this.emit({ type: 'feedback', feedback: { kind, key } });
      return;
    }
    if (pendingKeys.has(key)) return;
    this.setPending(key, true);
    const generation = this.generation;
    this.guessQueue = this.guessQueue.then(() => this.sendGuess(key, generation));
  }

  /**
   * Reports that the local countdown ran out. Safe to call repeatedly (e.g. on every tick and on
   * app resume): it only acts once the deadline has passed and nothing else is in flight.
   */
  async expire(): Promise<void> {
    const { view, busy, deadline } = this.snapshot;
    if (!view || !isActive(view) || busy || deadline === null || this.now() < deadline) return;
    const generation = this.generation;
    this.set({ busy: true, deadline: null });
    try {
      const result = await this.withTooEarlyRetry(() => this.api.reportTimeout(requestRef(this.ref)));
      if (generation !== this.generation) return;
      this.set({ busy: false });
      this.apply(result);
      this.announceAchievements(result);
      this.checkRoundOver(result);
    } catch (err) {
      if (generation === this.generation) this.fail(err);
    }
  }

  // ---- internals --------------------------------------------------------------------
  private async requestRound(load: () => Promise<GameView>): Promise<void> {
    const generation = ++this.generation;
    try {
      const view = await load();
      if (generation !== this.generation) return; // superseded (e.g. "play again" pressed twice)
      this.set({ busy: false, pendingKeys: EMPTY_KEYS });
      this.announceAchievements(view);
      this.apply(view);
      const seconds = view.timeLeft > 0 ? view.timeLeft : view.roundSeconds;
      this.set({ deadline: this.now() + seconds * 1000 });
    } catch (err) {
      if (generation === this.generation) this.fail(err);
    }
  }

  private async sendGuess(key: string, generation: number): Promise<void> {
    if (generation !== this.generation) return;
    if (!isActive(this.snapshot.view)) {
      this.setPending(key, false);
      return;
    }
    try {
      // A 409 CONFLICT means a concurrent write (e.g. the same account in another tab); retry once.
      let view: GameView;
      try {
        view = await this.api.submitGuess(requestRef(this.ref), key);
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'CONFLICT')) throw err;
        await this.sleep(150);
        view = await this.api.submitGuess(requestRef(this.ref), key);
      }
      if (generation !== this.generation) return;
      this.setPending(key, false);
      this.apply(view);
      this.announceAchievements(view);
      if (view.outcome === 'correct' || view.outcome === 'wrong') {
        this.emit({ type: 'feedback', feedback: { kind: view.outcome, key } });
      } else if (view.outcome === 'repeat' && view.wrongKeys.includes(key)) {
        this.emit({ type: 'feedback', feedback: { kind: 'repeat-wrong', key } });
      }
      this.checkRoundOver(view);
    } catch (err) {
      if (generation !== this.generation) return;
      this.setPending(key, false);
      const body = err instanceof ApiError ? (err.body as Partial<GameView> | undefined) : undefined;
      if (err instanceof ApiError && err.code === 'ROUND_NOT_ACTIVE' && body?.status) {
        // The server already finished the round (e.g. its clock ran out first): render its verdict.
        const view = body as GameView;
        this.apply(view);
        this.checkRoundOver(view);
        return;
      }
      this.fail(err);
    }
  }

  /** The client clock may run slightly ahead of the server's; wait as instructed (up to 3 times). */
  private async withTooEarlyRetry(request: () => Promise<GameView>): Promise<GameView> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await request();
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'TOO_EARLY') || attempt >= 3) throw err;
        const retryAfter = Number((err.body as { retryAfterMs?: unknown } | undefined)?.retryAfterMs);
        await this.sleep(Math.max(100, retryAfter || 500));
      }
    }
  }

  private apply(view: GameView) {
    const points = roundPoints(this.snapshot.view?.score ?? 0, view);
    this.ref = nextRunRef(this.ref, view);
    this.set({ view, roundPoints: points, isGuestRun: this.ref.sessionId === undefined });
  }

  private announceAchievements(view: GameView) {
    if (view.newAchievements?.length) this.emit({ type: 'achievements', ids: view.newAchievements });
  }

  private checkRoundOver(view: GameView) {
    if (view.status === 'round_won' || view.status === 'lost') {
      this.set({ deadline: null });
      this.emit({ type: 'round-over', won: view.status === 'round_won' });
    }
  }

  private fail(err: unknown) {
    this.set({ busy: false, deadline: null, pendingKeys: EMPTY_KEYS });
    const code = err instanceof ApiError ? err.code : undefined;
    this.emit({
      type: 'abort',
      reason: code === 'SESSION_MISMATCH' || code === 'NO_SESSION' ? 'session-replaced' : 'error',
    });
  }

  private setPending(key: string, pending: boolean) {
    const next = new Set(this.snapshot.pendingKeys);
    if (pending) next.add(key);
    else next.delete(key);
    this.set({ pendingKeys: next });
  }

  private set(patch: Partial<GameSnapshot>) {
    if (this.disposed) return;
    this.snapshot = { ...this.snapshot, ...patch };
    this.stateListeners.forEach((l) => l());
  }

  private emit(event: GameEvent) {
    if (!this.disposed) this.eventListeners.forEach((l) => l(event));
  }
}
