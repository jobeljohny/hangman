import type { UsernameProblem } from '../api/types';

/** 3–20 letters, digits or underscores. */
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

/** Compared case-insensitively. */
export const RESERVED_USERNAMES: ReadonlySet<string> = /* @__PURE__ */ new Set([
  'admin', 'administrator', 'root', 'system', 'guest', 'moderator', 'mod', 'support',
  'staff', 'null', 'undefined', 'anonymous', 'hangman', 'api', 'me', 'official',
]);

/** Why a username can't be used (availability aside), or null when it's acceptable. */
export function usernameProblem(username: unknown): UsernameProblem | null {
  if (typeof username !== 'string' || !USERNAME_PATTERN.test(username)) return 'INVALID_FORMAT';
  if (RESERVED_USERNAMES.has(username.toLowerCase())) return 'RESERVED';
  return null;
}
