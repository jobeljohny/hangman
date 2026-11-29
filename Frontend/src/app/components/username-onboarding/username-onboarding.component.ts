import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { map } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { AuthService, UsernameTakenError } from '../../services/auth.service';
import { ToasterService } from '../../services/toaster.service';
import { usernameAvailableValidator, usernameFormatValidator } from '../../validators/username.validator';
import { UsernameErrorsComponent } from './username-errors.component';

@Component({
  selector: 'app-username-onboarding',
  templateUrl: './username-onboarding.component.html',
  styleUrl: '../login-signup/login-signup.component.scss',
  imports: [ReactiveFormsModule, UsernameErrorsComponent, MatProgressSpinner],
})
export class UsernameOnboardingComponent {
  private readonly auth = inject(AuthService);
  private readonly toaster = inject(ToasterService);
  private readonly dialogRef = inject<MatDialogRef<UsernameOnboardingComponent>>(MatDialogRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    username: [
      '',
      [Validators.required, usernameFormatValidator],
      [usernameAvailableValidator(inject(ApiService))],
    ],
    firstName: [this.auth.suggestedNames().firstName, Validators.required],
    lastName: [this.auth.suggestedNames().lastName],
  });
  protected readonly submitted = signal(false);
  protected readonly busy = signal(false);
  protected readonly email = computed(() => this.auth.user()?.email ?? '');

  /** Re-evaluates on every form event so OnPush picks up async-validator results. */
  private readonly formEvents = toSignal(this.form.events.pipe(map(() => this.form.status)));
  protected readonly pending = computed(() => (this.formEvents(), this.form.pending));
  protected readonly firstNameMissing = computed(() => {
    this.formEvents();
    const c = this.form.controls.firstName;
    return (c.touched || this.submitted()) && !!c.errors?.['required'];
  });

  async save() {
    this.submitted.set(true);
    if (this.form.invalid || this.form.pending || this.busy()) return;
    this.busy.set(true);
    const { username, firstName, lastName } = this.form.getRawValue();
    try {
      await this.auth.completeProfile(username, firstName, lastName);
      this.dialogRef.close(true);
    } catch (err) {
      if (err instanceof UsernameTakenError) {
        this.form.controls.username.setErrors({ usernameTaken: true });
        this.toaster.usernameTaken();
      } else {
        this.toaster.gameError();
      }
    } finally {
      this.busy.set(false);
    }
  }

  async signOut() {
    this.dialogRef.close(false);
    await this.auth.logout();
  }
}
