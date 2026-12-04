import {
  GoogleAuthProvider,
  deleteUser,
  getAuth,
  getIdToken,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithCredential,
  signOut as firebaseSignOut,
  type User,
} from '@react-native-firebase/auth';

import GoogleCredential from '@modules/google-credential';

import { ENV } from '@/config/env';

/**
 * Native Firebase Auth + Google account picker (Credential Manager). The Firebase user is the same
 * one the web app gets for that Google account, so the Worker sees the same uid.
 * Firebase persists the session natively; nothing auth-related is stored by the app.
 */

export type { User };

const auth = () => getAuth();

/** Google ID token from the account picker, as a Firebase credential. Throws `{ code: 'CANCELED' }` on dismiss. */
async function googleCredential() {
  const { idToken } = await GoogleCredential.signInAsync(ENV.googleWebClientId);
  return GoogleAuthProvider.credential(idToken);
}

export function onUserChanged(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth(), callback);
}

/** Current user's ID token (refreshed by the SDK when needed), or null for guests. */
export async function currentIdToken(): Promise<string | null> {
  const user = auth().currentUser;
  return user ? getIdToken(user) : null;
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithCredential(auth(), await googleCredential());
}

/** Firebase requires a recent sign-in before deleting an account. Fails with `auth/user-mismatch` for another account. */
export async function reauthenticate(): Promise<void> {
  const user = auth().currentUser;
  if (!user) throw new Error('NOT_SIGNED_IN');
  await reauthenticateWithCredential(user, await googleCredential());
}

/** Deletes the Firebase identity (email, name, photo); also signs out. */
export async function deleteCurrentUser(): Promise<void> {
  const user = auth().currentUser;
  if (user) await deleteUser(user);
  await GoogleCredential.signOutAsync().catch(() => undefined);
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth());
  // Forget the chosen account so the next sign-in offers the picker again.
  await GoogleCredential.signOutAsync().catch(() => undefined);
}

/** The account picker was dismissed: not an error worth reporting. */
export function isCanceled(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'CANCELED';
}
