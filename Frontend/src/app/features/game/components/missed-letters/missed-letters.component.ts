import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * The missed letters under the gallows: one slot per life, filled in order as the player misses,
 * so the row also shows how many misses are left. (The app shows the same slots beside the figure.)
 */
@Component({
  selector: 'app-missed-letters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'ariaLabel()' },
  template: `
    @for (key of slots(); track $index) {
      <span class="slot">
        @if (key) {
          <span class="miss">{{ key }}</span>
        } @else {
          <span class="empty"></span>
        }
      </span>
    }
  `,
  styleUrl: './missed-letters.component.scss',
})
export class MissedLettersComponent {
  readonly keys = input.required<readonly string[]>();
  readonly max = input.required<number>();

  protected readonly slots = computed(() => {
    const keys = this.keys();
    return Array.from({ length: Math.max(this.max(), keys.length) }, (_, i) => keys[i] ?? '');
  });
  protected readonly ariaLabel = computed(() => {
    const keys = this.keys();
    return keys.length ? `Wrong guesses: ${keys.map((k) => k.toUpperCase()).join(', ')}` : 'No wrong guesses yet';
  });
}
