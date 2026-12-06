import { parseIdList } from './game-logic';
import type { GameState, GameStatus } from './types';

interface SessionRow {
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
  recent_movie_ids?: string;
}

function rowToState(r: SessionRow): GameState {
  return {
    sessionId: r.session_id,
    movieId: r.movie_id,
    title: r.title,
    year: r.movie_year ?? null,
    genres: r.movie_genres ?? null,
    round: r.round,
    score: r.score,
    lives: r.lives,
    revealedKey: r.revealed_key,
    guessedKeys: JSON.parse(r.guessed_keys) as string[],
    usedMovieIds: parseIdList(r.used_movie_ids),
    roundStartedAt: r.round_started_at,
    status: r.status,
  };
}

/** One primary-key read. Optionally joins the user's rolling movie history (for /next). */
export async function loadSession(
  db: D1Database,
  uid: string,
  withRecent = false,
): Promise<{ state: GameState; recentMovieIds: number[] } | null> {
  const sql = withRecent
    ? `SELECT s.*, u.recent_movie_ids FROM game_sessions s JOIN users u ON u.uid = s.uid WHERE s.uid = ?`
    : `SELECT * FROM game_sessions WHERE uid = ?`;
  const row = await db.prepare(sql).bind(uid).first<SessionRow>();
  if (!row) return null;
  return { state: rowToState(row), recentMovieIds: parseIdList(row.recent_movie_ids) };
}

/** Single row per user: a new run simply overwrites the previous one. */
export function upsertSessionStmt(db: D1Database, uid: string, s: GameState): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO game_sessions
         (uid, session_id, movie_id, title, movie_year, movie_genres, round, score, lives, revealed_key, guessed_keys, used_movie_ids, round_started_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
    );
}

/**
 * Optimistic-concurrency update: only applies if the row still matches `prev`.
 * Follow-up statements in the same batch can use `changes() = 1` to run only
 * when this update actually happened (D1 batches run sequentially in one
 * transaction on one connection).
 */
export function guardedUpdateStmt(db: D1Database, uid: string, prev: GameState, next: GameState): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE game_sessions SET
         movie_id = ?, title = ?, movie_year = ?, movie_genres = ?, round = ?, score = ?, lives = ?, revealed_key = ?,
         guessed_keys = ?, used_movie_ids = ?, round_started_at = ?, status = ?
       WHERE uid = ? AND session_id = ? AND round = ? AND status = ? AND guessed_keys = ?`,
    )
    .bind(
      next.movieId,
      next.title,
      next.year ?? null,
      next.genres ?? null,
      next.round,
      next.score,
      next.lives,
      next.revealedKey,
      JSON.stringify(next.guessedKeys),
      JSON.stringify(next.usedMovieIds),
      next.roundStartedAt,
      next.status,
      uid,
      prev.sessionId,
      prev.round,
      prev.status,
      JSON.stringify(prev.guessedKeys),
    );
}
