import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" aria-live="polite">
      @for (toast of toasts.toasts(); track toast.id) {
        <button
          type="button"
          class="toast"
          [class]="'toast toast--' + toast.type"
          [attr.role]="toast.type === 'error' ? 'alert' : 'status'"
          (click)="toasts.dismiss(toast.id)"
        >
          {{ toast.message }}
        </button>
      }
    </div>
  `,
  styles: `
    @use 'breakpoints' as bp;

    .stack {
      position: fixed;
      z-index: 2000;
      top: calc(var(--header-height) + var(--space-3));
      right: var(--space-4);
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      pointer-events: none;

      @include bp.down(sm) {
        left: var(--space-4);
      }
    }

    .toast {
      pointer-events: auto;
      width: 100%;
      min-width: 240px;
      max-width: 360px;
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--border-strong);
      border-left-width: 4px;
      border-radius: var(--radius-md);
      background: var(--surface-raised);
      color: var(--text);
      text-align: left;
      font-size: 0.92rem;
      box-shadow: var(--shadow-card);
      animation: toast-in var(--duration) var(--ease-out);

      &--success { border-left-color: var(--success); }
      &--error { border-left-color: var(--danger); }
      &--warning { border-left-color: var(--accent); }
      &--info { border-left-color: var(--info); }
    }

    @keyframes toast-in {
      from {
        opacity: 0;
        transform: translateX(24px);
      }
    }
  `,
})
export class ToastContainerComponent {
  protected readonly toasts = inject(ToastService);
}
