-- How well known a movie is: 1 = the best known. Optional; catalogue loaders fill it when their
-- source has an order. pick_no now follows it, so the best-known active movies get the lowest
-- numbers and the opening rounds of a run can draw from 1..K (see poolForRound in game-logic.ts).
-- Movies without a rank are numbered after the ranked ones, in id order.
ALTER TABLE movies ADD COLUMN fame_rank INTEGER;

-- Every loader renumbers with this statement after changing which movies are active.
UPDATE movies SET pick_no = r.n
FROM (
  SELECT id, ROW_NUMBER() OVER (ORDER BY fame_rank IS NULL, fame_rank, id) AS n
  FROM movies WHERE is_active = 1
) AS r
WHERE movies.id = r.id;
