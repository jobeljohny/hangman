import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Injectable, inject } from '@angular/core';
import { LoginDialogComponent } from './login-dialog/login-dialog.component';
import { UsernameDialogComponent } from './username-dialog/username-dialog.component';

const DIALOG_OPTIONS = {
  panelClass: 'app-dialog-panel',
  backdropClass: 'app-dialog-backdrop',
} as const;

/** Opens the auth dialogs. Kept separate from AuthService to avoid service <-> component import cycles. */
@Injectable({ providedIn: 'root' })
export class AuthDialogService {
  private readonly dialog = inject(Dialog);

  private loginRef?: DialogRef<boolean, LoginDialogComponent>;
  private onboardingRef?: DialogRef<boolean, UsernameDialogComponent>;

  openLogin() {
    if (this.loginRef) return this.loginRef;
    const ref = this.dialog.open<boolean, unknown, LoginDialogComponent>(LoginDialogComponent, DIALOG_OPTIONS);
    this.loginRef = ref;
    ref.closed.subscribe(() => (this.loginRef = undefined));
    return ref;
  }

  closeLogin() {
    this.loginRef?.close();
  }

  /** Cannot be dismissed: the user must save a username or sign out. */
  openOnboarding() {
    if (this.onboardingRef) return this.onboardingRef;
    this.closeLogin();
    const ref = this.dialog.open<boolean, unknown, UsernameDialogComponent>(UsernameDialogComponent, {
      ...DIALOG_OPTIONS,
      disableClose: true,
    });
    this.onboardingRef = ref;
    ref.closed.subscribe(() => (this.onboardingRef = undefined));
    return ref;
  }

  closeOnboarding() {
    this.onboardingRef?.close();
  }
}
