/**
 * Numbers the active movies 1..N in pick_no, best known first, as every catalogue loader must
 * (migrations 0007 and 0008).
 */
export const RENUMBER_PICK_NO_SQL = `UPDATE movies SET pick_no = r.n
FROM (
  SELECT id, ROW_NUMBER() OVER (ORDER BY fame_rank IS NULL, fame_rank, id) AS n
  FROM movies WHERE is_active = 1
) AS r
WHERE movies.id = r.id`;

/** Refreshes the admin dashboard's catalogue summary, as every loader must (migration 0010). */
export const REFRESH_CATALOGUE_STATS_SQL = `INSERT OR REPLACE INTO catalogue_stats (id, total, active, missing_year, missing_genres, counted_at)
SELECT 1, COUNT(*), COALESCE(SUM(is_active), 0),
       COALESCE(SUM(is_active AND year IS NULL), 0), COALESCE(SUM(is_active AND genres IS NULL), 0),
       CAST(unixepoch('subsec') * 1000 AS INTEGER)
  FROM movies`;
