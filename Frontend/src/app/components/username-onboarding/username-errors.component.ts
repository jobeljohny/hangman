import { Component, Input } from '@angular/core';
import { AbstractControl } from '@angular/forms';

/** Shared validation messages for username inputs (sign-up + onboarding). */
@Component({
  selector: 'app-username-errors',
  template: `
    <ng-container *ngIf="control.touched || control.dirty || submitted">
      <span class="text-danger" *ngIf="control.errors?.['required'] && (control.touched || submitted)">
        Username is required
      </span>
      <span class="text-danger" *ngIf="control.errors?.['usernameFormat']">
        3-20 characters: letters, numbers or underscores
      </span>
      <span class="text-danger" *ngIf="control.errors?.['usernameTaken']">Username is not available</span>
      <span class="text-danger" *ngIf="control.errors?.['usernameReserved']">That username is reserved</span>
      <span class="text-muted-small" *ngIf="control.pending">Checking availability...</span>
      <span class="text-success-small" *ngIf="control.valid && control.value">Username is available</span>
    </ng-container>
  `,
  styles: [
    `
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
  ],
})
export class UsernameErrorsComponent {
  @Input() control!: AbstractControl;
  @Input() submitted = false;
}
