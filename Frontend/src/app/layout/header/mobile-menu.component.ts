import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ArrowUpRight, CircleHelp, CodeXml, LogIn, LogOut, MessageSquareText, User } from 'lucide';
import { SITE } from '../../core/config/site.config';
import { iconSet } from '../../core/lucide';
import { AuthService } from '../../core/services/auth.service';
import { AuthDialogService } from '../../features/auth/auth-dialog.service';
import { NavItem } from './nav-items';

const ICONS = iconSet({ ArrowUpRight, CircleHelp, CodeXml, LogIn, LogOut, MessageSquareText, User });

/**
 * Phone navigation drawer: slides in from the right over a dimmed page. Account card on top, then
 * icon + label rows (the current page gets the same orange pill as the desktop nav), secondary links
 * after a divider, and a Google Play link at the bottom. The header loads it with @defer, so it isn't in
 * the initial bundle. It only exists while open, and the page behind can't scroll.
 */
@Component({
  selector: 'app-mobile-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, LucideDynamicIcon],
  template: `
    <div class="scrim" (click)="closed.emit()" aria-hidden="true"></div>

    <nav id="mobile-menu" class="drawer" aria-label="Mobile">
      <div class="account">
        <span class="avatar" aria-hidden="true">
          @if (initial(); as letter) {
            {{ letter }}
          } @else {
            <svg [lucideIcon]="icons.User"></svg>
          }
        </span>
        <span class="who">
          @if (isSignedIn()) {
            <strong>{{ username() || 'New player' }}</strong>
            @if (username()) {
              <small>Signed in</small>
            } @else {
              <button type="button" class="link-btn" (click)="chooseUsername()">Choose a username</button>
            }
          } @else {
            <strong>Guest</strong>
            <small>Not signed in</small>
          }
        </span>
        @if (!isSignedIn()) {
          <button type="button" class="btn btn--primary btn--sm" (click)="signIn()">
            <svg [lucideIcon]="icons.LogIn"></svg> Sign in
          </button>
        }
      </div>

      <div class="group">
        @for (item of items(); track item.route) {
          <a
            class="row"
            [routerLink]="item.route"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{ exact: !!item.exact }"
            (click)="closed.emit()"
          >
            <svg [lucideIcon]="item.icon"></svg>{{ item.label }}
          </a>
        }
      </div>

      <hr />

      <div class="group">
        <a class="row" routerLink="/instructions" routerLinkActive="active" ariaCurrentWhenActive="page" (click)="closed.emit()">
          <svg [lucideIcon]="icons.CircleHelp"></svg>How to play
        </a>
        <a class="row" [href]="site.feedbackUrl" target="_blank" rel="noopener noreferrer">
          <svg [lucideIcon]="icons.MessageSquareText"></svg>Feedback
          <svg class="ext" [lucideIcon]="icons.ArrowUpRight"></svg>
        </a>
        <a class="row" [href]="site.repoUrl" target="_blank" rel="noopener noreferrer">
          <svg [lucideIcon]="icons.CodeXml"></svg>About
          <svg class="ext" [lucideIcon]="icons.ArrowUpRight"></svg>
        </a>
        @if (isSignedIn()) {
          <button type="button" class="row" (click)="signOut()"><svg [lucideIcon]="icons.LogOut"></svg>Log out</button>
        }
      </div>

      <div class="foot">
        <a class="row" [href]="site.playStoreUrl" target="_blank" rel="noopener noreferrer">
          <img src="/google-play.svg" alt="" width="20" height="22" decoding="async" />Get the Android app
          <svg class="ext" [lucideIcon]="icons.ArrowUpRight"></svg>
        </a>
      </div>
    </nav>
  `,
  styleUrl: './mobile-menu.component.scss',
})
export class MobileMenuComponent {
  readonly items = input.required<readonly NavItem[]>();
  readonly closed = output<void>();

  protected readonly icons = ICONS;
  protected readonly site = SITE;
  private readonly auth = inject(AuthService);
  private readonly authDialogs = inject(AuthDialogService);
  protected readonly isSignedIn = this.auth.isSignedIn;
  protected readonly username = this.auth.username;
  protected readonly initial = computed(() => this.username()?.charAt(0).toUpperCase() ?? '');

  constructor() {
    // Lock the page behind the drawer. This only ever runs in the browser, since the menu opens on a tap.
    const root = inject(DOCUMENT).documentElement;
    root.style.overflow = 'hidden';
    inject(DestroyRef).onDestroy(() => (root.style.overflow = ''));
  }

  protected signIn() {
    this.closed.emit();
    this.authDialogs.openLogin();
  }

  protected chooseUsername() {
    this.closed.emit();
    this.authDialogs.openOnboarding();
  }

  protected signOut() {
    this.closed.emit();
    void this.auth.logout();
  }
}
