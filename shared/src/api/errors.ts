/** Every `error` code the Worker returns in a JSON error body (`{ error, ...extra }`). */
export type ApiErrorCode =
  // auth
  | 'UNAUTHORIZED'
  | 'INVALID_TOKEN'
  | 'FORBIDDEN'
  // profile
  | 'PROFILE_REQUIRED'
  | 'PROFILE_EXISTS'
  | 'INVALID_USERNAME'
  | 'USERNAME_TAKEN'
  // gameplay
  | 'INVALID_KEY'
  | 'INVALID_STATE'
  | 'MISSING_STATE'
  | 'MISSING_SESSION'
  | 'NO_SESSION'
  | 'SESSION_MISMATCH'
  | 'ROUND_NOT_ACTIVE'
  | 'ROUND_NOT_WON'
  | 'TOO_EARLY'
  | 'NO_MOVIES'
  // realtime (WebSocket)
  | 'INVALID_TICKET'
  | 'INVALID_MESSAGE'
  // duels
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_LOCKED'
  | 'NOT_HOST'
  | 'NOT_ENOUGH_PLAYERS'
  | 'INVALID_ROUNDS'
  // admin
  | 'USER_NOT_FOUND'
  | 'CANNOT_DELETE_SELF'
  // generic
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

/** Shape of every error response body. Some codes carry extra fields (e.g. `reason`, `status`). */
export interface ApiErrorBody {
  error: ApiErrorCode;
  [extra: string]: unknown;
}
