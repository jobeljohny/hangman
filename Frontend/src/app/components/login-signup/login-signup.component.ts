import { Component, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { AuthService } from '../../services/auth.service';
import { ToasterService } from '../../services/toaster.service';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

/** Sign-in dialog. Google is the only supported provider; new users pick a username right after. */
@Component({
    selector: 'app-login-signup',
    templateUrl: './login-signup.component.html',
    styleUrl: './login-signup.component.scss',
    imports: [MatProgressSpinner]
})
export class LoginSignupComponent {
  private readonly auth = inject(AuthService);
  private readonly toaster = inject(ToasterService);
  private readonly dialogRef = inject<MatDialogRef<LoginSignupComponent>>(MatDialogRef);

  protected readonly busy = signal(false);

  async onGoogle() {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.auth.loginWithGoogle();
      this.toaster.LoginToastSuccess();
      // First-time users get the (non-dismissable) username dialog automatically.
      this.dialogRef.close(true);
    } catch (err) {
      this.toaster.authError(err);
    } finally {
      this.busy.set(false);
    }
  }
}
