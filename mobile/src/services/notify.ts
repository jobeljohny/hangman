import { ToastAndroid } from 'react-native';

/** Firebase error codes worth explaining; anything else shows a generic message. Mirrors the web app. */
const FIREBASE_ERRORS: Record<string, string> = {
  'auth/user-mismatch': 'Please confirm with the same Google account you are signed in with.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
};

const show = (message: string) => ToastAndroid.show(message, ToastAndroid.SHORT);

/** Short, non-blocking status messages (Android system toast), worded like the web app's NotificationService. */
export const notify = {
  signedIn: () => show('Signed in successfully'),
  signedOut: () => show('You are signed out'),
  accountDeleted: () => show('Your account and data have been deleted'),
  profileSaved: (username: string) => show(`Welcome, ${username}!`),
  usernameTaken: () => show('That username was just taken. Please choose another one.'),
  serverError: () => show('Could not reach the game server. Please try again.'),
  authError: (err: unknown) => {
    const code = (err as { code?: string } | null)?.code ?? '';
    show(FIREBASE_ERRORS[code] ?? 'Something went wrong');
  },
};
