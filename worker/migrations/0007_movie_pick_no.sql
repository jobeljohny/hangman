-- Dense numbering of the active movies (1..N, no gaps), so the Worker can pick a random movie
-- with one indexed read: a random number in [1, N], then WHERE pick_no = ?. Ids stay sparse and
-- unchanged (sessions, recent lists and Durable Objects store them). Inactive movies have NULL.
-- Anything that changes which movies are active must renumber afterwards with the UPDATE below.
ALTER TABLE movies ADD COLUMN pick_no INTEGER;

UPDATE movies SET pick_no = r.n
FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS n FROM movies WHERE is_active = 1) AS r
WHERE movies.id = r.id;

-- Not UNIQUE: SQLite checks uniqueness row by row, so renumbering in one UPDATE could collide.
CREATE INDEX idx_movies_pick_no ON movies(pick_no) WHERE is_active = 1;

-- Never read or written by any code.
ALTER TABLE movies DROP COLUMN difficulty;
