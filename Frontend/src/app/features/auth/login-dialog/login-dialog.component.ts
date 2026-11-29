import { DialogRef } from '@angular/cdk/dialog';
import { LucideX } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { LogoComponent } from '../../../shared/logo/logo.component';
import { SpinnerComponent } from '../../../shared/spinner/spinner.component';

/** Sign-in dialog. Google is the only supported provider; new users pick a username right after. */
@Component({
  selector: 'app-login-dialog',
  templateUrl: './login-dialog.component.html',
  styleUrl: './login-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LogoComponent, SpinnerComponent, LucideX],
})
export class LoginDialogComponent {
  private readonly auth = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);

  protected readonly busy = signal(false);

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
