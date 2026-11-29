import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { ApiService } from 'src/app/services/api.service';
import { AuthService, UsernameTakenError } from 'src/app/services/auth.service';
import { ToasterService } from 'src/app/services/toaster.service';
import { usernameAvailableValidator, usernameFormatValidator } from 'src/app/validators/username.validator';

@Component({
  selector: 'app-username-onboarding',
  templateUrl: './username-onboarding.component.html',
  styleUrls: ['../login-signup/login-signup.component.scss'],
})
export class UsernameOnboardingComponent {
  form: FormGroup;
  submitted = false;
  busy = false;

  constructor(
    fb: FormBuilder,
    api: ApiService,
    private auth: AuthService,
    private toaster: ToasterService,
    private dialogRef: MatDialogRef<UsernameOnboardingComponent>,
  ) {
    const { firstName, lastName } = auth.suggestedNames;
    this.form = fb.group({
      username: ['', [Validators.required, usernameFormatValidator], [usernameAvailableValidator(api)]],
      firstName: [firstName, Validators.required],
      lastName: [lastName],
    });
  }

  get f() {
    return this.form.controls;
  }

  get email() {
    return this.auth.currentUser?.email ?? '';
  }

  async save() {
    this.submitted = true;
    if (this.form.invalid || this.form.pending || this.busy) return;
    this.busy = true;
    const { username, firstName, lastName } = this.form.value;
    try {
      await this.auth.completeProfile(username, firstName, lastName ?? '');
      this.dialogRef.close(true);
    } catch (err) {
      if (err instanceof UsernameTakenError) {
        this.f['username'].setErrors({ usernameTaken: true });
        this.toaster.usernameTaken();
      } else {
        this.toaster.gameError();
      }
    } finally {
      this.busy = false;
    }
  }

  async signOut() {
    this.dialogRef.close(false);
    await this.auth.logout();
  }
}
