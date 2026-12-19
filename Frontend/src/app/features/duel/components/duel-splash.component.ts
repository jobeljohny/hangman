import { LucideDynamicIcon } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DuelPlayer } from '@hangman/shared';
import { tierFor } from '../../stats/tiers';
import { DuelAvatarComponent } from './duel-avatar.component';

/** Before round 1: every player stacked "A vs B vs C", with their global rank and title. */
@Component({
  selector: 'app-duel-splash',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, LucideDynamicIcon],
  template: `
    <p class="eyebrow">{{ rounds() }} rounds · get ready</p>
    <ol class="fighters">
      @for (p of fighters(); track p.uid; let i = $index; let last = $last) {
        <li class="fighter" [style.animation-delay.ms]="i * 180" [class.me]="p.uid === meUid()">
          <app-duel-avatar [uid]="p.uid" [name]="p.username" [size]="48" />
          <span class="who">
            <strong>{{ p.username }}</strong>
            <span class="title"><svg [lucideIcon]="p.tier.icon"></svg>{{ p.tier.name }}</span>
          </span>
          <span class="rank">{{ p.rank === null ? 'Unranked' : '#' + p.rank }}</span>
        </li>
        @if (!last) {
          <li class="vs" aria-hidden="true" [style.animation-delay.ms]="i * 180 + 90">VS</li>
        }
      }
    </ol>
    <p class="count" aria-live="polite">{{ secondsLeft() > 0 ? secondsLeft() : 'Go!' }}</p>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-4);
      width: 100%;
      max-width: 440px;
      margin: 0 auto;
    }
    .eyebrow {
      margin: 0;
      font-size: 0.8rem;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--accent);
    }
    .fighters {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: var(--space-2);
      width: 100%;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .fighter {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
      box-shadow: var(--shadow-card);
      animation: enter 500ms var(--ease-out) both;

      &.me {
        border-color: var(--accent);
      }
    }
    .who {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;

      strong {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 1.1rem;
      }
    }
    .title {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: 0.8rem;
      color: var(--text-muted);

      svg {
        width: 14px;
        height: 14px;
        color: var(--accent);
      }
    }
    .rank {
      font-family: var(--font-display);
      font-size: 1.4rem;
      color: var(--text-muted);
    }
    .vs {
      align-self: center;
      font-family: var(--font-display);
      font-size: 1.6rem;
      letter-spacing: 0.1em;
      color: var(--accent);
      animation: punch 400ms var(--ease-out) both;
    }
    .count {
      margin: var(--space-2) 0 0;
      font-family: var(--font-display);
      font-size: 3rem;
      line-height: 1;
    }
    @keyframes enter {
      from {
        opacity: 0;
        transform: translateX(-24px);
      }
    }
    @keyframes punch {
      from {
        opacity: 0;
        transform: scale(2);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .fighter,
      .vs {
        animation: none;
      }
    }
  `,
})
export class DuelSplashComponent {
  readonly players = input.required<readonly DuelPlayer[]>();
  readonly rounds = input.required<number>();
  readonly secondsLeft = input.required<number>();
  readonly meUid = input<string | null>(null);

  protected readonly fighters = computed(() =>
    this.players()
      .filter((p) => p.status !== 'left')
      .map((p) => ({ ...p, tier: tierFor(p.roundsWon) })),
  );
}
