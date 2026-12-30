-- users.recent_movie_ids held the rolling movie history of the D1 game path. The player's Durable
-- Object owns that history, and since the deploy of 2026-12-30 nothing reads the column (it was only
-- read to seed a new object). Apply only once that Worker version is live: older versions read it.
ALTER TABLE users DROP COLUMN recent_movie_ids;
