import { STATS_RETURNING, type StatsRow } from './achievements';
import type { GameState, GameStatus } from './types';

/** A `game_sessions` row (the mirror; also how runs were stored before the Durable Object). */
export interface SessionRow {
  uid: string;
  session_id: string;
  movie_id: number;
  title: string;
  movie_year: number | null;
  movie_genres: string | null;
  round: number;
  score: number;
  lives: number;
  revealed_key: string;
  guessed_keys: string;
  used_movie_ids: string;
  round_started_at: number;
  status: GameStatus;
}

/**
 * D1 statements used by the PlayerGame Durable Object. The DO owns the active run; D1 keeps the
 * authoritative statistics/achievements and a `game_sessions` *mirror* (read by admin insights and
 * by `hydrate`) holding the player's last *finished* round. D1 is written once per round, when it
 * ends (plus `games_played` at a run's start): the free plan allows 100k rows written per day.
 * Every statement here is safe to re-run (the outbox retries).
 */

const AFTER_MIRROR = 'AND changes() = 1';

/**
 * Statistics after a won round, as two statements so the leaderboard index (on `highscore` and
 * `best_streak`) is only rewritten when the round sets a record. D1 bills one more row written per
 * index whenever an UPDATE sets an indexed column, even to the same value; an UPDATE whose WHERE
 * matches nothing writes no rows. So a usual win costs 1 row, and a record 3 (1 + the row and its
 * index entry again).
 *  [0] the counters, RETURNING the row (before [1]: see `afterWin`). `guarded`: only applies if the
 *      preceding statement (the mirror) changed a row;
 *  [1] the records, only if [0] applied and the round beat one.
 */
export function wonStatsStmts(
  db: D1Database,
  uid: string,
  score: number,
  now: number,
  guarded = true,
): [D1PreparedStatement, D1PreparedStatement] {
  return [
    db
      .prepare(
        `UPDATE statistics SET rounds_won = rounds_won + 1, current_streak = current_streak + 1, updated_at = ?
          WHERE uid = ? ${guarded ? AFTER_MIRROR : ''}
          ${STATS_RETURNING}`,
      )
      .bind(now, uid),
    db
      .prepare(
        `UPDATE statistics SET highscore = MAX(highscore, ?), best_streak = MAX(best_streak, current_streak)
          WHERE uid = ? AND changes() = 1 AND (highscore < ? OR best_streak < current_streak)`,
      )
      .bind(score, uid, score),
  ];
}

/** The statistics row after a win, from the counters statement's RETURNING row (records applied). */
export function afterWin(row: StatsRow, score: number): StatsRow {
  return { ...row, highscore: Math.max(row.highscore, score), best_streak: Math.max(row.best_streak, row.current_streak) };
}

/** Statistics after a lost run (streak reset). `guarded` as for `wonStatsStmts`. */
export function lostStatsStmt(db: D1Database, uid: string, now: number, guarded = true): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE statistics SET current_streak = 0, updated_at = ? WHERE uid = ? ${guarded ? AFTER_MIRROR : ''} ${STATS_RETURNING}`,
    )
    .bind(now, uid);
}

const MIRROR_INSERT = `INSERT INTO game_sessions
         (uid, session_id, movie_id, title, movie_year, movie_genres, round, score, lives, revealed_key, guessed_keys, used_movie_ids, round_started_at, status)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE uid = ?)
       ON CONFLICT(uid) DO UPDATE SET
         session_id = excluded.session_id, movie_id = excluded.movie_id, title = excluded.title,
         movie_year = excluded.movie_year, movie_genres = excluded.movie_genres,
         round = excluded.round, score = excluded.score, lives = excluded.lives,
         revealed_key = excluded.revealed_key, guessed_keys = excluded.guessed_keys,
         used_movie_ids = excluded.used_movie_ids, round_started_at = excluded.round_started_at,
         status = excluded.status`;

function mirrorBindings(uid: string, s: GameState): unknown[] {
  return [
    uid,
    s.sessionId,
    s.movieId,
    s.title,
    s.year ?? null,
    s.genres ?? null,
    s.round,
    s.score,
    s.lives,
    s.revealedKey,
    JSON.stringify(s.guessedKeys),
    JSON.stringify(s.usedMovieIds),
    s.roundStartedAt,
    s.status,
    uid,
  ];
}

/**
 * Upserts the mirror row, but only for an existing user (so a missing profile writes nothing and the
 * foreign key never fails a batch). Unconditional: tests and the legacy `round-start` outbox entries.
 */
export function mirrorUpsertStmt(db: D1Database, uid: string, s: GameState): D1PreparedStatement {
  return db.prepare(MIRROR_INSERT).bind(...mirrorBindings(uid, s));
}

/**
 * New run, in one round-trip:
 *  [0] the profile as it was *before* this start (createdAt, lastActiveAt); no row = no profile,
 *      and then nothing below changes anything;
 *  [1] games_played + 1 (RETURNING the row for achievements and the start view's `lifetime`).
 * No mirror write: the mirror holds finished rounds only (`roundEndMirrorStmt`).
 * The rolling movie history lives in the player's Durable Object (`users.recent_movie_ids` is only
 * read once, to seed a new object).
 */
export function startRunStmts(db: D1Database, uid: string, now: number): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `SELECT u.created_at AS createdAt, s.updated_at AS lastActiveAt
           FROM users u JOIN statistics s ON s.uid = u.uid WHERE u.uid = ?`,
      )
      .bind(uid),
    db
      .prepare(
        `UPDATE statistics SET games_played = games_played + 1, current_streak = 0, updated_at = ? WHERE uid = ? ${STATS_RETURNING}`,
      )
      .bind(now, uid),
  ];
}

/**
 * A finished round as the mirror row (one row written). It changes nothing when the mirror already
 * holds this round, or a later round of the same run, as finished: a repeated flush is a no-op (and
 * the statistics statement after it, guarded by `changes() = 1`, too). The outbox flushes in order,
 * so an entry is always retried before anything newer reaches the mirror. A row from before this
 * scheme (the same round, still `active`) is updated as usual.
 */
export function roundEndMirrorStmt(db: D1Database, uid: string, s: GameState): D1PreparedStatement {
  return db
    .prepare(
      `${MIRROR_INSERT}
       WHERE NOT (game_sessions.session_id = excluded.session_id
                  AND game_sessions.round >= excluded.round
                  AND game_sessions.status <> 'active')`,
    )
    .bind(...mirrorBindings(uid, s));
}
