-- One row per finished duel, for the admin dashboard (total, per day, latest duels).
-- Written by the DuelRoom in the same D1 batch as the duel stats, so it costs no extra call.
--
--   id       : ended_at * 1024 + 10 random bits. Time-ordered and unique, and it is the rowid, so
--              "latest" and "since" queries are rowid range reads with no secondary index to write.
--              Also the idempotency key of the stats write: a retried batch finds its row and skips.
--   players  : JSON array in final standings order: [{"uid","score","rank","left"}].
--              Usernames are looked up at read time, so a deleted account shows as deleted.
--   winner   : uid of the sole winner, NULL on a shared first place.
CREATE TABLE duels (
  id       INTEGER PRIMARY KEY,
  ended_at INTEGER NOT NULL,
  rounds   INTEGER NOT NULL,
  players  TEXT    NOT NULL,
  winner   TEXT
);
