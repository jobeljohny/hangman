import { STATS_RETURNING } from './achievements';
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
 * authoritative statistics/achievements and a `game_sessions` *mirror* (read by admin insights),
 * written only at round boundaries. Every statement here is safe to re-run (the outbox retries).
 */

/** Statistics after a won round. Only applies if the preceding statement changed a row. */
export function wonStatsStmt(db: D1Database, uid: string, score: number, now: number): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE statistics SET
         rounds_won = rounds_won + 1,
         current_streak = current_streak + 1,
         best_streak = MAX(best_streak, current_streak + 1),
         highscore = MAX(highscore, ?),
         updated_at = ?
       WHERE uid = ? AND changes() = 1
       ${STATS_RETURNING}`,
    )
    .bind(score, now, uid);
}

/** Statistics after a lost run (streak reset). Only applies if the preceding statement changed a row. */
export function lostStatsStmt(db: D1Database, uid: string, now: number): D1PreparedStatement {
  return db
    .prepare(`UPDATE statistics SET current_streak = 0, updated_at = ? WHERE uid = ? AND changes() = 1 ${STATS_RETURNING}`)
    .bind(now, uid);
}

/**
 * Upserts the mirror row, but only for an existing user (so a missing profile writes nothing and the
 * foreign key never fails a batch).
 */
export function mirrorUpsertStmt(db: D1Database, uid: string, s: GameState): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO game_sessions
         (uid, session_id, movie_id, title, movie_year, movie_genres, round, score, lives, revealed_key, guessed_keys, used_movie_ids, round_started_at, status)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE uid = ?)
       ON CONFLICT(uid) DO UPDATE SET
         session_id = excluded.session_id, movie_id = excluded.movie_id, title = excluded.title,
         movie_year = excluded.movie_year, movie_genres = excluded.movie_genres,
         round = excluded.round, score = excluded.score, lives = excluded.lives,
         revealed_key = excluded.revealed_key, guessed_keys = excluded.guessed_keys,
         used_movie_ids = excluded.used_movie_ids, round_started_at = excluded.round_started_at,
         status = excluded.status`,
    )
    .bind(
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
    );
}

/**
 * New run, in one round-trip:
 *  [0] the profile as it was *before* this start (createdAt, lastActiveAt); no row = no profile,
 *      and then nothing below changes anything;
 *  [1] games_played + 1 (RETURNING the row for achievements);
 *  [2] the mirror row.
 * The rolling movie history lives in the player's Durable Object (`users.recent_movie_ids` is only
 * read once, to seed a new object).
 */
export function startRunStmts(db: D1Database, uid: string, state: GameState, now: number): D1PreparedStatement[] {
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
    mirrorUpsertStmt(db, uid, state),
  ];
}

/**
 * Final state of a round. Guarded on the round still being `active` in the mirror, so a repeated
 * flush changes nothing (and the statistics statement after it, guarded by `changes() = 1`, neither).
 */
export function roundEndMirrorStmt(db: D1Database, uid: string, s: GameState): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE game_sessions SET score = ?, lives = ?, guessed_keys = ?, status = ?
        WHERE uid = ? AND session_id = ? AND round = ? AND status = 'active'`,
    )
    .bind(s.score, s.lives, JSON.stringify(s.guessedKeys), s.status, uid, s.sessionId, s.round);
}
