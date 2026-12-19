import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { Trophy } from 'lucide';
import { iconSet } from '../../core/lucide';
import { ToastService } from '../../core/services/toast.service';

const ICONS = iconSet({ Trophy });

@Component({
  selector: 'app-toast-container',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" aria-live="polite">
      @for (toast of toasts.toasts(); track toast.id) {
        <button
          type="button"
          class="toast"
          [class]="'toast toast--' + toast.type"
          [class.toast--leaving]="toast.leaving"
          [attr.role]="toast.type === 'error' ? 'alert' : 'status'"
          (click)="toasts.dismiss(toast.id)"
        >
          @if (toast.type === 'achievement') {
            <svg [lucideIcon]="icons.Trophy" class="trophy" aria-hidden="true"></svg>
            <span class="body">
              @if (toast.heading) {<span class="heading">{{ toast.heading }}</span>}
              <span class="message">{{ toast.message }}</span>
            </span>
          } @else {
            @if (toast.heading) {<span class="heading">{{ toast.heading }}</span>}
            {{ toast.message }}
          }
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
      /* Same look as the mobile app: a compact strip docked to the screen's right edge. */
      &--achievement {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        align-self: flex-end;
        width: auto;
        min-width: 0;
        max-width: 300px;
        margin-right: calc(-1 * var(--space-4));
        padding: var(--space-2) var(--space-4) var(--space-2) var(--space-3);
        border: 0;
        border-left: 3px solid var(--accent);
        border-radius: var(--radius-sm) 0 0 var(--radius-sm);
        font-size: 0.82rem;
        font-weight: 600;
        line-height: 1.35;

        .heading {
          margin-bottom: 1px;
          font-size: 0.62rem;
          letter-spacing: 0.08em;
        }
      }
      &--leaving {
        animation: toast-out 260ms cubic-bezier(0.5, 0, 0.75, 0) forwards;
        pointer-events: none;
      }
    }

    .heading {
      display: block;
      margin-bottom: 2px;
      color: var(--accent);
      font-size: 0.66rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .trophy {
      flex-shrink: 0;
      width: 16px;
      height: 16px;
      color: var(--accent);
    }

    .body {
      display: block;
      min-width: 0;
    }

    .message {
      display: block;
    }

    @keyframes toast-in {
      from {
        opacity: 0;
        transform: translateX(calc(100% + var(--space-4)));
      }
    }

    @keyframes toast-out {
      to {
        opacity: 0;
        transform: translateX(calc(100% + var(--space-4)));
      }
    }
  `,
})
export class ToastContainerComponent {
  protected readonly icons = ICONS;
  protected readonly toasts = inject(ToastService);
}
