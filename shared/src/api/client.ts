import type { CreateDuelBody, CreatedDuel } from './duel';
import type { ApiErrorCode } from './errors';
import type { GameTicket } from './realtime';
import { API_ROUTES } from './routes';
import type {
  CreateProfileBody,
  GameRef,
  GameView,
  LeaderboardEntry,
  Profile,
  UnlockedAchievement,
  UserStat,
  UsernameCheck,
} from './types';

/**
 * Framework-agnostic client for the Worker API, used by the mobile app. The web app keeps Angular's
 * HttpClient (interceptors, testing utilities) and shares only the types and `API_ROUTES`.
 *
 * Typed against a minimal fetch shape instead of the DOM lib so it runs in every runtime.
 */

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<FetchResponseLike>;

export interface ApiClientOptions {
  /** Absolute base URL ending with `/api/`, e.g. `https://hangmanonline.in/api/`. */
  baseUrl: string;
  /** Returns the current Firebase ID token, or null/undefined for guests. Called before every authed request. */
  getToken?: () => Promise<string | null | undefined>;
  /** Defaults to the global `fetch`. */
  fetch?: FetchLike;
}

/** A non-2xx response (or a network failure, with status 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** The `error` code from the response body, when there is one. */
    readonly code: ApiErrorCode | undefined,
    /** The parsed response body (may carry extra fields such as `reason` or `status`). */
    readonly body: unknown,
  ) {
    super(code ?? `HTTP ${status}`);
    this.name = 'ApiError';
  }
}

type Method = 'GET' | 'POST' | 'DELETE';

export function createApiClient(options: ApiClientOptions) {
  const doFetch: FetchLike =
    options.fetch ?? ((url, init) => (globalThis as unknown as { fetch: FetchLike }).fetch(url, init));
  const base = options.baseUrl.endsWith('/') ? options.baseUrl : `${options.baseUrl}/`;

  async function request<T>(method: Method, path: string, body?: unknown, auth = true): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (auth && options.getToken) {
      const token = await options.getToken();
      if (token) headers['authorization'] = `Bearer ${token}`;
    }

    let res: FetchResponseLike;
    try {
      res = await doFetch(base + path, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch (err) {
      throw new ApiError(0, undefined, err);
    }

    const text = await res.text();
    let parsed: unknown = undefined;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    if (!res.ok) {
      const code =
        parsed && typeof parsed === 'object' && typeof (parsed as { error?: unknown }).error === 'string'
          ? ((parsed as { error: string }).error as ApiErrorCode)
          : undefined;
      throw new ApiError(res.status, code, parsed);
    }
    return parsed as T;
  }

  return {
    // ---- gameplay (server-driven) ----
    startGame: () => request<GameView>('POST', API_ROUTES.gamesStart, {}),
    submitGuess: (ref: GameRef, key: string) => request<GameView>('POST', API_ROUTES.gamesGuess, { ...ref, key }),
    reportTimeout: (ref: GameRef) => request<GameView>('POST', API_ROUTES.gamesTimeout, ref),
    nextRound: (ref: GameRef) => request<GameView>('POST', API_ROUTES.gamesNext, ref),
    /** Signed-in only: a short-lived credential for the game WebSocket (see `gameSocketUrl`). */
    getGameTicket: () => request<GameTicket>('POST', API_ROUTES.gamesTicket, {}),

    // ---- duels (signed-in) ----
    /** Creates a room with the caller as host. Then connect with `duelSocketUrl` (same ticket as the game). */
    createDuel: (body: CreateDuelBody) => request<CreatedDuel>('POST', API_ROUTES.duels, body),

    // ---- stats ----
    getLeaderboard: () => request<LeaderboardEntry[]>('GET', API_ROUTES.leaderboard),
    getMyStats: () => request<UserStat>('GET', API_ROUTES.myStats),
    getMyAchievements: () => request<UnlockedAchievement[]>('GET', API_ROUTES.myAchievements),

    // ---- profile ----
    getMe: () => request<Profile>('GET', API_ROUTES.me),
    /** Erases the signed-in user's profile and all gameplay data. */
    deleteMe: () => request<{ deleted: boolean }>('DELETE', API_ROUTES.me),
    createProfile: (body: CreateProfileBody) => request<Profile>('POST', API_ROUTES.profile, body),
    checkUsername: (username: string) =>
      request<UsernameCheck>(
        'GET',
        `${API_ROUTES.checkUsername}?username=${encodeURIComponent(username)}`,
        undefined,
        false,
      ),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * The game WebSocket URL for a ticket, from the API base URL (`https://host/api/` →
 * `wss://host/api/games/ws?ticket=…`; `http` → `ws` for local development).
 */
export function gameSocketUrl(baseUrl: string, ticket: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base.replace(/^http/, 'ws')}${API_ROUTES.gamesWs}?ticket=${encodeURIComponent(ticket)}`;
}

/** The guest game WebSocket URL (`https://host/api/` → `wss://host/api/games/guest-ws`). */
export function guestSocketUrl(baseUrl: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base.replace(/^http/, 'ws')}${API_ROUTES.gamesGuestWs}`;
}

/** WebSocket URL of a duel room (`GET /api/duels/CODE/ws?ticket=…`). */
export function duelSocketUrl(baseUrl: string, code: string, ticket: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base.replace(/^http/, 'ws')}${API_ROUTES.duels}/${encodeURIComponent(code)}/ws?ticket=${encodeURIComponent(ticket)}`;
}
