import type { ApiErrorCode, GameView } from '@hangman/shared';
import {
  TIMEOUT_MIN_ELAPSED_MS,
  advanceRound,
  applyGuess,
  encryptGuestState,
  newRun,
  pickRandomMovie,
  poolForRound,
  publicView,
} from './game-logic';
import type { GameState } from './types';

/**
 * Guest runs: never saved. The state travels as an encrypted `stateToken` (HTTP) or lives in the
 * socket's GuestGame Durable Object (WebSocket), which hands out the same token after every change.
 * Both transports run these steps, so the rules can't drift apart.
 */

export type GuestStep =
  | { ok: true; state: GameState; extra?: Partial<GameView> }
  | { ok: false; status: number; error: ApiErrorCode; extra?: Record<string, unknown> };

const fail = (status: number, error: ApiErrorCode, extra?: Record<string, unknown>): GuestStep => ({
  ok: false,
  status,
  error,
  ...(extra ? { extra } : {}),
});

/** A new run on an easy movie. Reads D1, writes nothing. */
export async function guestStart(db: D1Database, now: number): Promise<GameState> {
  return newRun(await pickRandomMovie(db, [], poolForRound(1)), now);
}

export function guestGuess(prev: GameState, key: string, now: number): GuestStep {
  if (prev.status !== 'active') return fail(409, 'ROUND_NOT_ACTIVE', { ...publicView(prev, now) });
  const { state, outcome } = applyGuess(prev, key, now);
  return { ok: true, state, extra: { outcome, key } };
}

export function guestTimeout(prev: GameState, now: number): GuestStep {
  if (prev.status === 'lost') return { ok: true, state: prev }; // idempotent
  if (prev.status !== 'active') return fail(409, 'ROUND_NOT_ACTIVE');
  const elapsed = now - prev.roundStartedAt;
  if (elapsed < TIMEOUT_MIN_ELAPSED_MS) return fail(409, 'TOO_EARLY', { retryAfterMs: TIMEOUT_MIN_ELAPSED_MS - elapsed });
  return { ok: true, state: { ...prev, status: 'lost' }, extra: { outcome: 'timeout' } };
}

export async function guestNext(db: D1Database, prev: GameState, now: number): Promise<GuestStep> {
  if (prev.status !== 'round_won') return fail(409, 'ROUND_NOT_WON');
  const movie = await pickRandomMovie(db, prev.usedMovieIds, poolForRound(prev.round + 1));
  return { ok: true, state: advanceRound(prev, movie, now) };
}

/** The view plus the next token (none once lost: replaying an old token gains nothing). */
export async function guestView(state: GameState, secret: string, extra: Partial<GameView> = {}): Promise<GameView> {
  const view: GameView = { ...publicView(state, Date.now()), ...extra };
  if (state.status !== 'lost') view.stateToken = await encryptGuestState(state, secret);
  return view;
}
