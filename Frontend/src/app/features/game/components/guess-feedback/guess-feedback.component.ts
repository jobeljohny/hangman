import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GuessFeedback } from '../../game.types';

/** One-line status under the word: result of the latest guess, or a prompt. */
@Component({
  selector: 'app-guess-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', 'aria-live': 'polite', '[attr.data-kind]': 'feedback()?.kind' },
  template: `
    @if (feedback(); as f) {
      <strong class="key">{{ f.key.toUpperCase() }}</strong>
      <span>{{ message() }}</span>
    } @else {
      <span class="idle">Press a key to guess a letter</span>
    }
  `,
  styleUrl: './guess-feedback.component.scss',
})
export class GuessFeedbackComponent {
  readonly feedback = input<GuessFeedback | null>(null);

  protected readonly message = computed(() => {
    switch (this.feedback()?.kind) {
      case 'correct':
        return 'is in the title';
      case 'wrong':
        return 'is not in the title';
      case 'repeat-correct':
        return 'is already revealed';
      case 'repeat-wrong':
        return 'was already a miss';
      default:
        return '';
    }
  });
}
