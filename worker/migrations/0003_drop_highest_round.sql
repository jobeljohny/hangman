-- highest_round duplicated best_streak (a run reaching round N has won N-1 rounds in a row),
-- so it is dropped. The leaderboard tie-break moves to best_streak.
DROP INDEX IF EXISTS idx_stats_leaderboard;
ALTER TABLE statistics DROP COLUMN highest_round;
CREATE INDEX idx_stats_leaderboard ON statistics(highscore DESC, best_streak DESC);
