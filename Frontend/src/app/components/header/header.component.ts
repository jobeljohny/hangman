import { LucideChartNoAxesColumn, LucideHouse, LucideMenu, LucideShieldUser, LucideTrophy, LucideUser } from '@lucide/angular';
import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthDialogService } from '../../services/auth-dialog.service';
import { AuthService } from '../../services/auth.service';
import { HeaderOptionsDialogComponent } from '../header-options-dialog/header-options-dialog.component';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  imports: [LucideChartNoAxesColumn, LucideHouse, LucideMenu, LucideShieldUser, LucideTrophy, LucideUser, RouterLink, RouterLinkActive],
})
export class HeaderComponent {
  private readonly dialog = inject(MatDialog);
  private readonly auth = inject(AuthService);
  private readonly authDialogs = inject(AuthDialogService);

  /** Signed in with Firebase (profile may still be pending). */
  protected readonly isLoggedIn = this.auth.isSignedIn;
  protected readonly username = this.auth.username;
  protected readonly role = this.auth.role;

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
