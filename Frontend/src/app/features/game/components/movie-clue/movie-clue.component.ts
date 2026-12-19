import { LucideDynamicIcon } from '@lucide/angular';
import { Clapperboard } from 'lucide';
import { iconSet } from '../../../../core/lucide';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { clueText } from '@hangman/shared';

const ICONS = iconSet({ Clapperboard });

/**
 * The movie clue under the word, styled like a credits line: the year in the display font, the genres
 * as HUD-style tracked labels. Renders nothing without a clue. Shared by the solo game and duels.
 */
@Component({
  selector: 'app-movie-clue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideDynamicIcon],
  host: { '[attr.role]': "label() ? 'note' : null", '[attr.aria-label]': 'label()', '[class.empty]': '!label()' },
  template: `
    @if (label()) {
      <svg class="icon" [lucideIcon]="icons.Clapperboard" aria-hidden="true"></svg>
      @if (year(); as year) {
        <span class="year">{{ year }}</span>
      }
      @if (year() && genres()?.length) {
        <span class="divider" aria-hidden="true"></span>
      }
      @for (genre of genres() ?? []; track genre; let last = $last) {
        <span class="genre">{{ genre }}</span>
        @if (!last) {
          <span class="dot" aria-hidden="true"></span>
        }
      }
    }
  `,
  styleUrl: './movie-clue.component.scss',
})
export class MovieClueComponent {
  protected readonly icons = ICONS;
  readonly year = input<number | null | undefined>();
  readonly genres = input<readonly string[] | null | undefined>();

  protected readonly label = computed(() => {
    const text = clueText({ year: this.year() ?? undefined, genres: [...(this.genres() ?? [])] });
    return text ? `Clue: ${text}` : null;
  });
}
