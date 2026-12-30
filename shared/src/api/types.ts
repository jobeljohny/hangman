/**
 * Response and request shapes of the Worker API (`/api/*`). The Worker produces them and the web
 * and mobile apps consume them, so a change here is a contract change.
 * Installed mobile apps lag behind deploys: only ever ADD optional fields, never rename or remove.
 */

export type GameStatus = 'active' | 'round_won' | 'lost';
export type GuessOutcome = 'correct' | 'wrong' | 'repeat' | 'timeout';

/** Response body of every /api/games/* endpoint. */
export interface GameView {
  round: number;
  score: number;
  lives: number;
  maxLives: number;
  /** Masked title: '_' unguessed, '/' for spaces. */
  template: string;
  revealedKey: string;
  guessedKeys: string[];
  wrongKeys: string[];
  hasDigit: boolean;
  status: GameStatus;
  roundsWon: number;
  timeLeft: number;
  roundSeconds: number;
  /** Clue: release year of the movie. Absent when unknown. */
  year?: number;
  /** Clue: up to two genre names, e.g. ['Action', 'Science Fiction']. Absent when unknown. */
  genres?: string[];
  /** Only present once the round is over. */
  answer?: string;
  outcome?: GuessOutcome;
  /** /games/guess only: the (lowercased) key this response answers. */
  key?: string;
  /** Achievement ids unlocked by this request (signed-in runs only; absent when none). */
  newAchievements?: string[];
  /**
   * Signed-in `start` reply only: the player's lifetime totals as this run began, so a client needs
   * no stats request of its own per run. Absent on older servers and on guest runs.
   */
  lifetime?: LifetimeTotals;
  /** Logged-in runs. */
  sessionId?: string;
  /** Guest runs (never saved): encrypted state, echoed back on every call. */
  stateToken?: string;
}

/** Lifetime statistics carried by a signed-in run's `start` reply (`GameView.lifetime`). */
export interface LifetimeTotals {
  roundsWon: number;
  highscore: number;
}

/** Identifies the run in every /api/games/* request after `start`. */
export interface GameRef {
  sessionId?: string;
  stateToken?: string;
}

export interface Profile {
  uid: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  role: 'user' | 'admin';
}

export type UsernameProblem = 'INVALID_FORMAT' | 'RESERVED';

export interface UsernameCheck {
  available: boolean;
  reason?: UsernameProblem | 'TAKEN';
}

export interface CreateProfileBody {
  username: string;
  firstName: string;
  lastName: string;
}

/** Row of GET /api/leaderboard. */
export interface LeaderboardEntry {
  username: string;
  highscore: number;
  gamesPlayed: number;
  roundsWon: number;
  bestStreak: number;
  /** Number of achievements unlocked. */
  achievements: number;
}

/** `statistics` object of GET /api/me/stats. */
export interface UserStatistic extends LeaderboardEntry {
  firstName: string | null;
  lastName: string | null;
  currentStreak: number;
  /** Duels started (independent of every other stat). Absent from older Workers. */
  duelsPlayed?: number;
  /** Duels finished in sole first place. Absent from older Workers. */
  duelsWon?: number;
}

/** GET /api/me/stats. */
export interface UserStat {
  statistics: UserStatistic;
  /** Global rank. Exact up to `RANK_CAP`; `RANK_CAP + 1` means "below the cap" (show with `formatRank`). */
  rank: number;
}

/** Row of GET /api/me/achievements. */
export interface UnlockedAchievement {
  id: string;
  unlockedAt: number;
}

// ---------------------------------------------------------------------------
// Admin (web only; not part of the mobile contract)
// ---------------------------------------------------------------------------

/** A player's latest saved run (signed-in players keep one `game_sessions` row). */
export interface AdminRun {
  status: GameStatus;
  round: number;
  score: number;
  lives: number;
  /** The movie of the run's current (or final) round. */
  title: string;
}

/** A player as the admin dashboard sees them. */
export interface AdminPlayer {
  username: string;
  firstName: string | null;
  lastName: string | null;
  role: 'user' | 'admin';
  createdAt: number;
  /** Latest game activity (round start or result), or null if they never played. */
  lastPlayedAt: number | null;
  highscore: number;
  gamesPlayed: number;
  roundsWon: number;
  currentStreak: number;
  bestStreak: number;
  achievements: number;
  duelsPlayed: number;
  /** Sole first places. */
  duelsWon: number;
  run: AdminRun | null;
}

/** A finished duel from the duel log, players in final standings order. */
export interface AdminDuel {
  endedAt: number;
  rounds: number;
  /** No sole winner: first place was shared. */
  shared: boolean;
  /** `username` is null when the account was deleted since. */
  players: { username: string | null; score: number; rank: number; left: boolean; winner: boolean }[];
}

/** Count for one local calendar day; `day` = floor((utcMs - tzOffsetMs) / 86_400_000). */
export interface AdminDayCount {
  day: number;
  count: number;
}

/** GET /api/admin/overview?tz=<Date#getTimezoneOffset()>. */
export interface AdminOverview {
  generatedAt: number;
  /** The `tz` the day buckets were computed with (minutes, as `Date#getTimezoneOffset()`). */
  tzOffsetMinutes: number;
  totals: {
    users: number;
    new24h: number;
    new7d: number;
    new30d: number;
    /** Played in the last 15 minutes. */
    online: number;
    active24h: number;
    active7d: number;
    active30d: number;
    /** Players with any recorded game activity (`lastPlayedAt` set). */
    seen: number;
    /** Players with at least one game. */
    played: number;
    wonARound: number;
    played10: number;
    played50: number;
    gamesPlayed: number;
    roundsWon: number;
    achievementUnlocks: number;
    playersWithAchievements: number;
    topHighscore: number;
    topStreak: number;
    /** Mean highscore of players with at least one game. */
    avgHighscore: number;
    /** Players with at least one duel (from the per-player counters, so including duels before the log). */
    duellers: number;
  };
  /**
   * From the duel log, which starts with migration 0009 (earlier duels are only in the counters).
   * Counts cover the chart's 30 days, so a dashboard load never reads the whole log.
   */
  duels: {
    last30d: number;
    last24h: number;
    last7d: number;
    /** Mean players per duel in the last 30 days (0 without duels). */
    avgPlayers: number;
    /** Duels of the last 30 days that ended in a shared first place. */
    sharedFirst: number;
    /** The oldest logged duel, or null. */
    since: number | null;
  };
  /** Last 30 days, days with no duels omitted. */
  duelsByDay: AdminDayCount[];
  /** The 5 latest duels, newest first. */
  recentDuels: AdminDuel[];
  /** Most duels played. */
  topDuellers: AdminPlayer[];
  /** Last 30 days, days with no signups omitted. */
  signupsByDay: AdminDayCount[];
  recentPlayers: AdminPlayer[];
  newestPlayers: AdminPlayer[];
  topByGames: AdminPlayer[];
  topByStreak: AdminPlayer[];
  /** As of the last catalogue import (`countedAt`; null before the first one since migration 0010). */
  catalogue: { total: number; active: number; missingYear: number; missingGenres: number; countedAt: number | null };
  /** Movies that most often ended players' latest runs. */
  runEnders: { title: string; count: number }[];
}

export type AdminPlayerSort = 'recent' | 'highscore' | 'games' | 'duels' | 'joined';

/** GET /api/admin/users?q=&sort=&offset=. */
export interface AdminPlayerPage {
  players: AdminPlayer[];
  hasMore: boolean;
}
