import {
  LucideChartNoAxesColumn,
  LucideClock,
  LucideCrown,
  LucideDynamicIcon,
  LucideHeart,
  LucideIcon,
  LucideKeyboard,
  LucideZap,
} from '@lucide/angular';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

interface Rule {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly text: string;
}

@Component({
  selector: 'app-instructions-page',
  imports: [LucideDynamicIcon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <h1 class="page-title">How to play</h1>
      <p class="intro">
        A random movie title is hidden behind blanks. Guess it letter by letter before the gallows is complete or the
        clock runs out.
      </p>

      <div class="rules">
        @for (rule of rules; track rule.title) {
          <article class="card rule">
            <svg [lucideIcon]="rule.icon"></svg>
            <h2>{{ rule.title }}</h2>
            <p>{{ rule.text }}</p>
          </article>
        }
      </div>

      <a class="btn btn--primary cta" routerLink="/game">Start playing</a>
    </div>
  `,
  styles: `
    @use 'breakpoints' as bp;

    .intro {
      max-width: 60ch;
      margin-bottom: var(--space-6);
      font-size: 1.1rem;
      color: var(--text-muted);
    }

    .rules {
      display: grid;
      gap: var(--space-3);

      @include bp.up(md) {
        grid-template-columns: repeat(2, 1fr);
        gap: var(--space-4);
      }
    }

    .rule {
      padding: var(--space-5);

      svg {
        width: 26px;
        height: 26px;
        margin-bottom: var(--space-3);
        color: var(--accent);
      }

      h2 {
        margin-bottom: var(--space-2);
        font-size: 1.6rem;
      }

      p {
        color: var(--text-muted);
      }
    }

    .cta {
      margin-top: var(--space-6);
    }
  `,
})
export class InstructionsPageComponent {
  protected readonly rules: readonly Rule[] = [
    {
      icon: LucideKeyboard,
      title: 'Guess letters',
      text: 'Press a key on your keyboard (or tap the on-screen keys). Correct letters appear in the title, wrong ones cost a life. Repeating a letter never costs you.',
    },
    {
      icon: LucideHeart,
      title: 'Six lives',
      text: 'Each wrong guess draws another part of the stick figure. Run out of lives and the game is over.',
    },
    {
      icon: LucideClock,
      title: 'Beat the clock',
      text: 'Every round gives you 60 seconds. Faster solves and later rounds are worth more points.',
    },
    {
      icon: LucideZap,
      title: 'Keep the streak',
      text: 'Solving a title takes you to the next round. How many can you chain before you slip?',
    },
    {
      icon: LucideCrown,
      title: 'Climb the leaderboard',
      text: 'Sign in with Google to save your runs. Your highscore and peak round compete with players worldwide.',
    },
    {
      icon: LucideChartNoAxesColumn,
      title: 'Track your stats',
      text: 'Games played, win rate, streaks and global rank are all on your stats page.',
    },
  ];
}
