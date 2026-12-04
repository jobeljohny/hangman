/**
 * Endpoint paths, relative to the API base URL (which ends with `/api/`).
 * The Worker mounts each of these under `/api/`.
 */
export const API_ROUTES = {
  gamesStart: 'games/start',
  gamesGuess: 'games/guess',
  gamesTimeout: 'games/timeout',
  gamesNext: 'games/next',
  leaderboard: 'leaderboard',
  checkUsername: 'users/check-username',
  me: 'me',
  myStats: 'me/stats',
  myAchievements: 'me/achievements',
  profile: 'profile',
} as const;

export type ApiRoute = (typeof API_ROUTES)[keyof typeof API_ROUTES];
