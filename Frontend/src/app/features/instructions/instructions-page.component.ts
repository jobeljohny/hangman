import { LucideDynamicIcon, LucideIcon } from '@lucide/angular';
import { FaqItem, INSTRUCTIONS_INTRO, faqFor, instructionRules } from '@hangman/shared';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONTENT_ICONS } from '../../core/icons';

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
      <p class="intro">{{ intro }}</p>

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
  // Copy lives in @hangman/shared (shared with the app's "How to play" screen).
  protected readonly intro = INSTRUCTIONS_INTRO;
  protected readonly faq: readonly FaqItem[] = faqFor('web');
  protected readonly rules: readonly Rule[] = instructionRules('web').map((r) => ({ ...r, icon: CONTENT_ICONS[r.icon] }));
}
