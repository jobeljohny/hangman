import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Lightweight CSS spinner (replaces the Angular Material one). */
@Component({
  selector: 'app-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', '[attr.aria-label]': 'label()', '[style.--size.px]': 'size()' },
  template: `<span class="ring"></span>`,
  styles: `
    :host {
      display: inline-flex;
    }
    .ring {
      width: var(--size, 40px);
      height: var(--size, 40px);
      border: 3px solid var(--border-strong);
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class SpinnerComponent {
  readonly size = input(40);
  readonly label = input('Loading');
}
