-- One-row summary of the movie catalogue for the admin dashboard. Counting the catalogue reads every
-- movie (D1 bills each row scanned, even for COUNT(*)), and it only changes when a catalogue is
-- imported, so the importer refreshes this row instead of the dashboard counting on every load.
-- Every loader runs the INSERT below after renumbering pick_no (scripts/apply-seed.mjs).
CREATE TABLE catalogue_stats (
  id             INTEGER PRIMARY KEY CHECK (id = 1),
  total          INTEGER NOT NULL,
  active         INTEGER NOT NULL,
  missing_year   INTEGER NOT NULL,
  missing_genres INTEGER NOT NULL,
  counted_at     INTEGER NOT NULL
);

INSERT OR REPLACE INTO catalogue_stats (id, total, active, missing_year, missing_genres, counted_at)
SELECT 1, COUNT(*), COALESCE(SUM(is_active), 0),
       COALESCE(SUM(is_active AND year IS NULL), 0), COALESCE(SUM(is_active AND genres IS NULL), 0),
       CAST(unixepoch('subsec') * 1000 AS INTEGER)
  FROM movies;
