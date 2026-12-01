import {
  LucideChartNoAxesColumn,
  LucideCrown,
  LucideDynamicIcon,
  LucideHouse,
  LucideIcon,
  LucideLogIn,
  LucideLogOut,
  LucideMenu,
  LucideMoon,
  LucideShieldUser,
  LucideSun,
  LucideUser,
  LucideX,
} from '@lucide/angular';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { AuthDialogService } from '../../features/auth/auth-dialog.service';
import { LogoComponent } from '../../shared/logo/logo.component';

interface NavItem {
  readonly label: string;
  readonly route: string;
  readonly icon: LucideIcon;
  readonly exact?: boolean;
  readonly adminOnly?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', route: '/', icon: LucideHouse, exact: true },
  { label: 'Leaderboard', route: '/leaderboard', icon: LucideCrown },
  { label: 'Stats', route: '/stats', icon: LucideChartNoAxesColumn },
  { label: 'Admin', route: '/admin', icon: LucideShieldUser, adminOnly: true },
];

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'menuOpen.set(false)' },
  imports: [
    RouterLink,
    RouterLinkActive,
    LogoComponent,
    LucideDynamicIcon,
    LucideLogIn,
    LucideLogOut,
    LucideMenu,
    LucideMoon,
    LucideSun,
    LucideUser,
    LucideX,
  ],
})
export class HeaderComponent {
  private readonly auth = inject(AuthService);
  private readonly authDialogs = inject(AuthDialogService);
  protected readonly themeService = inject(ThemeService);

  /** Signed in with Firebase (the profile may still be pending). */
  protected readonly isSignedIn = this.auth.isSignedIn;
  protected readonly username = this.auth.username;
  protected readonly menuOpen = signal(false);

  protected readonly items = computed(() => NAV_ITEMS.filter((item) => !item.adminOnly || this.auth.role() === 'admin'));

  protected signIn() {
    this.menuOpen.set(false);
    this.authDialogs.openLogin();
  }

  protected chooseUsername() {
    this.menuOpen.set(false);
    this.authDialogs.openOnboarding();
  }

  protected signOut() {
    this.menuOpen.set(false);
    void this.auth.logout();
  }
}
