import { AbstractControl, AsyncValidatorFn, ValidationErrors, ValidatorFn } from '@angular/forms';
import { Observable, catchError, map, of, switchMap, timer } from 'rxjs';
import { USERNAME_PATTERN } from '../../core/models/profile.model';
import { ApiService } from '../../core/services/api.service';

export const usernameFormatValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  !control.value || USERNAME_PATTERN.test(control.value) ? null : { usernameFormat: true };

/**
 * Live availability check against GET /api/users/check-username.
 * Angular cancels the previous validation on every keystroke, so the 300 ms
 * timer acts as a debounce.
 */
export function usernameAvailableValidator(api: ApiService): AsyncValidatorFn {
  return (control: AbstractControl): Observable<ValidationErrors | null> => {
    const value: string = control.value ?? '';
    if (!USERNAME_PATTERN.test(value)) return of(null);
    return timer(300).pipe(
      switchMap(() => api.checkUsername(value)),
      map((res) =>
        res.available ? null : res.reason === 'RESERVED' ? { usernameReserved: true } : { usernameTaken: true },
      ),
      catchError(() => of(null)), // server re-validates on submit
    );
  };
}
