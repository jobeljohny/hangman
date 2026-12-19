import { LucideDynamicIcon } from '@lucide/angular';
import { AppIcon } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-stat-tile',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [lucideIcon]="icon()"></svg>
    <span class="value">{{ value() }}{{ suffix() }}</span>
    <span class="label">{{ label() }}</span>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      padding: var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
      box-shadow: var(--shadow-card);
      transition: transform var(--duration) var(--ease-out), border-color var(--duration);

      &:hover {
        transform: translateY(-3px);
        border-color: var(--accent);
      }
    }
    svg {
      width: 22px;
      height: 22px;
      margin-bottom: var(--space-2);
      color: var(--accent);
    }
    .value {
      font-family: var(--font-display);
      font-size: 2.4rem;
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .label {
      font-size: 0.78rem;
      font-weight: 500;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--text-muted);
    }
    @media (max-width: 767px) {
      :host {
        padding: var(--space-3);
      }
      svg {
        width: 18px;
        height: 18px;
        margin-bottom: 0;
      }
      .value {
        font-size: 1.9rem;
      }
      .label {
        font-size: 0.68rem;
      }
    }
  `,
})
export class StatTileComponent {
  readonly icon = input.required<AppIcon>();
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly suffix = input('');
}
