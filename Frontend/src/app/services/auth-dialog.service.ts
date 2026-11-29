import { Injectable, inject } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LoginSignupComponent } from '../components/login-signup/login-signup.component';
import { UsernameOnboardingComponent } from '../components/username-onboarding/username-onboarding.component';

/** Opens the auth dialogs. Kept separate from AuthService to avoid service <-> component import cycles. */
@Injectable({ providedIn: 'root' })
export class AuthDialogService {
  private dialog = inject(MatDialog);

  private loginRef?: MatDialogRef<LoginSignupComponent>;
  private onboardingRef?: MatDialogRef<UsernameOnboardingComponent>;

  openLogin() {
    if (this.loginRef) return this.loginRef;
    this.loginRef = this.dialog.open(LoginSignupComponent, { width: '450px' });
    this.loginRef.afterClosed().subscribe(() => (this.loginRef = undefined));
    return this.loginRef;
  }

  closeLogin() {
    this.loginRef?.close();
  }

  /** Cannot be dismissed: the user must save a username or sign out. */
  openOnboarding() {
    if (this.onboardingRef) return this.onboardingRef;
    this.closeLogin();
    this.onboardingRef = this.dialog.open(UsernameOnboardingComponent, { width: '450px', disableClose: true });
    this.onboardingRef.afterClosed().subscribe(() => (this.onboardingRef = undefined));
    return this.onboardingRef;
  }

  closeOnboarding() {
    this.onboardingRef?.close();
  }
}
