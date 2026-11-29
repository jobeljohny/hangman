import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { map } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { AuthService, UsernameTakenError } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { LogoComponent } from '../../../shared/logo/logo.component';
import { SpinnerComponent } from '../../../shared/spinner/spinner.component';
import { usernameAvailableValidator, usernameFormatValidator } from '../username.validator';
import { UsernameHintComponent } from './username-hint.component';

/** Non-dismissable dialog shown until a signed-in user picks a username. */
@Component({
  selector: 'app-username-dialog',
  templateUrl: './username-dialog.component.html',
  styleUrl: './username-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, UsernameHintComponent, LogoComponent, SpinnerComponent],
})
export class UsernameDialogComponent {
  private readonly auth = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    username: ['', [Validators.required, usernameFormatValidator], [usernameAvailableValidator(inject(ApiService))]],
    firstName: [this.auth.suggestedNames().firstName, Validators.required],
    lastName: [this.auth.suggestedNames().lastName],
  });

  protected readonly submitted = signal(false);
  protected readonly busy = signal(false);
  protected readonly email = computed(() => this.auth.user()?.email ?? '');

  /** Re-evaluates on every form event so OnPush picks up async-validator results. */
  private readonly formStatus = toSignal(this.form.events.pipe(map(() => this.form.status)));
  protected readonly checking = computed(() => (this.formStatus(), this.form.pending));
  protected readonly firstNameMissing = computed(() => {
    this.formStatus();
    const control = this.form.controls.firstName;
    return (control.touched || this.submitted()) && !!control.errors?.['required'];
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
        this.notify.usernameTaken();
      } else {
        this.notify.gameError();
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
