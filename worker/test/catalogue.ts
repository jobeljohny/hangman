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
