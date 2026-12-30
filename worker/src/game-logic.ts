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
  /** Its `pick_no` when it was read (its place by fame): tells which round pools it belongs to. */
  pickNo?: number | null;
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
    // Score the round that was just completed.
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
// Random movie selection (never ORDER BY RANDOM()).
// Active movies are numbered 1..N in `pick_no` (no gaps; see migration 0007), best known first
// (by `fame_rank`, migration 0008), so a pick is a random number in [1, N] plus one indexed read,
// and a pick among the K best-known movies is a random number in [1, K].
// ---------------------------------------------------------------------------
const PICK_MAX_TTL_MS = 10 * 60_000;
/** Random picks to try before the slow path. */
const PICK_TRIES = 5;
const MOVIE_COLUMNS = 'id, title, year, genres, pick_no AS pickNo';

/** The best-known movies the early rounds draw from: the top 400, then the top 1,600. */
const EASY_POOL = 400;
const MEDIUM_POOL = 1600;

/**
 * The opening rounds of a run draw from the best-known movies, so a newcomer starts on titles most
 * people know: rounds 1-4 from the top 400, rounds 5-10 from the top 1,600, then the whole catalogue.
 * Returns how many of the best-known movies `round` draws from; null = the whole catalogue.
 */
export function poolForRound(round: number): number | null {
  if (round <= 4) return EASY_POOL;
  if (round <= 10) return MEDIUM_POOL;
  return null;
}

/**
 * The same steps for a duel of `rounds` rounds. Long duels (10+) follow a solo run exactly. Short
 * ones squeeze the steps in: roughly the first 30% of rounds easy, the next 30% medium, the rest
 * from the whole catalogue.
 *   3 rounds: easy, medium, any
 *   5 rounds: easy, easy, medium, any, any
 */
export function duelPoolForRound(round: number, rounds: number): number | null {
  if (rounds >= 10) return poolForRound(round);
  const easyRounds = rounds >= 5 ? 2 : 1;
  if (round <= easyRounds) return EASY_POOL;
  if (round === easyRounds + 1) return MEDIUM_POOL;
  return null;
}

let pickMaxMemo: { value: number; expiresAt: number } | null = null;
let pickRandom: (maxExclusive: number) => number = randomInt;

export function _resetMovieCacheForTesting(): void {
  pickMaxMemo = null;
}

/** Replaces the random source used to pick a movie (null restores it). */
export function _setMoviePickRandomForTesting(fn: ((maxExclusive: number) => number) | null): void {
  pickRandom = fn ?? randomInt;
}

/** N, the highest pick_no; memoised for 10 minutes unless `fresh`. 0 is never memoised. */
async function getPickMax(db: D1Database, fresh = false): Promise<number> {
  const now = Date.now();
  if (!fresh && pickMaxMemo && pickMaxMemo.expiresAt > now) return pickMaxMemo.value;
  const row = await db.prepare('SELECT MAX(pick_no) AS n FROM movies WHERE is_active = 1').first<{ n: number | null }>();
  const value = row?.n ?? 0;
  pickMaxMemo = value > 0 ? { value, expiresAt: now + PICK_MAX_TTL_MS } : null;
  return value;
}

/**
 * A random active movie that isn't in `excludedIds`. `poolSize` limits the pick to the best-known
 * movies (pick_no 1..poolSize; see `poolForRound`); null picks from the whole catalogue.
 */
export async function pickRandomMovie(
  db: D1Database,
  excludedIds: Iterable<number>,
  poolSize: number | null,
): Promise<Movie> {
  // D1 caps bound parameters at 100, so exclusions are filtered in JS.
  const excluded = new Set(excludedIds);
  const byPickNo = db.prepare(`SELECT ${MOVIE_COLUMNS} FROM movies WHERE pick_no = ? AND is_active = 1`);
  const limit = (max: number) => (poolSize === null ? max : Math.min(poolSize, max));

  let max = limit(await getPickMax(db));
  let refreshed = false;
  for (let i = 0; i < PICK_TRIES && max > 0; i++) {
    const row = await byPickNo.bind(1 + pickRandom(max)).first<Movie>();
    if (row && !excluded.has(row.id)) return row;
    // No movie at that number: an import shrank the catalogue since N was cached.
    if (!row && !refreshed) {
      max = limit(await getPickMax(db, true));
      refreshed = true;
    }
  }
  return pickFromAllActive(db, excluded, poolSize);
}

/**
 * Slow path, for when random picks keep landing on excluded movies (a tiny catalogue) or
 * pick_no isn't filled in. Reads every active id in the pool, so it must stay rare. With nothing
 * left in the pool, it widens to the whole catalogue.
 */
async function pickFromAllActive(db: D1Database, excluded: Set<number>, poolSize: number | null): Promise<Movie> {
  if (poolSize !== null) {
    const { results } = await db
      .prepare('SELECT id FROM movies WHERE is_active = 1 AND pick_no <= ?')
      .bind(poolSize)
      .all<{ id: number }>();
    const allowed = results.map((r) => r.id).filter((id) => !excluded.has(id));
    if (allowed.length) return movieById(db, allowed[pickRandom(allowed.length)]);
  }
  const { results } = await db.prepare('SELECT id FROM movies WHERE is_active = 1').all<{ id: number }>();
  const ids = results.map((r) => r.id);
  if (ids.length === 0) throw new Error('NO_MOVIES');
  const allowed = ids.filter((id) => !excluded.has(id));
  // Everything excluded: ignore the rolling history rather than fail.
  const pool = allowed.length ? allowed : ids;
  return movieById(db, pool[pickRandom(pool.length)]);
}

async function movieById(db: D1Database, id: number): Promise<Movie> {
  const row = await db.prepare(`SELECT ${MOVIE_COLUMNS} FROM movies WHERE id = ? AND is_active = 1`).bind(id).first<Movie>();
  // Missing only if an import retired it in the last few milliseconds.
  if (!row) throw new Error('NO_MOVIES');
  return row;
}
