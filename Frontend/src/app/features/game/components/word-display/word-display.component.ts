import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type WordFlash = 'correct' | 'wrong' | null;

interface Slot {
  readonly char: string;
  /** `_` in the server template: still hidden. */
  readonly hidden: boolean;
  /** Punctuation is shown as-is without an underline. */
  readonly punctuation: boolean;
}

/**
 * Renders the masked title. The server template uses `_` for hidden letters and
 * `/` for spaces; words are rendered as unbreakable groups so long titles wrap at
 * word boundaries.
 */
@Component({
  selector: 'app-word-display',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.flash-correct]': "flash() === 'correct'",
    '[class.flash-wrong]': "flash() === 'wrong'",
    '[class.compact]': 'compact()',
    role: 'img',
    '[attr.aria-label]': 'ariaLabel()',
  },
  template: `
    @for (word of words(); track $index) {
      <span class="word">
        @for (slot of word; track $index) {
          <span class="slot" [class.slot--hidden]="slot.hidden" [class.slot--punct]="slot.punctuation">
            <span class="char">{{ slot.hidden ? '' : slot.char }}</span>
          </span>
        }
      </span>
    }
  `,
  styleUrl: './word-display.component.scss',
})
export class WordDisplayComponent {
  readonly template = input.required<string>();
  readonly flash = input<WordFlash>(null);

  protected readonly words = computed<Slot[][]>(() =>
    this.template()
      .split('/')
      .filter(Boolean)
      .map((word) =>
        [...word].map((char) => ({
          char,
          hidden: char === '_',
          punctuation: char !== '_' && !/[a-z0-9]/i.test(char),
        })),
      ),
  );

  protected readonly compact = computed(() => this.template().length > 22);

  protected readonly ariaLabel = computed(() => {
    const t = this.template();
    const hidden = [...t].filter((c) => c === '_').length;
    return `Movie title with ${hidden} hidden ${hidden === 1 ? 'letter' : 'letters'}`;
  });
}
