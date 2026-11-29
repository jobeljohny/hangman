import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Body parts in the order they are drawn. */
const PART_COUNT = 6;

/** The gallows. Each wrong guess draws the next body part. Replaces the old PNG sprites. */
@Component({
  selector: 'app-hangman-figure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'ariaLabel()', '[class.dead]': 'wrong() >= max()' },
  template: `
    <svg viewBox="0 0 200 230" fill="none" stroke-linecap="round" stroke-width="6">
      <g class="gallows">
        <path d="M20 215h110M50 215V20h100v28" />
      </g>
      <g class="body">
        <circle class="part" [class.on]="shown() > 0" cx="150" cy="72" r="24" />
        <path class="part" [class.on]="shown() > 1" d="M150 96v62" />
        <path class="part" [class.on]="shown() > 2" d="M150 112l-30 24" />
        <path class="part" [class.on]="shown() > 3" d="M150 112l30 24" />
        <path class="part" [class.on]="shown() > 4" d="M150 158l-26 40" />
        <path class="part" [class.on]="shown() > 5" d="M150 158l26 40" />
      </g>
    </svg>
  `,
  styleUrl: './hangman-figure.component.scss',
})
export class HangmanFigureComponent {
  readonly wrong = input(0);
  readonly max = input(PART_COUNT);

  protected readonly shown = computed(() =>
    Math.min(PART_COUNT, Math.round((this.wrong() / Math.max(1, this.max())) * PART_COUNT)),
  );
  protected readonly ariaLabel = computed(() => `${this.max() - this.wrong()} of ${this.max()} lives left`);
}
