-- Hangman D1 schema (SQLite). D1 enforces foreign keys, so ON DELETE CASCADE
-- removes statistics, game_sessions and claimed_runs when a user is deleted.

CREATE TABLE users (
  uid TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL COLLATE NOCASE,
  first_name TEXT,
  last_name TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  recent_movie_ids TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);

CREATE TABLE statistics (
  uid TEXT PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
  highscore INTEGER NOT NULL DEFAULT 0,
  highest_round INTEGER NOT NULL DEFAULT 0,
  games_played INTEGER NOT NULL DEFAULT 0,
  rounds_won INTEGER NOT NULL DEFAULT 0,
  current_streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_stats_leaderboard ON statistics(highscore DESC, highest_round DESC);

CREATE TABLE movies (
  id INTEGER PRIMARY KEY,
  title TEXT UNIQUE NOT NULL,
  difficulty INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE game_sessions (
  uid TEXT PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  movie_id INTEGER NOT NULL REFERENCES movies(id),
  title TEXT NOT NULL,
  round INTEGER NOT NULL DEFAULT 1,
  score INTEGER NOT NULL DEFAULT 0,
  lives INTEGER NOT NULL DEFAULT 6,
  revealed_key TEXT NOT NULL,
  guessed_keys TEXT NOT NULL,
  used_movie_ids TEXT NOT NULL DEFAULT '[]',
  round_started_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'round_won', 'lost'))
);

CREATE TABLE claimed_runs (
  claim_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  claimed_at INTEGER NOT NULL
);
