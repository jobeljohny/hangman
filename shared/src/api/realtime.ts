import type { ApiErrorCode } from './errors';
import type { GameView } from './types';

/**
 * WebSocket protocol for signed-in play (`GET /api/games/ws?ticket=…`), served by the player's
 * Durable Object. See docs/realtime/PLAN.md §7. JSON text frames, except the raw `ping`/`pong`
 * keep-alive which the server answers without waking the object.
 *
 * Installed mobile apps lag behind deploys: only ever ADD optional fields or message types, and
 * bump `REALTIME_PROTOCOL_VERSION` for anything a v1 client could not handle.
 */
export const REALTIME_PROTOCOL_VERSION = 1;

/** Raw keep-alive frames (answered by the edge, not the Durable Object). */
export const WS_PING = 'ping';
export const WS_PONG = 'pong';

/** Recommended keep-alive interval: Cloudflare closes sockets idle for ~100 s. */
export const WS_PING_INTERVAL_MS = 30_000;

/** Response of `POST /api/games/ticket`: a short-lived, single-purpose WebSocket credential. */
export interface GameTicket {
  ticket: string;
  /** Seconds until the ticket expires (connect promptly). */
  expiresIn: number;
}

export type ClientMessage =
  /**
   * First frame after open. The server answers with `view` (current run) or `idle`. On the guest
   * socket, `token` is the run's latest `stateToken` (absent before the first `start`).
   */
  | { t: 'hello'; v: number; token?: string }
  | { t: 'start'; rid?: string }
  /** May be sent without waiting for earlier replies: the server processes frames in order. */
  | { t: 'guess'; key: string; rid?: string }
  | { t: 'timeout'; rid?: string }
  | { t: 'next'; rid?: string };

export type ServerMessage =
  /** Any state change: guess result (`view.outcome`/`view.key`), round start, server timeout, snapshot. */
  | { t: 'view'; view: GameView; rid?: string }
  /** Unlocked by the round that just ended; pushed after the result is recorded. */
  | { t: 'achievements'; ids: string[] }
  /** Reply to `hello` when the player has no run yet. */
  | { t: 'idle' }
  | { t: 'error'; code: ApiErrorCode; rid?: string; view?: GameView; retryAfterMs?: number };

/** Close codes the server uses (4xxx = application defined). */
export const WS_CLOSE = {
  /** Another connection (or another device starting a run) took over: do not reconnect. */
  REPLACED: 4001,
  /** The account was deleted: do not reconnect. */
  DELETED: 4003,
  /** Too many frames: reconnect with backoff. */
  RATE_LIMITED: 4008,
  /** Guest socket: the server no longer holds the run. Reconnect; `hello` brings it back from the token. */
  STATE_LOST: 4009,
  /** Unsupported protocol version: fall back to HTTP. */
  UNSUPPORTED: 4400,
} as const;
