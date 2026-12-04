import { ApiError, type Profile } from '@hangman/shared';
import { create } from 'zustand';

import { api } from '@/services/api';
import * as firebase from '@/services/firebase-auth';
import { notify } from '@/services/notify';
import { queryClient, queryKeys } from '@/services/query-client';

/**
 * - loading:        restoring the Firebase session / looking up the profile (app start)
 * - guest:          not signed in. Can play; runs aren't saved.
 * - needsUsername:  signed in with Google but no profile yet (first sign-in). Must pick a username to play.
 * - signedIn:       signed in with a profile. The only state in which runs are saved.
 * - profileError:   signed in, but the profile lookup failed (offline / server error). Retryable.
 */
export type AuthStatus = 'loading' | 'guest' | 'needsUsername' | 'signedIn' | 'profileError';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export class UsernameTakenError extends Error {}

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  profile: Profile | null;
  /** Subscribes to Firebase once (idempotent). Called from the root layout. */
  init: () => void;
  signIn: () => Promise<void>;
  completeProfile: (username: string, firstName: string, lastName: string) => Promise<void>;
  retryProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

let unsubscribe: (() => void) | undefined;

const toAuthUser = (u: firebase.User): AuthUser => ({ uid: u.uid, email: u.email, displayName: u.displayName });

/** Splits the Google display name to pre-fill the username form. */
export function suggestedNames(user: AuthUser | null) {
  const parts = (user?.displayName ?? '').trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') };
}

export const useAuth = create<AuthState>()((set, get) => {
  /** Looks up the D1 profile for `user`; ignores the result if the user changed meanwhile. */
  async function loadProfile(user: AuthUser) {
    try {
      const profile = await api.getMe();
      if (get().user?.uid !== user.uid) return;
      set({ status: 'signedIn', profile });
    } catch (err) {
      if (get().user?.uid !== user.uid) return;
      if (err instanceof ApiError && err.status === 404) set({ status: 'needsUsername', profile: null });
      else set({ status: 'profileError', profile: null });
    }
  }

  function clearUserData() {
    queryClient.removeQueries({ queryKey: queryKeys.me });
  }

  return {
    status: 'loading',
    user: null,
    profile: null,

    init: () => {
      unsubscribe ??= firebase.onUserChanged((fbUser) => {
        if (!fbUser) {
          clearUserData();
          set({ status: 'guest', user: null, profile: null });
          return;
        }
        const user = toAuthUser(fbUser);
        if (get().user?.uid === user.uid && get().status !== 'loading') return; // token refresh etc.
        set({ status: 'loading', user, profile: null });
        void loadProfile(user);
      });
    },

    signIn: async () => {
      try {
        await firebase.signInWithGoogle();
        // onUserChanged takes it from here (profile lookup → signedIn / needsUsername).
        notify.signedIn();
      } catch (err) {
        if (!firebase.isCanceled(err)) notify.authError(err);
      }
    },

    completeProfile: async (username, firstName, lastName) => {
      const user = get().user;
      if (!user) throw new Error('NOT_SIGNED_IN');
      try {
        const profile = await api.createProfile({ username, firstName, lastName });
        set({ status: 'signedIn', profile });
        notify.profileSaved(profile.username);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'PROFILE_EXISTS') return loadProfile(user);
        if (err instanceof ApiError && err.status === 409) throw new UsernameTakenError('TAKEN');
        throw err;
      }
    },

    retryProfile: async () => {
      const user = get().user;
      if (!user) return;
      set({ status: 'loading' });
      await loadProfile(user);
    },

    signOut: async () => {
      await firebase.signOut();
      notify.signedOut();
    },

    /**
     * Permanently deletes the account: re-authenticates (Firebase requires a recent sign-in), erases
     * the profile and stats on the server, then removes the Firebase identity. Same order as the web.
     */
    deleteAccount: async () => {
      try {
        await firebase.reauthenticate();
      } catch (err) {
        if (!firebase.isCanceled(err)) notify.authError(err);
        return;
      }
      try {
        await api.deleteMe();
        await firebase.deleteCurrentUser();
        clearUserData();
        notify.accountDeleted();
      } catch (err) {
        if (err instanceof ApiError) notify.serverError();
        else notify.authError(err);
      }
    },
  };
});

/** A game may start: guests, or signed-in users who have a username. */
export const canPlay = (status: AuthStatus) => status === 'guest' || status === 'signedIn';
