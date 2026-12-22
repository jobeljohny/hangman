import { LucideDynamicIcon } from '@lucide/angular';
import { ChartNoAxesColumn, LogIn, LogOut, Trash2, UserRound } from 'lucide';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { iconSet } from '../../core/lucide';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { AuthDialogService } from '../auth/auth-dialog.service';
import { SettingsSceneComponent } from './settings-scene.component';

const ICONS = iconSet({ ChartNoAxesColumn, LogIn, LogOut, Trash2, UserRound });

/** Top of /settings: the title screen (like home and the duel gate) with the player's account. */
@Component({
  selector: 'app-settings-hero',
  templateUrl: './settings-hero.component.html',
  styleUrl: './settings-hero.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LucideDynamicIcon, SpinnerComponent, SettingsSceneComponent],
})
export class SettingsHeroComponent {
  protected readonly icons = ICONS;
  protected readonly auth = inject(AuthService);
  protected readonly dialogs = inject(AuthDialogService);
  private readonly notify = inject(NotificationService);

  /** Session restore + profile lookup done: until then the account area shows a spinner. */
  protected readonly authReady = toSignal<boolean, false>(this.auth.authReady$, { initialValue: false });
  protected readonly busy = signal(false);

  protected async signIn() {
    await this.run(async () => {
      await this.auth.loginWithGoogle();
      this.notify.loginSucceeded();
      // First-time players get the username dialog automatically (AppComponent).
    });
  }

  protected async signOut() {
    await this.run(() => this.auth.logout());
  }

  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await action();
    } catch (err) {
      this.notify.authError(err);
    } finally {
      this.busy.set(false);
    }
  }
}
