import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * A thin bar draining to empty exactly at `deadline` (local epoch ms). One continuous CSS animation from
 * the share left when it appears, so it ends empty as the phase ends (a per-second width would stop at
 * the last whole second).
 */
@Component({
  selector: 'app-phase-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    @for (d of [deadline()]; track d) {
      <i [style.--from]="drain().from" [style.animation-duration.ms]="drain().ms"></i>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 3px;
      border-radius: var(--radius-pill);
      background: var(--surface-raised);
      overflow: hidden;
    }
    i {
      display: block;
      width: 0;
      height: 100%;
      border-radius: inherit;
      background: var(--accent);
      animation: drain linear both;
    }
    @keyframes drain {
      from {
        width: calc(var(--from) * 100%);
      }
      to {
        width: 0;
      }
    }
  `,
})
export class PhaseBarComponent {
  readonly deadline = input.required<number | null>();
  /** Full length of the phase, in ms. */
  readonly total = input.required<number>();

  /** Read once per deadline (a new deadline re-creates the bar). */
  protected readonly drain = computed(() => {
    const d = this.deadline();
    const ms = d === null ? 0 : Math.max(0, d - Date.now());
    return { ms, from: Math.min(1, ms / this.total()) };
  });
}
