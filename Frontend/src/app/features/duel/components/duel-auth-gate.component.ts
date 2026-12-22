import { LucideDynamicIcon } from '@lucide/angular';
import { LogIn, UserRound } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MAX_DUEL_PLAYERS } from '@hangman/shared';
import { AuthService } from '../../../core/services/auth.service';
import { SpinnerComponent } from '../../../shared/spinner/spinner.component';
import { AuthDialogService } from '../../auth/auth-dialog.service';
import { DuelFightersComponent } from './duel-fighters.component';

const ICONS = iconSet({ LogIn, UserRound });

/**
 * Duels are for signed-in players with a username. Shown in place of the duel screens until then, so a
 * shared invite link still works after signing in (instead of bouncing to the home page).
 * Styled like the home title screen: open layout, line-art scene, display type. No card.
 */
@Component({
  selector: 'app-duel-auth-gate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SpinnerComponent, LucideDynamicIcon, DuelFightersComponent],
  template: `
    @if (!ready()) {
      <div class="center"><app-spinner label="Loading" /></div>
    } @else if (auth.isLoggedIn()) {
      <ng-content />
    } @else {
      <section class="gate" aria-labelledby="gate-title">
        <div class="scene" aria-hidden="true">
          <app-duel-fighters class="fighters" />
          <p class="versus"><span class="me">You</span> vs <span>up to {{ maxPlayers - 1 }} friends</span></p>
        </div>

        <div class="menu">
          <p class="pill"><span class="live"></span> {{ eyebrow() }}</p>
          <h1 id="gate-title">Du<span>el</span></h1>
          <p class="lead">Same movies. Same sixty seconds. Fastest guesser wins.</p>

          @if (auth.isSignedIn()) {
            <button type="button" class="btn btn--primary cta" (click)="dialogs.openOnboarding()">
              <svg [lucideIcon]="icons.UserRound"></svg> Pick a username
            </button>
            <p class="note">One last step: the name your rivals will see.</p>
          } @else {
            <button type="button" class="btn btn--primary cta" (click)="dialogs.openLogin()">
              <svg [lucideIcon]="icons.LogIn"></svg> Sign in to duel
            </button>
            <p class="note">Your wins are saved to your stats.</p>
          }
        </div>
      </section>
    }
  `,
  styles: `
    @use 'breakpoints' as bp;

    // Full width, never sized by its content: otherwise the screens inside reflow as players join.
    :host {
      display: block;
      width: 100%;
    }
    .center {
      display: grid;
      place-items: center;
      min-height: 40vh;
    }

    // Mobile: one centred column. Desktop: scene left, menu right, like the home title screen.
    .gate {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-5);
      padding: var(--space-5) 0;
      text-align: center;

      @include bp.up(md) {
        display: grid;
        grid-template-columns: 1fr 1fr;
        align-items: center;
        gap: var(--space-7);
        min-height: min(520px, calc(100svh - var(--header-height) - 140px));
        text-align: left;
      }
    }

    // ---- Scene ---------------------------------------------------------------
    .scene {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-3);
    }
    .fighters {
      width: 200px;
      height: auto;
      filter: drop-shadow(0 18px 24px var(--bg-glow));

      @include bp.up(md) {
        width: min(100%, 320px);
      }
    }
    .versus {
      margin: 0;
      font-family: var(--font-display);
      font-size: 1.1rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-faint);

      .me {
        color: var(--accent);
      }
    }

    // ---- Menu ----------------------------------------------------------------
    .menu {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-3);
      max-width: 440px;

      @include bp.up(md) {
        align-items: stretch;
        gap: var(--space-4);
      }
    }
    // "Live" pill with a breathing dot (the eyebrow of this title screen).
    .pill {
      display: inline-flex;
      align-self: center;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      padding: 4px 12px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-pill);
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--text-muted);

      @include bp.up(md) {
        align-self: flex-start;
      }
    }
    .live {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--success);
      box-shadow: 0 0 0 3px var(--success-soft);
      animation: live 2s ease-in-out infinite;
    }

    h1 {
      margin: 0;
      font-size: clamp(4.5rem, 15vw, 7.5rem);
      line-height: 0.88;
      letter-spacing: 0.06em;

      span {
        color: var(--accent);
      }
    }
    .lead {
      margin: 0;
      color: var(--text-muted);
    }
    .cta {
      align-self: stretch;
      min-height: 52px;
      margin-top: var(--space-2);
      font-family: var(--font-display);
      font-weight: 400; // Bebas has one weight: 600 would be faux-bold
      font-size: 1.5rem;
      letter-spacing: 0.14em;

      svg {
        width: 20px;
        height: 20px;
      }

      @include bp.up(md) {
        min-height: 64px;
        font-size: 2rem;

        svg {
          width: 26px;
          height: 26px;
        }
      }
    }
    .note {
      margin: 0;
      font-size: 0.85rem;
      color: var(--text-faint);
    }

    @keyframes live {
      50% {
        box-shadow: 0 0 0 6px transparent;
      }
    }
  `,
})
export class DuelAuthGateComponent {
  protected readonly icons = ICONS;
  protected readonly maxPlayers = MAX_DUEL_PLAYERS;
  protected readonly auth = inject(AuthService);
  protected readonly dialogs = inject(AuthDialogService);
  protected readonly ready = toSignal<boolean, boolean>(this.auth.authReady$, { initialValue: false });
  /** The pill above the title, e.g. "You've been invited" on an invite link. */
  readonly eyebrow = input('Live multiplayer');
}
