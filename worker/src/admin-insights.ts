import type {
  AdminDayCount,
  AdminDuel,
  AdminOverview,
  AdminPlayer,
  AdminPlayerPage,
  AdminPlayerSort,
  GameStatus,
} from '@hangman/shared';

/**
 * Read-only insights for the admin dashboard, derived from the existing tables (no event log).
 *
 * "Last played" is the later of the player's latest round start (`game_sessions.round_started_at`)
 * and their latest stats write (`statistics.updated_at`). The stats time is only trusted once the
 * player has a game, because an admin stats reset stamps `updated_at` on every row.
 */

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const ONLINE_WINDOW_MS = 15 * MINUTE_MS;
const CHART_DAYS = 30;

const PLAYERS_CTE = `
  WITH p AS (
    SELECT u.uid, u.username, u.first_name, u.last_name, u.role, u.created_at,
           s.highscore, s.games_played, s.rounds_won, s.current_streak, s.best_streak, s.achievement_count,
           s.duels_played, s.duels_won,
           g.status AS run_status, g.round AS run_round, g.score AS run_score, g.lives AS run_lives,
           g.title AS run_title,
           NULLIF(MAX(COALESCE(g.round_started_at, 0),
                      CASE WHEN s.games_played > 0 THEN s.updated_at ELSE 0 END), 0) AS last_played
      FROM users u
      JOIN statistics s ON s.uid = u.uid
      LEFT JOIN game_sessions g ON g.uid = u.uid
  )`;

const PLAYER_COLUMNS = `username, first_name, last_name, role, created_at, last_played, highscore, games_played,
  rounds_won, current_streak, best_streak, achievement_count, duels_played, duels_won, run_status, run_round, run_score, run_lives, run_title`;

interface PlayerRow {
  username: string;
  first_name: string | null;
  last_name: string | null;
  role: 'user' | 'admin';
  created_at: number;
  last_played: number | null;
  highscore: number;
  games_played: number;
  rounds_won: number;
  current_streak: number;
  best_streak: number;
  achievement_count: number;
  duels_played: number;
  duels_won: number;
  run_status: GameStatus | null;
  run_round: number | null;
  run_score: number | null;
  run_lives: number | null;
  run_title: string | null;
}

function toPlayer(r: PlayerRow): AdminPlayer {
  return {
    username: r.username,
    firstName: r.first_name,
    lastName: r.last_name,
    role: r.role,
    createdAt: r.created_at,
    lastPlayedAt: r.last_played,
    highscore: r.highscore,
    gamesPlayed: r.games_played,
    roundsWon: r.rounds_won,
    currentStreak: r.current_streak,
    bestStreak: r.best_streak,
    achievements: r.achievement_count,
    duelsPlayed: r.duels_played,
    duelsWon: r.duels_won,
    run: r.run_status
      ? {
          status: r.run_status,
          round: r.run_round ?? 0,
          score: r.run_score ?? 0,
          lives: r.run_lives ?? 0,
          title: r.run_title ?? '',
        }
      : null,
  };
}

/** `Date#getTimezoneOffset()` minutes from the query string, clamped to real-world offsets. */
export function parseTzOffset(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(-840, Math.min(840, Math.round(n))) : 0;
}

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

/**
 * `duels.id` is `ended_at * 1024 + random`, so "ended at or after t" is `id >= t * 1024`: a range read
 * on the rowid, without a time index (which would cost a second row write per duel).
 */
const DUEL_ID_PER_MS = 1024;

interface RecentDuelRow {
  id: number;
  endedAt: number;
  rounds: number;
  shared: number;
  username: string | null;
  score: number;
  rank: number;
  left: number;
  winner: number;
}

/** One row per (duel, player), newest duel first, players in standings order. */
function groupDuels(rows: RecentDuelRow[]): AdminDuel[] {
  const out: AdminDuel[] = [];
  let lastId: number | null = null;
  for (const r of rows) {
    if (r.id !== lastId) {
      out.push({ endedAt: r.endedAt, rounds: r.rounds, shared: !!r.shared, players: [] });
      lastId = r.id;
    }
    out.at(-1)!.players.push({ username: r.username, score: r.score, rank: r.rank, left: !!r.left, winner: !!r.winner });
  }
  return out;
}

export async function buildOverview(db: D1Database, tzOffsetMinutes: number, now = Date.now()): Promise<AdminOverview> {
  const tzMs = tzOffsetMinutes * MINUTE_MS;
  // Local midnight CHART_DAYS - 1 days ago, so the chart covers exactly CHART_DAYS calendar days.
  const today = Math.floor((now - tzMs) / DAY_MS);
  const chartSince = (today - (CHART_DAYS - 1)) * DAY_MS + tzMs;
  const players = (order: string, where = '', limit = 10) =>
    db.prepare(`${PLAYERS_CTE} SELECT ${PLAYER_COLUMNS} FROM p ${where} ORDER BY ${order} LIMIT ${limit}`);

  const [
    summary,
    recent,
    newest,
    byGames,
    byStreak,
    signups,
    unlocks,
    achCounts,
    recentUnlocks,
    catalogue,
    enders,
    duelSummary,
    duelDays,
    recentDuels,
    topDuellers,
  ] = await db.batch([
      db
        .prepare(
          `${PLAYERS_CTE}
           SELECT COUNT(*) AS users,
                  SUM(created_at >= ?2) AS new24h, SUM(created_at >= ?3) AS new7d, SUM(created_at >= ?4) AS new30d,
                  SUM(last_played >= ?1) AS online,
                  SUM(last_played >= ?2) AS active24h, SUM(last_played >= ?3) AS active7d,
                  SUM(last_played >= ?4) AS active30d,
                  SUM(last_played IS NOT NULL) AS seen, SUM(games_played > 0) AS played, SUM(rounds_won > 0) AS wonARound,
                  SUM(games_played >= 10) AS played10, SUM(games_played >= 50) AS played50,
                  SUM(games_played) AS gamesPlayed, SUM(rounds_won) AS roundsWon,
                  SUM(achievement_count) AS achievementUnlocks, SUM(achievement_count > 0) AS playersWithAchievements,
                  MAX(highscore) AS topHighscore, MAX(best_streak) AS topStreak,
                  AVG(CASE WHEN games_played > 0 THEN highscore END) AS avgHighscore,
                  SUM(duels_played > 0) AS duellers
             FROM p`,
        )
        .bind(now - ONLINE_WINDOW_MS, now - DAY_MS, now - 7 * DAY_MS, now - 30 * DAY_MS),
      players('last_played DESC', 'WHERE last_played IS NOT NULL'),
      players('created_at DESC', '', 8),
      players('games_played DESC, rounds_won DESC', 'WHERE games_played > 0', 5),
      players('best_streak DESC, highscore DESC', 'WHERE best_streak > 0', 5),
      db
        .prepare(
          `SELECT (created_at - CAST(?1 AS INTEGER)) / ${DAY_MS} AS day, COUNT(*) AS count
             FROM users WHERE created_at >= ?2 GROUP BY day ORDER BY day`,
        )
        .bind(tzMs, chartSince),
      db
        .prepare(
          `SELECT (unlocked_at - CAST(?1 AS INTEGER)) / ${DAY_MS} AS day, COUNT(*) AS count
             FROM user_achievements WHERE unlocked_at >= ?2 GROUP BY day ORDER BY day`,
        )
        .bind(tzMs, chartSince),
      db.prepare('SELECT achievement_id AS id, COUNT(*) AS count FROM user_achievements GROUP BY achievement_id'),
      db.prepare(
        `SELECT u.username, a.achievement_id AS id, a.unlocked_at AS unlockedAt
           FROM user_achievements a JOIN users u ON u.uid = a.uid
          ORDER BY a.unlocked_at DESC LIMIT 10`,
      ),
      db.prepare(
        `SELECT COUNT(*) AS total, SUM(is_active) AS active,
                SUM(is_active AND year IS NULL) AS missingYear, SUM(is_active AND genres IS NULL) AS missingGenres
           FROM movies`,
      ),
      db.prepare(
        `SELECT title, COUNT(*) AS count FROM game_sessions WHERE status = 'lost'
          GROUP BY title HAVING count > 1 ORDER BY count DESC, title LIMIT 5`,
      ),
      // One pass over the log for every duel total.
      db
        .prepare(
          `SELECT COUNT(*) AS total, SUM(id >= ?1) AS last24h, SUM(id >= ?2) AS last7d,
                  AVG(json_array_length(players)) AS avgPlayers, SUM(winner IS NULL) AS sharedFirst,
                  MIN(ended_at) AS since
             FROM duels`,
        )
        .bind((now - DAY_MS) * DUEL_ID_PER_MS, (now - 7 * DAY_MS) * DUEL_ID_PER_MS),
      // Reads only the chart's 30 days.
      db
        .prepare(
          `SELECT (ended_at - CAST(?1 AS INTEGER)) / ${DAY_MS} AS day, COUNT(*) AS count
             FROM duels WHERE id >= ?2 GROUP BY day ORDER BY day`,
        )
        .bind(tzMs, chartSince * DUEL_ID_PER_MS),
      // The 5 newest rows by rowid, then their players (at most 25 primary-key lookups).
      db.prepare(
        `SELECT d.id, d.ended_at AS endedAt, d.rounds, d.winner IS NULL AS shared,
                u.username, json_extract(j.value, '$.score') AS score, json_extract(j.value, '$.rank') AS rank,
                json_extract(j.value, '$.left') AS "left",
                COALESCE(json_extract(j.value, '$.uid') = d.winner, 0) AS winner
           FROM (SELECT * FROM duels ORDER BY id DESC LIMIT 5) d
           JOIN json_each(d.players) j
           LEFT JOIN users u ON u.uid = json_extract(j.value, '$.uid')
          ORDER BY d.id DESC, j.key`,
      ),
      players('duels_played DESC, duels_won DESC', 'WHERE duels_played > 0', 5),
    ]);

  const s = (summary.results[0] ?? {}) as Record<string, unknown>;
  const c = (catalogue.results[0] ?? {}) as Record<string, unknown>;
  const d = (duelSummary.results[0] ?? {}) as Record<string, unknown>;
  const asPlayers = (r: D1Result) => (r.results as unknown as PlayerRow[]).map(toPlayer);

  return {
    generatedAt: now,
    tzOffsetMinutes,
    totals: {
      users: num(s['users']),
      new24h: num(s['new24h']),
      new7d: num(s['new7d']),
      new30d: num(s['new30d']),
      online: num(s['online']),
      active24h: num(s['active24h']),
      active7d: num(s['active7d']),
      active30d: num(s['active30d']),
      seen: num(s['seen']),
      played: num(s['played']),
      wonARound: num(s['wonARound']),
      played10: num(s['played10']),
      played50: num(s['played50']),
      gamesPlayed: num(s['gamesPlayed']),
      roundsWon: num(s['roundsWon']),
      achievementUnlocks: num(s['achievementUnlocks']),
      playersWithAchievements: num(s['playersWithAchievements']),
      topHighscore: num(s['topHighscore']),
      topStreak: num(s['topStreak']),
      avgHighscore: Math.round(num(s['avgHighscore'])),
      duellers: num(s['duellers']),
    },
    duels: {
      total: num(d['total']),
      last24h: num(d['last24h']),
      last7d: num(d['last7d']),
      avgPlayers: Math.round(num(d['avgPlayers']) * 10) / 10,
      sharedFirst: num(d['sharedFirst']),
      since: typeof d['since'] === 'number' ? d['since'] : null,
    },
    duelsByDay: duelDays.results as unknown as AdminDayCount[],
    recentDuels: groupDuels(recentDuels.results as unknown as RecentDuelRow[]),
    topDuellers: asPlayers(topDuellers),
    signupsByDay: signups.results as unknown as AdminDayCount[],
    unlocksByDay: unlocks.results as unknown as AdminDayCount[],
    recentPlayers: asPlayers(recent),
    newestPlayers: asPlayers(newest),
    topByGames: asPlayers(byGames),
    topByStreak: asPlayers(byStreak),
    achievementCounts: achCounts.results as unknown as AdminOverview['achievementCounts'],
    recentUnlocks: recentUnlocks.results as unknown as AdminOverview['recentUnlocks'],
    catalogue: {
      total: num(c['total']),
      active: num(c['active']),
      missingYear: num(c['missingYear']),
      missingGenres: num(c['missingGenres']),
    },
    runEnders: enders.results as unknown as AdminOverview['runEnders'],
  };
}

const SORTS: Record<AdminPlayerSort, string> = {
  // NULLs (never played) last.
  recent: 'last_played IS NULL, last_played DESC',
  highscore: 'highscore DESC, best_streak DESC',
  games: 'games_played DESC, rounds_won DESC',
  duels: 'duels_played DESC, duels_won DESC',
  joined: 'created_at DESC',
};

export const PLAYER_PAGE_SIZE = 25;

export async function searchPlayers(
  db: D1Database,
  opts: { q?: string; sort?: string; offset?: number },
): Promise<AdminPlayerPage> {
  const sort = opts.sort && Object.hasOwn(SORTS, opts.sort) ? (opts.sort as AdminPlayerSort) : 'recent';
  const order = SORTS[sort];
  const q = (opts.q ?? '').trim().slice(0, 50);
  const offset = Math.max(0, Math.floor(opts.offset ?? 0)) || 0;
  const where = q ? `WHERE username LIKE ?1 ESCAPE '\\' OR first_name LIKE ?1 ESCAPE '\\' OR last_name LIKE ?1 ESCAPE '\\'` : '';
  let stmt = db.prepare(
    `${PLAYERS_CTE} SELECT ${PLAYER_COLUMNS} FROM p ${where}
      ORDER BY ${order}, username LIMIT ${PLAYER_PAGE_SIZE + 1} OFFSET ${offset}`,
  );
  if (q) stmt = stmt.bind(`%${q.replace(/[\\%_]/g, (ch) => '\\' + ch)}%`);
  const { results } = await stmt.all<PlayerRow>();
  return {
    players: results.slice(0, PLAYER_PAGE_SIZE).map(toPlayer),
    hasMore: results.length > PLAYER_PAGE_SIZE,
  };
}
