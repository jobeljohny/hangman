import type { ApiErrorCode } from './errors';
import type { GuessOutcome } from './types';

/**
 * Duel mode: 2–5 signed-in players in a private room play the same movies at the same time.
 * Served by one `DuelRoom` Durable Object per room code over a hibernatable WebSocket
 * (`GET /api/duels/CODE/ws?ticket=…`, ticket from `POST /api/games/ticket`).
 *
 * Installed mobile apps lag behind deploys: only ever ADD optional fields or message types, and
 * bump `DUEL_PROTOCOL_VERSION` for anything a v1 client could not handle.
 */
export const DUEL_PROTOCOL_VERSION = 1;

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** Round counts the host can choose from. */
export const DUEL_ROUND_OPTIONS = [3, 5] as const;
export type DuelRounds = (typeof DUEL_ROUND_OPTIONS)[number];
export const DEFAULT_DUEL_ROUNDS: DuelRounds = 3;

export const MIN_DUEL_PLAYERS = 2;
export const MAX_DUEL_PLAYERS = 5;

/** Server-timed phases between rounds (clients only display `phaseEndsAt`). */
export const DUEL_SPLASH_MS = 4_000;
export const DUEL_REVEAL_MS = 6_000;
export const DUEL_STANDINGS_MS = 6_000;
/** A room with no activity (lobby or final screen) for this long deletes itself. */
export const DUEL_IDLE_EXPIRY_MS = 10 * 60_000;

export function isDuelRounds(value: unknown): value is DuelRounds {
  return (DUEL_ROUND_OPTIONS as readonly unknown[]).includes(value);
}

// ---------------------------------------------------------------------------
// Room codes and share links
// ---------------------------------------------------------------------------

export const ROOM_CODE_LENGTH = 6;
/** Upper case letters and digits without look-alikes (no 0/O, 1/I). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const ROOM_CODE_REGEX = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

export function isRoomCode(value: unknown): value is string {
  return typeof value === 'string' && ROOM_CODE_REGEX.test(value);
}

/**
 * Normalises what a player typed or pasted: trims, upper-cases, drops spaces and dashes, and
 * accepts a full share link. Returns null when the result is not a valid code.
 */
export function normalizeRoomCode(input: string): string | null {
  const fromLink = /\/duel\/([^/?#\s]+)/i.exec(input)?.[1];
  const code = (fromLink ?? input).replace(/[\s-]/g, '').toUpperCase();
  return isRoomCode(code) ? code : null;
}

/** Random room code. `random` returns a uniform integer in [0, n); defaults to `Math.random`. */
export function randomRoomCode(random: (n: number) => number = (n) => Math.floor(Math.random() * n)): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[random(ROOM_CODE_ALPHABET.length)];
  return code;
}

/** Web route of a room, relative to the site origin. */
export function duelPath(code: string): string {
  return `/duel/${code}`;
}

/** Link players share to invite others (opens the Android app when installed, else the web page). */
export function duelShareUrl(siteUrl: string, code: string): string {
  return `${siteUrl.replace(/\/$/, '')}${duelPath(code)}`;
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

/** Body of `POST /api/duels`. The creator becomes the host. */
export interface CreateDuelBody {
  rounds: DuelRounds;
}

/** Response of `POST /api/duels`. Connect to the room's WebSocket next. */
export interface CreatedDuel {
  code: string;
}

// ---------------------------------------------------------------------------
// Room state
// ---------------------------------------------------------------------------

export type DuelPhase = 'lobby' | 'splash' | 'playing' | 'reveal' | 'standings' | 'final';

/**
 * A player's state in the current phase. `waiting`: in the lobby or between rounds. `left`: pressed
 * Leave or never came back. A player who left stays listed but can't win.
 */
export type DuelPlayerStatus = 'waiting' | 'playing' | 'solved' | 'failed' | 'left';

export interface DuelPlayer {
  uid: string;
  username: string;
  /** Global leaderboard rank, or null when unranked (no highscore yet). Capped like `UserStat.rank`. */
  rank: number | null;
  /** Total rounds won in solo play: the title is `tierFor(roundsWon)`. */
  roundsWon: number;
  status: DuelPlayerStatus;
  /** Has an open socket. Disconnected players are shown greyed out. */
  connected: boolean;
  /** Total duel points so far. */
  score: number;
}

/** My own board in the current round. The title is never included before the round ends. */
export interface DuelBoard {
  round: number;
  /** Masked title: '_' unguessed, '/' for spaces. */
  template: string;
  revealedKey: string;
  guessedKeys: string[];
  wrongKeys: string[];
  hasDigit: boolean;
  lives: number;
  maxLives: number;
  /** `playing` until I solve it, run out of lives, or the round ends. */
  status: Extract<DuelPlayerStatus, 'playing' | 'solved' | 'failed'>;
  /** Points this round earned me (0 until solved). */
  points: number;
  year?: number;
  genres?: string[];
  /** `board` replies only: the result of the guess this answers. */
  outcome?: GuessOutcome;
  key?: string;
}

export interface DuelStanding {
  uid: string;
  score: number;
  /** Competition ranking: tied scores share a rank (1, 1, 3). */
  rank: number;
  /** Rank before the last round, or null before the first one. */
  prevRank: number | null;
  left: boolean;
}

/** End of a round: the answer, who solved it (fastest first) and what everyone earned. */
export interface DuelReveal {
  round: number;
  title: string;
  year?: number;
  solvers: string[];
  points: Record<string, number>;
  standings: DuelStanding[];
}

export interface DuelResult {
  standings: DuelStanding[];
  /** Sole first place, or null on a shared first place (which counts as nobody's win). */
  winnerUid: string | null;
  /** Several players finished first with the same score. */
  shared: boolean;
}

export interface DuelRoom {
  code: string;
  phase: DuelPhase;
  /** Server time when the current phase ends (null in `lobby` and `final`). */
  phaseEndsAt: number | null;
  /** Server clock when this snapshot was sent, to correct the client's clock offset. */
  serverNow: number;
  hostUid: string;
  rounds: DuelRounds;
  /** Current round, 1-based (0 in the lobby). */
  round: number;
  /** In join order. */
  players: DuelPlayer[];
  /** My board during `playing` (and the finished board during `reveal`). */
  board: DuelBoard | null;
  /** During `reveal` and `standings`. */
  reveal: DuelReveal | null;
  /** During `final`. */
  result: DuelResult | null;
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

export type DuelClientMessage =
  /** First frame after open. The server answers with `room` (joining the room if needed) or `error`. */
  | { t: 'hello'; v: number }
  /** Host, lobby only. */
  | { t: 'config'; rounds: DuelRounds }
  /** Host, lobby only, needs `MIN_DUEL_PLAYERS` connected players. */
  | { t: 'start' }
  | { t: 'guess'; key: string }
  /** Leave for good (counts as played, not won). The server closes with `DUEL_CLOSE.LEFT`. */
  | { t: 'leave' }
  /** Host, `final` only: back to the lobby with the same players. */
  | { t: 'rematch' };

export type DuelServerMessage =
  /** Full snapshot: after `hello`, on every phase change and on lobby changes. */
  | { t: 'room'; room: DuelRoom }
  /** My board after a guess. */
  | { t: 'board'; board: DuelBoard }
  /** Another player's status or connection changed. */
  | { t: 'peer'; uid: string; status: DuelPlayerStatus; connected: boolean }
  | { t: 'error'; code: ApiErrorCode };

/** Close codes specific to duels (the generic ones are in `WS_CLOSE`). */
export const DUEL_CLOSE = {
  /** The player left the room: do not reconnect. */
  LEFT: 4010,
  /** The room expired or doesn't exist: do not reconnect. */
  ROOM_CLOSED: 4404,
} as const;
