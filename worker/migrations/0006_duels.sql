-- Duel mode statistics. Independent of every other stat: the leaderboard, highscore, streaks,
-- rounds won (titles) and achievements never read them.
--   duels_played : duels the player was in when they started (leaving counts as played).
--   duels_won    : duels finished in sole first place (a shared first place counts for nobody).
ALTER TABLE statistics ADD COLUMN duels_played INTEGER NOT NULL DEFAULT 0;
ALTER TABLE statistics ADD COLUMN duels_won INTEGER NOT NULL DEFAULT 0;
