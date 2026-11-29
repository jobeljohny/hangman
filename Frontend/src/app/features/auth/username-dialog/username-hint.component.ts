import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { map, startWith, switchMap } from 'rxjs';

/** Validation / availability message under a username input. */
@Component({
  selector: 'app-username-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="field__hint" [class.field__hint--error]="message()?.kind === 'error'" [class.field__hint--ok]="message()?.kind === 'ok'" aria-live="polite">
      {{ message()?.text }}
    </p>
  `,
})
export class UsernameHintComponent {
  readonly control = input.required<AbstractControl>();
  readonly submitted = input(false);

  /** Snapshot of the control, refreshed on every value / status / touched event. */
  private readonly events = toSignal(
    toObservable(this.control).pipe(switchMap((c) => c.events.pipe(startWith(null), map(() => c)))),
  );

  protected readonly state = computed(() => {
    const c = this.events() ?? this.control();
    return { touched: c.touched, dirty: c.dirty, errors: c.errors, pending: c.pending, valid: c.valid, value: c.value };
  });

  protected readonly message = computed<{ kind: 'error' | 'info' | 'ok'; text: string } | null>(() => {
    const s = this.state();
    if (!(s.touched || s.dirty || this.submitted())) return null;
    if (s.errors?.['required'] && (s.touched || this.submitted())) return { kind: 'error', text: 'Username is required' };
    if (s.errors?.['usernameFormat']) return { kind: 'error', text: '3-20 characters: letters, numbers or underscores' };
    if (s.errors?.['usernameTaken']) return { kind: 'error', text: 'Username is not available' };
    if (s.errors?.['usernameReserved']) return { kind: 'error', text: 'That username is reserved' };
    if (s.pending) return { kind: 'info', text: 'Checking availability...' };
    if (s.valid && s.value) return { kind: 'ok', text: 'Username is available' };
    return null;
  });
}
