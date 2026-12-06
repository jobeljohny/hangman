-- A small sample catalogue for local development (npm run db:setup:local).
-- The real list is not committed; see "Movie catalogue" in the README for the format.
INSERT INTO movies (title, year, genres, is_active) VALUES
  ('the matrix', 1999, 'Action, Science Fiction', 1),
  ('toy story', 1995, 'Animation, Comedy', 1),
  ('jurassic park', 1993, 'Adventure, Science Fiction', 1),
  ('the godfather', 1972, 'Crime, Drama', 1),
  ('back to the future', 1985, 'Adventure, Comedy', 1),
  ('finding nemo', 2003, 'Animation, Family', 1),
  ('the dark knight', 2008, 'Action, Crime', 1),
  ('titanic', 1997, 'Drama, Romance', 1),
  ('inception', 2010, 'Action, Science Fiction', 1),
  ('forrest gump', 1994, 'Comedy, Drama', 1),
  ('the lion king', 1994, 'Animation, Family', 1),
  ('pulp fiction', 1994, 'Thriller, Crime', 1),
  ('ghostbusters', 1984, 'Comedy, Fantasy', 1),
  ('home alone', 1990, 'Comedy, Family', 1),
  ('the shining', 1980, 'Horror, Thriller', 1),
  ('mean girls', 2004, 'Comedy', 1),
  ('top gun', 1986, 'Action, Drama', 1),
  ('frozen', 2013, 'Animation, Family', 1),
  ('the terminator', 1984, 'Action, Thriller', 1),
  ('apollo 13', 1995, 'Drama, History', 1)
ON CONFLICT(title) DO UPDATE SET year = excluded.year, genres = excluded.genres, is_active = 1;
