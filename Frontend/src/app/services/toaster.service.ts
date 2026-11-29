import { Injectable, inject } from '@angular/core';
import { ToastService } from './toast.service';

const FIREBASE_ERRORS: Record<string, string> = {
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/popup-blocked': 'The sign-in popup was blocked by your browser.',
  'auth/operation-not-allowed': 'This sign-in method is not enabled.',
  'auth/unauthorized-domain': 'This domain is not authorised for sign-in.',
};
/** User-initiated cancellations: no error toast. */
const SILENT_ERRORS = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);

@Injectable({
  providedIn: 'root',
})
export class ToasterService {
  private toast = inject(ToastService);


  LoginToastSuccess() {
    this.toast.success('Succesfully logged in');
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

  signInToViewStats() {
    this.toast.info('Sign in to view your stats');
  }

  chooseUsernameToPlay() {
    this.toast.info('Choose a username to start playing');
  }

  notLoggedIn() {
    this.toast.error('You are not Logged In');
  }

  signedOut() {
    this.toast.info('You are signed out');
  }

  gameError() {
    this.toast.error('Could not reach the game server. Please try again.');
  }

  sessionReplaced() {
    this.toast.warning('This game was replaced by a newer one (another tab?).');
  }

  errorLeaderboard() {
    this.toast.error('error fetching the leaderboard');
  }

  errorUserStat() {
    this.toast.error('error fetching user stats');
  }
}
