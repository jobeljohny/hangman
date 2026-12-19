import { LucideDynamicIcon } from '@lucide/angular';
import { Clapperboard, Play } from 'lucide';
import { AppIcon, iconSet } from '../../core/lucide';
import {
  DEMO_CLUE,
  DEMO_FRAMES,
  DEMO_FRAME_MS,
  DEMO_HOLD_MS,
  DEMO_STATIC_FRAME,
  FaqItem,
  HOW_TO_TAGLINE,
  MAX_LIVES,
  PERKS,
  PERKS_TITLE,
  faqFor,
  instructionSteps,
} from '@hangman/shared';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONTENT_ICONS } from '../../core/icons';
import { HangmanFigureComponent } from '../game/components/hangman-figure/hangman-figure.component';
import { WordDisplayComponent } from '../game/components/word-display/word-display.component';

const ICONS = iconSet({ Clapperboard, Play });

interface Step {
  readonly icon: AppIcon;
  readonly title: string;
  readonly text: string;
  readonly quip: string;
}

/** "How to play": a looping demo round, four short steps, perks and the FAQ (copy shared with the app). */
@Component({
  selector: 'app-instructions-page',
  imports: [LucideDynamicIcon, RouterLink, HangmanFigureComponent, WordDisplayComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './instructions-page.component.html',
  styleUrl: './instructions-page.component.scss',
})
export class InstructionsPageComponent {
  protected readonly icons = ICONS;
  protected readonly tagline = HOW_TO_TAGLINE;
  protected readonly clue = DEMO_CLUE;
  protected readonly maxLives = MAX_LIVES;
  protected readonly perksTitle = PERKS_TITLE;
  protected readonly perks = PERKS.map((p) => ({ ...p, icon: CONTENT_ICONS[p.icon] }));
  protected readonly faq: readonly FaqItem[] = faqFor('web');
  protected readonly steps: readonly Step[] = instructionSteps('web').map((s) => ({ ...s, icon: CONTENT_ICONS[s.icon] }));

  // Prerendered (and reduced-motion) pages show a mid-round frame; the browser then plays the loop.
  private readonly index = signal(DEMO_STATIC_FRAME);
  protected readonly frame = computed(() => DEMO_FRAMES[this.index()]!);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      let timer: ReturnType<typeof setTimeout>;
      const next = (i: number) => {
        this.index.set(i);
        const last = i === DEMO_FRAMES.length - 1;
        timer = setTimeout(() => next(last ? 0 : i + 1), last ? DEMO_HOLD_MS : DEMO_FRAME_MS);
      };
      next(0);
      destroyRef.onDestroy(() => clearTimeout(timer));
    });
  }
}
