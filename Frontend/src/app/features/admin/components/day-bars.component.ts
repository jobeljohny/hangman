import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { AdminDayCount } from '@hangman/shared';

const DAY_MS = 86_400_000;
const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

/** Single-series column chart of a daily count over the last `span` days, with per-day hover. */
@Component({
  selector: 'app-day-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head">
      <span class="total">{{ total() }}</span>
      <span class="cap">{{ unit() }}s in {{ span() }} days</span>
    </div>
    <div class="plot" aria-hidden="true">
      <span class="max">{{ max() }}</span>
      @for (d of series(); track d.day) {
        <div class="col">
          <span class="bar" [class.zero]="!d.count" [style.height.%]="d.count ? (100 * d.count) / max() : 0"></span>
          <span class="tip"><strong>{{ d.count }}</strong> {{ d.count === 1 ? unit() : unit() + 's' }} · {{ d.label }}</span>
        </div>
      }
    </div>
    <div class="axis" aria-hidden="true">
      <span>{{ series()[0]?.label }}</span>
      <span>Today</span>
    </div>
    <table class="visually-hidden">
      <caption>{{ unit() }}s per day</caption>
      <tr><th>Day</th><th>Count</th></tr>
      @for (d of series(); track d.day) {
        <tr><td>{{ d.label }}</td><td>{{ d.count }}</td></tr>
      }
    </table>
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      margin-bottom: var(--space-3);
    }
    .total {
      font-family: var(--font-display);
      font-size: 2rem;
      line-height: 1;
    }
    .cap {
      font-size: 0.8rem;
      color: var(--text-muted);
    }
    .plot {
      position: relative;
      display: flex;
      align-items: stretch;
      gap: 2px;
      height: 120px;
      padding-top: var(--space-4);
      border-bottom: 1px solid var(--border-strong);
      background: linear-gradient(var(--border), var(--border)) top / 100% 1px no-repeat;
      background-position-y: var(--space-4);
    }
    .max {
      position: absolute;
      top: 0;
      left: 0;
      font-size: 0.7rem;
      line-height: 1;
      color: var(--text-faint);
    }
    .col {
      position: relative;
      flex: 1 1 0;
      display: flex;
      align-items: flex-end;
      outline: none;

      &:hover .bar:not(.zero) {
        background: var(--accent-strong);
      }
      &:hover .tip {
        opacity: 1;
      }
    }
    .bar {
      width: 100%;
      min-height: 2px;
      border-radius: 4px 4px 0 0;
      background: var(--accent);
      transition: background-color var(--duration-fast);

      &.zero {
        min-height: 1px;
        background: var(--border-strong);
      }
    }
    .tip {
      position: absolute;
      bottom: calc(100% + 6px);
      left: 50%;
      z-index: 2;
      transform: translateX(-50%);
      padding: 4px 8px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--surface-raised);
      box-shadow: var(--shadow-card);
      color: var(--text);
      font-size: 0.75rem;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      transition: opacity var(--duration-fast);
    }
    .col:first-child .tip {
      left: 0;
      transform: none;
    }
    .col:last-child .tip {
      left: auto;
      right: 0;
      transform: none;
    }
    .axis {
      display: flex;
      justify-content: space-between;
      margin-top: var(--space-1);
      font-size: 0.72rem;
      color: var(--text-faint);
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class DayBarsComponent {
  readonly days = input.required<AdminDayCount[]>();
  readonly tzOffsetMinutes = input.required<number>();
  readonly generatedAt = input.required<number>();
  readonly unit = input.required<string>();
  readonly span = input(30);

  /** Every day in the window, zeros filled in. */
  protected readonly series = computed(() => {
    const tzMs = this.tzOffsetMinutes() * 60_000;
    const today = Math.floor((this.generatedAt() - tzMs) / DAY_MS);
    const counts = new Map(this.days().map((d) => [d.day, d.count]));
    return Array.from({ length: this.span() }, (_, i) => {
      const day = today - (this.span() - 1) + i;
      return { day, count: counts.get(day) ?? 0, label: fmt.format(new Date(day * DAY_MS + tzMs)) };
    });
  });

  protected readonly max = computed(() => Math.max(1, ...this.series().map((d) => d.count)));
  protected readonly total = computed(() => this.series().reduce((n, d) => n + d.count, 0));
}
