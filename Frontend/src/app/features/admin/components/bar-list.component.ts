import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface BarListItem {
  label: string;
  value: number;
  /** Optional right-hand note, e.g. "42%". */
  note?: string;
}

/** Labelled horizontal bars for a handful of magnitudes (one series, so one hue). */
@Component({
  selector: 'app-bar-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul>
      @for (item of items(); track item.label) {
        <li [attr.aria-label]="item.label + ': ' + item.value + (item.note ? ' (' + item.note + ')' : '')">
          <div class="row">
            <span class="label">{{ item.label }}</span>
            <span class="value">
              {{ item.value }}
              @if (item.note) {
                <small>{{ item.note }}</small>
              }
            </span>
          </div>
          <div class="track"><span class="fill" [style.width.%]="(100 * item.value) / max()"></span></div>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-1);
      font-size: 0.85rem;
    }
    .label {
      color: var(--text-muted);
    }
    .value {
      font-weight: 600;
      font-variant-numeric: tabular-nums;

      small {
        margin-left: var(--space-1);
        font-weight: 400;
        color: var(--text-faint);
      }
    }
    .track {
      height: 8px;
      border-radius: var(--radius-pill);
      background: var(--surface-sunken);
      overflow: hidden;
    }
    .fill {
      display: block;
      height: 100%;
      min-width: 2px;
      border-radius: var(--radius-pill);
      background: var(--accent);
    }
  `,
})
export class BarListComponent {
  readonly items = input.required<BarListItem[]>();
  protected readonly max = computed(() => Math.max(1, ...this.items().map((i) => i.value)));
}
