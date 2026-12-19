import { LucideDynamicIcon } from '@lucide/angular';
import { LogIn, Swords } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../core/services/auth.service';
import { SpinnerComponent } from '../../../shared/spinner/spinner.component';
import { AuthDialogService } from '../../auth/auth-dialog.service';

const ICONS = iconSet({ LogIn, Swords });

/**
 * Duels are for signed-in players with a username. Shown in place of the duel screens until then, so a
 * shared invite link still works after signing in (instead of bouncing to the home page).
 */
@Component({
  selector: 'app-duel-auth-gate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SpinnerComponent, LucideDynamicIcon],
  template: `
    @if (!ready()) {
      <div class="center"><app-spinner label="Loading" /></div>
    } @else if (auth.isLoggedIn()) {
      <ng-content />
    } @else {
      <div class="center">
        <div class="gate">
          <svg [lucideIcon]="icons.Swords" class="icon"></svg>
          <h2>{{ heading() }}</h2>
          @if (auth.isSignedIn()) {
            <p>Choose a username to start duelling.</p>
            <button type="button" class="btn btn--primary" (click)="dialogs.openOnboarding()">Choose a username</button>
          } @else {
            <p>Duels are for signed-in players: your wins are saved to your stats.</p>
            <button type="button" class="btn btn--primary" (click)="dialogs.openLogin()"><svg [lucideIcon]="icons.LogIn"></svg> Sign in</button>
          }
        </div>
      </div>
    }
  `,
  styles: `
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
    .gate {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-3);
      max-width: 420px;
      padding: var(--space-6) var(--space-4);
      text-align: center;
    }
    .icon {
      width: 40px;
      height: 40px;
      color: var(--accent);
    }
    h2 {
      margin: 0;
      font-family: var(--font-display);
      font-size: 2rem;
      letter-spacing: 0.04em;
    }
    p {
      margin: 0;
      color: var(--text-muted);
    }
  `,
})
export class DuelAuthGateComponent {
  protected readonly icons = ICONS;
  protected readonly auth = inject(AuthService);
  protected readonly dialogs = inject(AuthDialogService);
  protected readonly ready = toSignal<boolean, boolean>(this.auth.authReady$, { initialValue: false });
  readonly heading = input('Sign in to duel');
}
