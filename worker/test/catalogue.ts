/** Numbers the active movies 1..N in pick_no, as every catalogue loader must (migration 0007). */
export const RENUMBER_PICK_NO_SQL = `UPDATE movies SET pick_no = r.n
FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS n FROM movies WHERE is_active = 1) AS r
WHERE movies.id = r.id`;
