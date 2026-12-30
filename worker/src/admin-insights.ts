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
 * D1 bills every row a query scans, so the overview reads each player once and derives every total
 * and list from that one pass, instead of one scan per list. Achievements are only shown as totals
 * (from `statistics.achievement_count`): `user_achievements` is never scanned.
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
  const dayOf = (t: number) => Math.floor((t - tzMs) / DAY_MS);

  // Five statements, one round-trip. Rows read: 3 per player (user, stats, mirror), the duels of the
  // chart window, and a handful of lookups. Every total and list below is computed from them in memory.
  const [playersRes, catalogueRes, duelWindowRes, firstDuelRes, recentDuelsRes] = await db.batch([
    db.prepare(`${PLAYERS_CTE} SELECT ${PLAYER_COLUMNS} FROM p`),
    db.prepare('SELECT total, active, missing_year, missing_genres, counted_at FROM catalogue_stats WHERE id = 1'),
    // Range read on the rowid (`DUEL_ID_PER_MS`): only the chart's 30 days.
    db
      .prepare('SELECT ended_at AS endedAt, json_array_length(players) AS players, winner IS NULL AS shared FROM duels WHERE id >= ?')
      .bind(chartSince * DUEL_ID_PER_MS),
    // The oldest row by rowid: one row.
    db.prepare('SELECT ended_at AS endedAt FROM duels ORDER BY id LIMIT 1'),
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
  ]);

  const rows = playersRes.results as unknown as PlayerRow[];
  const count = (test: (r: PlayerRow) => boolean) => rows.reduce((n, r) => (test(r) ? n + 1 : n), 0);
  const sum = (pick: (r: PlayerRow) => number) => rows.reduce((n, r) => n + pick(r), 0);
  const playedAt = (r: PlayerRow) => r.last_played ?? -Infinity;
  const players = rows.filter((r) => r.games_played > 0);
  /** The first `limit` rows of `from` in `order` (ties by username, so lists are stable). */
  const top = (from: PlayerRow[], order: (a: PlayerRow, b: PlayerRow) => number, limit: number) =>
    [...from]
      .sort((a, b) => order(a, b) || a.username.localeCompare(b.username))
      .slice(0, limit)
      .map(toPlayer);

  const signups = new Map<number, number>();
  for (const r of rows) if (r.created_at >= chartSince) signups.set(dayOf(r.created_at), (signups.get(dayOf(r.created_at)) ?? 0) + 1);

  const enders = new Map<string, number>();
  for (const r of rows) if (r.run_status === 'lost' && r.run_title) enders.set(r.run_title, (enders.get(r.run_title) ?? 0) + 1);

  const window = duelWindowRes.results as unknown as { endedAt: number; players: number; shared: number }[];
  const duelDays = new Map<number, number>();
  for (const d of window) duelDays.set(dayOf(d.endedAt), (duelDays.get(dayOf(d.endedAt)) ?? 0) + 1);
  const firstDuel = (firstDuelRes.results[0] as { endedAt: number } | undefined)?.endedAt ?? null;

  const c = (catalogueRes.results[0] ?? null) as Record<string, number> | null;

  return {
    generatedAt: now,
    tzOffsetMinutes,
    totals: {
      users: rows.length,
      new24h: count((r) => r.created_at >= now - DAY_MS),
      new7d: count((r) => r.created_at >= now - 7 * DAY_MS),
      new30d: count((r) => r.created_at >= now - 30 * DAY_MS),
      online: count((r) => playedAt(r) >= now - ONLINE_WINDOW_MS),
      active24h: count((r) => playedAt(r) >= now - DAY_MS),
      active7d: count((r) => playedAt(r) >= now - 7 * DAY_MS),
      active30d: count((r) => playedAt(r) >= now - 30 * DAY_MS),
      seen: count((r) => r.last_played !== null),
      played: players.length,
      wonARound: count((r) => r.rounds_won > 0),
      played10: count((r) => r.games_played >= 10),
      played50: count((r) => r.games_played >= 50),
      gamesPlayed: sum((r) => r.games_played),
      roundsWon: sum((r) => r.rounds_won),
      achievementUnlocks: sum((r) => r.achievement_count),
      playersWithAchievements: count((r) => r.achievement_count > 0),
      topHighscore: rows.reduce((m, r) => Math.max(m, r.highscore), 0),
      topStreak: rows.reduce((m, r) => Math.max(m, r.best_streak), 0),
      avgHighscore: players.length ? Math.round(players.reduce((n, r) => n + r.highscore, 0) / players.length) : 0,
      duellers: count((r) => r.duels_played > 0),
    },
    duels: {
      last30d: window.length,
      last24h: window.filter((d) => d.endedAt >= now - DAY_MS).length,
      last7d: window.filter((d) => d.endedAt >= now - 7 * DAY_MS).length,
      avgPlayers: window.length ? Math.round((window.reduce((n, d) => n + d.players, 0) / window.length) * 10) / 10 : 0,
      sharedFirst: window.filter((d) => d.shared).length,
      since: firstDuel,
    },
    duelsByDay: byDay(duelDays),
    recentDuels: groupDuels(recentDuelsRes.results as unknown as RecentDuelRow[]),
    topDuellers: top(
      rows.filter((r) => r.duels_played > 0),
      (a, b) => b.duels_played - a.duels_played || b.duels_won - a.duels_won,
      5,
    ),
    signupsByDay: byDay(signups),
    recentPlayers: top(
      rows.filter((r) => r.last_played !== null),
      (a, b) => playedAt(b) - playedAt(a),
      10,
    ),
    newestPlayers: top(rows, (a, b) => b.created_at - a.created_at, 8),
    topByGames: top(players, (a, b) => b.games_played - a.games_played || b.rounds_won - a.rounds_won, 5),
    topByStreak: top(
      rows.filter((r) => r.best_streak > 0),
      (a, b) => b.best_streak - a.best_streak || b.highscore - a.highscore,
      5,
    ),
    catalogue: {
      total: c?.['total'] ?? 0,
      active: c?.['active'] ?? 0,
      missingYear: c?.['missing_year'] ?? 0,
      missingGenres: c?.['missing_genres'] ?? 0,
      countedAt: c?.['counted_at'] ?? null,
    },
    runEnders: [...enders]
      .filter(([, n]) => n > 1)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([title, n]) => ({ title, count: n })),
  };
}

/** Day buckets as the chart expects them: ascending, days without any omitted. */
function byDay(counts: Map<number, number>): AdminDayCount[] {
  return [...counts].sort((a, b) => a[0] - b[0]).map(([day, n]) => ({ day, count: n }));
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
