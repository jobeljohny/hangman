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

interface FaqItem {
  readonly q: string;
  readonly a: string;
}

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

      <section class="faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Frequently asked questions</h2>
        @for (item of faq; track item.q) {
          <details class="card faq-item">
            <summary>{{ item.q }}</summary>
            <p>{{ item.a }}</p>
          </details>
        }
      </section>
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

    .faq {
      margin-top: var(--space-7);

      h2 {
        margin-bottom: var(--space-4);
        font-size: 2rem;
      }
    }

    .faq-item {
      margin-bottom: var(--space-3);
      padding: var(--space-4) var(--space-5);

      summary {
        cursor: pointer;
        font-weight: 600;
      }

      p {
        margin-top: var(--space-3);
        color: var(--text-muted);
      }
    }
  `,
})
export class InstructionsPageComponent {
  protected readonly faq: readonly FaqItem[] = [
    {
      q: 'Is Hangman Online free to play?',
      a: 'Yes. Hangman Online is completely free and runs in your browser. There is nothing to download and you can start a game without creating an account.',
    },
    {
      q: 'What words do I have to guess?',
      a: 'Every puzzle is a movie title, picked at random from a catalogue of thousands of films, from all-time classics to recent releases.',
    },
    {
      q: 'Do I need an account?',
      a: 'No. Guests can play straight away. Sign in with Google to save your runs, appear on the global leaderboard and track your stats. If you win a round as a guest and sign in shortly after, that run is credited to your new account.',
    },
    {
      q: 'How is the score calculated?',
      a: 'Each solved title earns points. Solving faster and reaching later rounds are worth more, so the best scores come from long streaks of quick guesses.',
    },
    {
      q: 'Can I play on my phone?',
      a: 'Yes. On phones and tablets an on-screen keyboard appears automatically. On a computer you can type with your physical keyboard or switch the on-screen keys on.',
    },
  ];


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
