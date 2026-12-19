import { Injectable, inject } from '@angular/core';
import { duelErrorMessage } from '@hangman/shared';
import { ToastService } from './toast.service';

const FIREBASE_ERRORS: Record<string, string> = {
  'auth/user-mismatch': 'Please confirm with the same Google account you are signed in with.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/popup-blocked': 'The sign-in popup was blocked by your browser.',
  'auth/operation-not-allowed': 'This sign-in method is not enabled.',
  'auth/unauthorized-domain': 'This domain is not authorised for sign-in.',
};

/** User-initiated cancellations: no error toast. */
const SILENT_ERRORS = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);

/** Every user-facing message the app raises, in one place. */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly toast = inject(ToastService);

  loginSucceeded() {
    this.toast.success('Signed in successfully');
  }

  signedOut() {
    this.toast.info('You are signed out');
  }

  accountDeleted() {
    this.toast.success('Your account and data have been deleted');
  }

  /** Maps Firebase auth error codes to friendly messages. */
  authError(err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (SILENT_ERRORS.has(code)) return;
    this.toast.error(FIREBASE_ERRORS[code] ?? 'Something went wrong');
  }

  usernameTaken() {
    this.toast.warning('That username was just taken. Please choose another one.');
  }

  profileSaved(username: string) {
    this.toast.success(`Welcome, ${username}!`);
  }

  chooseUsernameFirst() {
    this.toast.info('Choose a username to finish setting up your account');
  }

  chooseUsernameToPlay() {
    this.toast.info('Choose a username to start playing');
  }

  signInToViewStats() {
    this.toast.info('Sign in to view your stats');
  }

  // ---- duels ----------------------------------------------------------------
  duelLinkCopied() {
    this.toast.success('Invite link copied');
  }

  duelCreateFailed() {
    this.toast.error('Could not create a room. Please try again.');
  }

  invalidRoomCode() {
    this.toast.warning('Room codes are 6 letters and digits, like K7QX2M');
  }

  /** A command the room refused (e.g. starting alone). */
  duelError(code: string) {
    this.toast.warning(duelErrorMessage(code));
  }

  gameError() {
    this.toast.error('Could not reach the game server. Please try again.');
  }

  sessionReplaced() {
    this.toast.warning('This game was replaced by a newer one (another tab?).');
  }

  leaderboardError() {
    this.toast.error('Could not load the leaderboard');
  }

  statsError() {
    this.toast.error('Could not load your stats');
  }

  adminSuccess(message: string) {
    this.toast.success(message);
  }

  adminError(message = 'Something went wrong') {
    this.toast.error(message);
  }
}
