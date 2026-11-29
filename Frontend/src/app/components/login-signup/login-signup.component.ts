import { Component } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/services/auth.service';
import { ToasterService } from 'src/app/services/toaster.service';

/** Sign-in dialog. Google is the only supported provider; new users pick a username right after. */
@Component({
  selector: 'app-login-signup',
  templateUrl: './login-signup.component.html',
  styleUrls: ['./login-signup.component.scss'],
})
export class LoginSignupComponent {
  busy = false;

  constructor(
    private auth: AuthService,
    private toaster: ToasterService,
    private dialogRef: MatDialogRef<LoginSignupComponent>,
  ) {}

  async onGoogle() {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.auth.loginWithGoogle();
      this.toaster.LoginToastSuccess();
      // First-time users get the (non-dismissable) username dialog automatically.
      this.dialogRef.close(true);
    } catch (err) {
      this.toaster.authError(err);
    } finally {
      this.busy = false;
    }
  }
}
