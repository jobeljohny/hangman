import { Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { map, startWith, switchMap } from 'rxjs';

/** Shared validation messages for username inputs (sign-up + onboarding). */
@Component({
  selector: 'app-username-errors',
  template: `
    @let s = state();
    @if (s.touched || s.dirty || submitted()) {
      @if (s.errors?.['required'] && (s.touched || submitted())) {
        <span class="text-danger">Username is required</span>
      }
      @if (s.errors?.['usernameFormat']) {
        <span class="text-danger">3-20 characters: letters, numbers or underscores</span>
      }
      @if (s.errors?.['usernameTaken']) {
        <span class="text-danger">Username is not available</span>
      }
      @if (s.errors?.['usernameReserved']) {
        <span class="text-danger">That username is reserved</span>
      }
      @if (s.pending) {
        <span class="text-muted-small">Checking availability...</span>
      }
      @if (s.valid && s.value) {
        <span class="text-success-small">Username is available</span>
      }
    }
  `,
  styles: `
    .text-muted-small,
    .text-success-small {
      position: absolute;
      margin-top: 2px;
    }
    .text-muted-small {
      color: #9aa4b2;
      font-size: 0.8rem;
    }
    .text-success-small {
      color: #32cd32;
      font-size: 0.8rem;
    }
  `,
})
export class UsernameErrorsComponent {
  readonly control = input.required<AbstractControl>();
  readonly submitted = input(false);

  /** Snapshot of the control, refreshed on every value / status / touched event. */
  private readonly events = toSignal(
    toObservable(this.control).pipe(switchMap((c) => c.events.pipe(startWith(null), map(() => c)))),
  );
  protected readonly state = computed(() => {
    const c = this.events() ?? this.control();
    return {
      touched: c.touched,
      dirty: c.dirty,
      errors: c.errors,
      pending: c.pending,
      valid: c.valid,
      value: c.value,
    };
  });
}
