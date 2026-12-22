import { LucideDynamicIcon } from '@lucide/angular';
import { ChartNoAxesColumn, Crown, House, LogIn, LogOut, Menu, Moon, Settings, ShieldUser, Sun, User, X } from 'lucide';
import { AppIcon, iconSet } from '../../core/lucide';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { AuthDialogService } from '../../features/auth/auth-dialog.service';
import { LogoComponent } from '../../shared/logo/logo.component';

const ICONS = iconSet({ ChartNoAxesColumn, Crown, House, LogIn, LogOut, Menu, Moon, Settings, ShieldUser, Sun, User, X });

interface NavItem {
  readonly label: string;
  readonly route: string;
  readonly icon: AppIcon;
  readonly exact?: boolean;
  readonly adminOnly?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', route: '/', icon: ICONS.House, exact: true },
  { label: 'Leaderboard', route: '/leaderboard', icon: ICONS.Crown },
  { label: 'Stats', route: '/stats', icon: ICONS.ChartNoAxesColumn },
  { label: 'Admin', route: '/admin', icon: ICONS.ShieldUser, adminOnly: true },
];

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'menuOpen.set(false)' },
  imports: [RouterLink, RouterLinkActive, LogoComponent, LucideDynamicIcon],
})
export class HeaderComponent {
  protected readonly icons = ICONS;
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
