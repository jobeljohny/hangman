import { GUESSABLE_KEY, MAX_LIVES, ROUND_SECONDS, type GameView, type GuessOutcome } from '@hangman/shared';
import { EncryptJWT, jwtDecrypt } from 'jose';
import type { GameState } from './types';

export { MAX_LIVES, ROUND_SECONDS };
export type { GuessOutcome };
export const ROUND_MS = ROUND_SECONDS * 1000;
export const GRACE_MS = 3_000;
/** /timeout is accepted once this much of the round has elapsed (client clock skew allowance). */
export const TIMEOUT_MIN_ELAPSED_MS = ROUND_MS - 1_000;
export const RECENT_MOVIES_LIMIT = 75;
export const KEY_REGEX = GUESSABLE_KEY;

const STATE_TTL = '30m';

// ---------------------------------------------------------------------------
// Key: SHA-256 derivation of GAME_SECRET, domain-separated by purpose.
// ---------------------------------------------------------------------------
const keyCache = new Map<string, Uint8Array>();

export async function deriveKey(secret: string, purpose: 'state' | 'ticket'): Promise<Uint8Array> {
  if (!secret) throw new Error('GAME_SECRET is not configured');
  const id = `${purpose}:${secret}`;
  let key = keyCache.get(id);
  if (!key) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`hangman-${purpose}-v1:${secret}`));
    key = new Uint8Array(digest);
    keyCache.set(id, key);
  }
  return key;
}

export async function encryptGuestState(state: GameState, secret: string): Promise<string> {
  return new EncryptJWT({ s: state })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuedAt()
    .setExpirationTime(STATE_TTL)
    .encrypt(await deriveKey(secret, 'state'));
}

export async function decryptGuestState(token: string, secret: string): Promise<GameState> {
  const { payload } = await jwtDecrypt(token, await deriveKey(secret, 'state'), {
    keyManagementAlgorithms: ['dir'],
    contentEncryptionAlgorithms: ['A256GCM'],
  });
  const s = payload['s'] as GameState | undefined;
  if (!s || typeof s.sessionId !== 'string' || typeof s.title !== 'string') throw new Error('Malformed state');
  return s;
}

// ---------------------------------------------------------------------------
// Pure game rules
// ---------------------------------------------------------------------------
function randomInt(maxExclusive: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % maxExclusive;
}

/** One random distinct non-space character of the title, revealed for free. */
export function pickRevealedKey(title: string): string {
  const chars = [...new Set(title.replace(/ /g, ''))];
  if (chars.length === 0) throw new Error('Empty title');
  return chars[randomInt(chars.length)];
}

export function buildTemplate(title: string, guessedKeys: string[]): string {
  const guessed = new Set(guessedKeys);
  return [...title].map((ch) => (ch === ' ' ? '/' : guessed.has(ch) ? ch : '_')).join('');
}

export function hasDigit(title: string): boolean {
  return /\d/.test(title);
}

export function wrongKeys(state: GameState): string[] {
  return state.guessedKeys.filter((k) => !state.title.includes(k));
}

/** Rounds completed in this run. */
export function roundsWon(state: GameState): number {
  return state.status === 'round_won' ? state.round : state.round - 1;
}

/**
 * Points for a solved round. Priority: lives left, then the round itself, then speed. The lives and
 * speed bonuses both scale with the round, so late rounds are worth the most.
 *   round base   10 x round              (fixed, always earned)
 *   lives bonus  3 x round x lives       (up to 18 x round, with all 6 lives)
 *   time bonus   round x timeLeft / 10   (up to 6 x round, at the full 60s)
 * Best case is 34 x round; a typical clean solve (30s left, 5 lives) is about 28 x round.
 * The round multiplier is capped at `MAX_SCORING_ROUND`: from round 30 on, every round scores as round 30.
 */
export const MAX_SCORING_ROUND = 30;

export function scoreRound(round: number, timeLeft: number, lives: number): number {
  const r = Math.min(round, MAX_SCORING_ROUND);
  return Math.round(10 * r + 3 * r * lives + (r * timeLeft) / 10);
}

export function timeLeftSeconds(roundStartedAt: number, now: number): number {
  return Math.max(0, Math.min(ROUND_SECONDS, Math.ceil((ROUND_MS - (now - roundStartedAt)) / 1000)));
}

/** A row of the `movies` table, as the game uses it. */
export interface Movie {
  id: number;
  title: string;
  year?: number | null;
  genres?: string | null;
}

export function newRun(movie: Movie, now: number): GameState {
  const revealedKey = pickRevealedKey(movie.title);
  return {
    sessionId: crypto.randomUUID(),
    movieId: movie.id,
    title: movie.title,
    year: movie.year ?? null,
    genres: movie.genres ?? null,
    round: 1,
    score: 0,
    lives: MAX_LIVES,
    revealedKey,
    guessedKeys: [revealedKey],
    usedMovieIds: [movie.id],
    roundStartedAt: now,
    status: 'active',
  };
}

export function advanceRound(state: GameState, movie: Movie, now: number): GameState {
  const revealedKey = pickRevealedKey(movie.title);
  return {
    ...state,
    movieId: movie.id,
    title: movie.title,
    year: movie.year ?? null,
    genres: movie.genres ?? null,
    round: state.round + 1,
    lives: MAX_LIVES,
    revealedKey,
    guessedKeys: [revealedKey],
    usedMovieIds: [...state.usedMovieIds, movie.id],
    roundStartedAt: now,
    status: 'active',
  };
}

/** Applies one guess to an *active* state. Returns a new state; never mutates. */
export function applyGuess(state: GameState, key: string, now: number): { state: GameState; outcome: GuessOutcome } {
  if (now - state.roundStartedAt > ROUND_MS + GRACE_MS) {
    return { state: { ...state, status: 'lost' }, outcome: 'timeout' };
  }
  if (state.guessedKeys.includes(key)) return { state, outcome: 'repeat' };

  const next: GameState = { ...state, guessedKeys: [...state.guessedKeys, key] };
  if (!state.title.includes(key)) {
    next.lives = state.lives - 1;
    if (next.lives <= 0) {
      next.lives = 0;
      next.status = 'lost';
    }
    return { state: next, outcome: 'wrong' };
  }
  if (!buildTemplate(next.title, next.guessedKeys).includes('_')) {
    // Score the round that was just completed (fixes the legacy off-by-one).
    const timeLeft = timeLeftSeconds(state.roundStartedAt, now);
    next.score = state.score + scoreRound(state.round, timeLeft, state.lives);
    next.status = 'round_won';
  }
  return { state: next, outcome: 'correct' };
}

/** Client-facing projection. The answer is only included once the round is over. */
export function publicView(state: GameState, now: number): GameView {
  return {
    round: state.round,
    score: state.score,
    lives: state.lives,
    maxLives: MAX_LIVES,
    template: buildTemplate(state.title, state.guessedKeys),
    revealedKey: state.revealedKey,
    guessedKeys: state.guessedKeys,
    wrongKeys: wrongKeys(state),
    hasDigit: hasDigit(state.title),
    status: state.status,
    roundsWon: roundsWon(state),
    timeLeft: state.status === 'active' ? timeLeftSeconds(state.roundStartedAt, now) : 0,
    roundSeconds: ROUND_SECONDS,
    ...clueOf(state),
    ...(state.status !== 'active' ? { answer: state.title } : {}),
  };
}

/** The clue fields of the view; each is omitted when unknown. */
export function clueOf(state: Pick<GameState, 'year' | 'genres'>): Pick<GameView, 'year' | 'genres'> {
  const clue: Pick<GameView, 'year' | 'genres'> = {};
  if (typeof state.year === 'number' && Number.isInteger(state.year)) clue.year = state.year;
  const genres = (state.genres ?? '')
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean)
    .slice(0, 2);
  if (genres.length) clue.genres = genres;
  return clue;
}

export function pushRecent(recent: number[], movieId: number): number[] {
  return [...recent.filter((id) => id !== movieId), movieId].slice(-RECENT_MOVIES_LIMIT);
}

export function parseIdList(json: string | null | undefined): number[] {
  try {
    const v = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// O(1) random movie selection (never ORDER BY RANDOM()).
// ---------------------------------------------------------------------------
const MAX_ID_TTL_MS = 10 * 60_000;
let maxIdMemo: { value: number; expiresAt: number } | null = null;

export function _resetMovieCacheForTesting(): void {
  maxIdMemo = null;
}

async function getMaxActiveId(db: D1Database): Promise<number> {
  const now = Date.now();
  if (maxIdMemo && maxIdMemo.expiresAt > now) return maxIdMemo.value;
  // Walks the rowid b-tree backwards and stops at the first active row.
  const row = await db
    .prepare('SELECT id FROM movies WHERE is_active = 1 ORDER BY id DESC LIMIT 1')
    .first<{ id: number }>();
  const value = row?.id ?? 0;
  if (value > 0) maxIdMemo = { value, expiresAt: now + MAX_ID_TTL_MS };
  return value;
}

const MOVIE_COLUMNS = 'id, title, year, genres';

export async function pickRandomMovie(db: D1Database, excludedIds: Iterable<number>): Promise<Movie> {
  const excluded = new Set(excludedIds);
  const maxId = await getMaxActiveId(db);
  if (maxId === 0) throw new Error('NO_MOVIES');

  const probe = db.prepare(`SELECT ${MOVIE_COLUMNS} FROM movies WHERE id = ? AND is_active = 1`);
  for (let i = 0; i < 15; i++) {
    const id = 1 + randomInt(maxId);
    if (excluded.has(id)) continue;
    const row = await probe.bind(id).first<Movie>();
    if (row) return row;
  }

  // Fallback: indexed range scan from a random point, then wrap to the start.
  // (D1 caps bound parameters at 100, so exclusions are filtered in JS.)
  const scan = db.prepare(`SELECT ${MOVIE_COLUMNS} FROM movies WHERE is_active = 1 AND id >= ? ORDER BY id LIMIT 50`);
  for (const start of [1 + randomInt(maxId), 1]) {
    const { results } = await scan.bind(start).all<Movie>();
    const hit = results.find((r) => !excluded.has(r.id));
    if (hit) return hit;
  }
  // Everything nearby is excluded (tiny catalogue): ignore the rolling history, keep the run unique.
  const { results } = await db
    .prepare(`SELECT ${MOVIE_COLUMNS} FROM movies WHERE is_active = 1 ORDER BY id LIMIT 200`)
    .all<Movie>();
  const any = results.find((r) => !excluded.has(r.id)) ?? results[0];
  if (!any) throw new Error('NO_MOVIES');
  return any;
}
