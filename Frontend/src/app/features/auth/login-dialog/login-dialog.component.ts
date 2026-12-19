import { DialogRef } from '@angular/cdk/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { Crown, Flame, Trophy, X } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SpinnerComponent } from '../../../shared/spinner/spinner.component';

const ICONS = iconSet({ Crown, Flame, Trophy, X });

/** Sign-in dialog. Google is the only supported provider; new users pick a username right after. */
@Component({
  selector: 'app-login-dialog',
  templateUrl: './login-dialog.component.html',
  styleUrl: './login-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SpinnerComponent, LucideDynamicIcon],
})
export class LoginDialogComponent {
  protected readonly icons = ICONS;
  private readonly auth = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);

  protected readonly busy = signal(false);

  /** Decorative letters drifting up behind the gallows. */
  protected readonly letters = [
    { char: 'A', x: 6, delay: 0, size: 2.2 },
    { char: 'M', x: 20, delay: 2.4, size: 1.6 },
    { char: 'E', x: 34, delay: 4.1, size: 2.6 },
    { char: 'R', x: 66, delay: 1.2, size: 2 },
    { char: 'O', x: 80, delay: 3.3, size: 2.8 },
    { char: 'T', x: 90, delay: 0.6, size: 1.5 },
  ];

  async signInWithGoogle() {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.auth.loginWithGoogle();
      this.notify.loginSucceeded();
      // First-time users get the (non-dismissable) username dialog automatically.
      this.dialogRef.close(true);
    } catch (err) {
      this.notify.authError(err);
    } finally {
      this.busy.set(false);
    }
  }

  close() {
    this.dialogRef.close(false);
  }
}
