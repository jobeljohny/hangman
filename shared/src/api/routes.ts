/**
 * Endpoint paths, relative to the API base URL (which ends with `/api/`).
 * The Worker mounts each of these under `/api/`.
 */
export const API_ROUTES = {
  gamesStart: 'games/start',
  gamesGuess: 'games/guess',
  gamesTimeout: 'games/timeout',
  gamesNext: 'games/next',
  /** POST, signed-in: short-lived ticket for the game WebSocket. */
  gamesTicket: 'games/ticket',
  /** GET with `Upgrade: websocket` and `?ticket=`. */
  gamesWs: 'games/ws',
  /** GET with `Upgrade: websocket`, no credentials: a guest run over a socket (`hello` carries its token). */
  gamesGuestWs: 'games/guest-ws',
  /** POST, signed-in: create a duel room (`CreateDuelBody` → `CreatedDuel`). */
  duels: 'duels',
  leaderboard: 'leaderboard',
  checkUsername: 'users/check-username',
  me: 'me',
  myStats: 'me/stats',
  myAchievements: 'me/achievements',
  profile: 'profile',
} as const;

export type ApiRoute = (typeof API_ROUTES)[keyof typeof API_ROUTES];
