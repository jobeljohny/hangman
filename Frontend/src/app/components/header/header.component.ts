import { Component } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { AuthDialogService } from 'src/app/services/auth-dialog.service';
import { AuthService } from 'src/app/services/auth.service';
import { HeaderOptionsDialogComponent } from '../header-options-dialog/header-options-dialog.component';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
})
export class HeaderComponent {
  constructor(
    private dialog: MatDialog,
    private auth: AuthService,
    private authDialogs: AuthDialogService,
  ) {}

  /** Signed in with Firebase (profile may still be pending). */
  get isLoggedIn() {
    return this.auth.isSignedIn;
  }

  get username() {
    return this.auth.username;
  }

  get Role() {
    return this.auth.role;
  }

  login() {
    this.authDialogs.openLogin();
  }

  chooseUsername() {
    this.authDialogs.openOnboarding();
  }

  openHeaderOptions() {
    this.dialog.open(HeaderOptionsDialogComponent, {
      width: '100%',
      backdropClass: 'headerOptionBackdrop',
    });
  }

  signOut() {
    void this.auth.logout();
  }
}
