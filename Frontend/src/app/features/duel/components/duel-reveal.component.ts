import { LucideDynamicIcon } from '@lucide/angular';
import { Clapperboard, Skull, Zap } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DUEL_REVEAL_MS, DuelPlayer, DuelReveal } from '@hangman/shared';
import { WordDisplayComponent } from '../../game/components/word-display/word-display.component';
import { DuelAvatarComponent } from './duel-avatar.component';
import { PhaseBarComponent } from './phase-bar.component';

const ICONS = iconSet({ Clapperboard, Skull, Zap });

/** After a round: the title on the game's letter slots, who cracked it (fastest first) and who missed. */
@Component({
  selector: 'app-duel-reveal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, PhaseBarComponent, WordDisplayComponent, LucideDynamicIcon],
  template: `
    <p class="eyebrow">Round {{ reveal().round }} of {{ rounds() }}</p>
    <p class="intro">The movie was</p>
    <h2 class="sr-only">{{ reveal().title }}@if (reveal().year) { ({{ reveal().year }})}</h2>
    <app-word-display class="title" aria-hidden="true" [template]="template()" />
    @if (reveal().year) {
      <p class="year" aria-hidden="true"><svg [lucideIcon]="icons.Clapperboard"></svg>{{ reveal().year }}</p>
    }

    <div class="outcome">
      @if (reveal().solvers.length) {
        <p class="kicker">Cracked it</p>
        <ol class="solvers">
          @for (s of solvers(); track s.uid; let i = $index) {
            <li [class.me]="s.uid === meUid()" [style.animation-delay.ms]="500 + i * 160">
              <span class="solver__avatar">
                <app-duel-avatar [uid]="s.uid" [name]="s.name" [size]="52" />
                @if (i === 0 && solvers().length > 1) {
                  <span class="solver__flag" title="Fastest"><svg [lucideIcon]="icons.Zap"></svg></span>
                }
              </span>
              <span class="solver__name">{{ s.name }}</span>
              <strong class="solver__points">+{{ s.points }}</strong>
            </li>
          }
        </ol>
      } @else {
        <p class="nobody"><svg [lucideIcon]="icons.Skull"></svg> Nobody cracked this one</p>
      }
      @if (missed().length) {
        <p class="missed">
          <span>Missed</span>
          @for (p of missed(); track p.uid) {
            <span class="missed__who"><app-duel-avatar [uid]="p.uid" [name]="p.username" [size]="22" />{{ p.username }}</span>
          }
        </p>
      }
    </div>

    <div class="countdown">
      <app-phase-bar [deadline]="deadline()" [total]="revealMs" />
      {{ reveal().round >= rounds() ? 'Final results' : 'Standings' }} in {{ secondsLeft() }}
    </div>
  `,
  styles: `
    @use 'breakpoints' as bp;

    .eyebrow,
    .kicker {
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: var(--accent);
    }
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      padding-top: var(--space-4);
      text-align: center;

      @include bp.up(md) {
        padding-top: var(--space-6);
      }

      .intro {
        font-size: 0.95rem;
        color: var(--text-muted);
      }
      // The title on the game's letter slots, every letter revealed.
      .title {
        width: 100%;
        padding: var(--space-3) 0;
      }
      .year {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        font-family: var(--font-display);
        font-size: 1.35rem;
        letter-spacing: 0.06em;
        color: var(--text-muted);

        svg {
          width: 16px;
          height: 16px;
          color: var(--accent);
        }
      }
    }

    .outcome {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-3);
      width: 100%;
      margin-top: var(--space-5);
      padding-top: var(--space-5);
      border-top: 1px solid var(--border);
    }

    // Solvers line up like a podium: fastest first.
    .solvers {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-4) var(--space-6);
      margin: 0;
      padding: 0;
      list-style: none;

      li {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-1);
        min-width: 0;
        max-width: 120px;
        animation: rise 450ms var(--ease-out) both;
      }
    }

    .solver {
      &__avatar {
        position: relative;
        display: inline-flex;
        margin-bottom: var(--space-1);
        border-radius: 50%;
        box-shadow:
          0 0 0 3px var(--bg),
          0 0 0 5px color-mix(in srgb, var(--success) 70%, transparent);

        .me & {
          box-shadow:
            0 0 0 3px var(--bg),
            0 0 0 5px var(--accent),
            0 0 24px color-mix(in srgb, var(--accent) 40%, transparent);
        }
      }
      &__flag {
        position: absolute;
        top: -6px;
        right: -8px;
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 2px solid var(--bg);
        background: var(--accent);
        color: var(--on-accent);

        svg {
          width: 12px;
          height: 12px;
          fill: currentColor;
        }
      }
      &__name {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: var(--font-display);
        font-size: 1.25rem;
        letter-spacing: 0.04em;
        line-height: 1;
      }
      &__points {
        font-family: var(--font-display);
        font-size: 1.5rem;
        font-weight: 400;
        line-height: 1;
        color: var(--success);
      }
    }

    .nobody {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-family: var(--font-display);
      font-size: 1.6rem;
      letter-spacing: 0.04em;
      color: var(--text-muted);

      svg {
        width: 22px;
        height: 22px;
        color: var(--danger);
      }
    }

    .missed {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: var(--space-2) var(--space-3);
      font-size: 0.8rem;
      color: var(--text-faint);

      > span:first-child {
        font-size: 0.65rem;
        font-weight: 600;
        letter-spacing: 0.16em;
        text-transform: uppercase;
      }
      &__who {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: var(--text-muted);

        app-duel-avatar {
          opacity: 0.6;
          filter: grayscale(0.6);
        }
      }
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(14px) scale(0.9);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .solvers li {
        animation: none;
      }
    }
  `,
})
export class DuelRevealComponent {
  protected readonly icons = ICONS;
  readonly reveal = input.required<DuelReveal>();
  readonly rounds = input.required<number>();
  readonly players = input.required<readonly DuelPlayer[]>();
  readonly meUid = input<string | null>(null);
  readonly secondsLeft = input.required<number>();
  /** Local epoch ms at which the reveal ends, for the draining bar. */
  readonly deadline = input<number | null>(null);

  /** The title as a word-display template: nothing hidden, `/` between words. */
  protected readonly template = computed(() => this.reveal().title.trim().split(/\s+/).join('/'));
  protected readonly solvers = computed(() => {
    const { solvers, points } = this.reveal();
    const byId = new Map(this.players().map((p) => [p.uid, p]));
    return solvers.map((uid) => ({ uid, name: byId.get(uid)?.username ?? 'Player', points: points[uid] ?? 0 }));
  });
  /** Players still in the duel who didn't solve it. */
  protected readonly missed = computed(() => {
    const solvers = this.reveal().solvers;
    return this.players().filter((p) => p.status !== 'left' && !solvers.includes(p.uid));
  });
  protected readonly revealMs = DUEL_REVEAL_MS;
}
