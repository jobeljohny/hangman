-- Achievements. The catalog (ids + criteria) lives in code (src/achievements.ts); only unlocks are stored.
--
-- user_achievements : the link table, one row per unlock (gives the unlock date; ON DELETE CASCADE with the user).
-- statistics.achievements : bitset of unlocked catalog positions (hex), read for free by the same
--   UPDATE ... RETURNING that bumps the counters, so awarding needs no extra read and no write unless
--   something actually unlocks.
-- statistics.achievement_count : denormalised popcount, so the leaderboard needs no join or COUNT().
CREATE TABLE user_achievements (
  uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  PRIMARY KEY (uid, achievement_id)
) WITHOUT ROWID;

ALTER TABLE statistics ADD COLUMN achievements TEXT NOT NULL DEFAULT '0';
ALTER TABLE statistics ADD COLUMN achievement_count INTEGER NOT NULL DEFAULT 0;
