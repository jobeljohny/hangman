-- Movie clues: release year and up to two genre names, shown to the player from round start.
--
-- movies.year   : 4-digit release year.
-- movies.genres : at most two genre names joined by ", " (e.g. 'Action, Science Fiction').
-- Both are nullable: a movie without them simply shows no clue.
--
-- game_sessions keeps a copy of the current movie's clue (like it does the title), so signed-in
-- runs need no join on every request.
ALTER TABLE movies ADD COLUMN year INTEGER;
ALTER TABLE movies ADD COLUMN genres TEXT;
ALTER TABLE game_sessions ADD COLUMN movie_year INTEGER;
ALTER TABLE game_sessions ADD COLUMN movie_genres TEXT;
