import { useEffect, useState } from 'react';
import { usernameProblem } from '@hangman/shared';

import { api } from '@/services/api';

export type UsernameCheckState =
  | { kind: 'empty' }
  | { kind: 'invalid'; reason: 'INVALID_FORMAT' | 'RESERVED' }
  | { kind: 'checking' }
  | { kind: 'available' }
  | { kind: 'taken' }
  /** The availability check failed (offline...): let the server decide on submit. */
  | { kind: 'unknown' };

const DEBOUNCE_MS = 300;

/**
 * Format and reserved names are checked locally (shared rules, same as the Worker), then
 * availability with a debounced GET /api/users/check-username. Stale responses are ignored.
 */
export function useUsernameCheck(username: string): UsernameCheckState {
  const problem = username ? usernameProblem(username) : null;
  const [remote, setRemote] = useState<{ for: string; state: UsernameCheckState } | null>(null);

  useEffect(() => {
    if (!username || problem) return;
    let stale = false;
    const timer = setTimeout(() => {
      api
        .checkUsername(username)
        .then((res) => {
          const state: UsernameCheckState = res.available
            ? { kind: 'available' }
            : res.reason === 'TAKEN'
              ? { kind: 'taken' }
              : { kind: 'invalid', reason: res.reason ?? 'INVALID_FORMAT' };
          if (!stale) setRemote({ for: username, state });
        })
        .catch(() => {
          if (!stale) setRemote({ for: username, state: { kind: 'unknown' } });
        });
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [username, problem]);

  if (!username) return { kind: 'empty' };
  if (problem) return { kind: 'invalid', reason: problem };
  return remote?.for === username ? remote.state : { kind: 'checking' };
}
