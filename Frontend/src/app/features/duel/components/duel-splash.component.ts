import { LucideDynamicIcon } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DuelPlayer, formatRank } from '@hangman/shared';
import { tierFor } from '../../stats/tiers';
import { DuelAvatarComponent } from './duel-avatar.component';

/**
 * Before round 1, a versus screen: the fighters side by side (stacked on phones, alternating sides) with
 * their solo title and global rank, then a countdown that punches in every second.
 */
@Component({
  selector: 'app-duel-splash',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, LucideDynamicIcon],
  template: `
    <div class="glow" aria-hidden="true"></div>
    <p class="eyebrow">{{ rounds() }} rounds · get ready</p>
    <ol class="fighters" [class.duo]="fighters().length === 2">
      @for (p of fighters(); track p.uid; let i = $index; let first = $first) {
        @if (!first) {
          <li class="vs" aria-hidden="true" [style.--i]="i - 0.5">VS</li>
        }
        <li class="fighter" [class.me]="p.uid === meUid()" [class.alt]="i % 2 === 1" [style.--i]="i">
          <span class="ring"><app-duel-avatar [uid]="p.uid" [name]="p.username" [size]="92" /></span>
          <span class="info">
            <strong class="name">{{ p.username }}</strong>
            <span class="tier-tag"><svg [lucideIcon]="p.tier.icon"></svg>{{ p.tier.name }}</span>
          </span>
          <span class="rank" [class.rank--none]="p.rank === null">
            <small>Global rank</small>{{ p.rank === null ? 'Unranked' : '#' + formatRank(p.rank) }}
          </span>
        </li>
      }
    </ol>
    <div class="count" aria-live="polite">
      @for (n of [secondsLeft()]; track n) {
        <span class="count__n" [class.go]="n <= 0">{{ n > 0 ? n : 'Go!' }}</span>
      }
    </div>
  `,
  styles: `
    @use 'breakpoints' as bp;

    :host {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-5);
      width: 100%;
      padding: var(--space-4) 0;

      @include bp.up(md) {
        gap: var(--space-6);
        padding-top: var(--space-7);
      }
    }
    .glow {
      position: absolute;
      inset: -10% 0 auto;
      height: 70%;
      background: radial-gradient(50% 50% at 50% 50%, var(--bg-glow), transparent 70%);
      pointer-events: none;
      animation: glow 2s ease-in-out infinite alternate;
    }
    .eyebrow {
      position: relative;
      font-size: 0.78rem;
      font-weight: 600;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: var(--accent);
    }

    // Phones: one fighter per band, alternating sides, VS between.
    .fighters {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      width: 100%;
      max-width: 440px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .fighter {
      --from: -40px;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-4) var(--space-2) var(--space-2);
      border-radius: var(--radius-pill);
      background: linear-gradient(90deg, var(--surface-raised), transparent 85%);
      animation: enter 520ms var(--ease-out) both;
      animation-delay: calc(var(--i) * 200ms);

      &.alt {
        --from: 40px;
        flex-direction: row-reverse;
        padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
        background: linear-gradient(270deg, var(--surface-raised), transparent 85%);
        text-align: right;

        .info {
          align-items: flex-end;
        }
        .rank {
          align-items: flex-start;
        }
      }
      &.me {
        background: linear-gradient(90deg, var(--accent-soft), transparent 85%);

        &.alt {
          background: linear-gradient(270deg, var(--accent-soft), transparent 85%);
        }
        .ring {
          box-shadow:
            0 0 0 2px var(--accent),
            0 0 22px color-mix(in srgb, var(--accent) 45%, transparent);
        }
      }
    }
    .ring {
      flex: none;
      display: inline-flex;
      border-radius: 50%;
      box-shadow: 0 0 0 2px var(--border-strong);

      app-duel-avatar {
        width: 56px;
        height: 56px;
        font-size: 28px;
      }
    }
    .info {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      min-width: 0;
    }
    .name {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--font-display);
      font-size: 1.6rem;
      font-weight: 400;
      letter-spacing: 0.04em;
      line-height: 1.05;
      padding-top: 2px;
    }
    .rank {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      flex: none;
      font-family: var(--font-display);
      font-size: 1.7rem;
      line-height: 1;
      font-variant-numeric: tabular-nums;

      small {
        font-family: var(--font-body);
        font-size: 0.58rem;
        font-weight: 600;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--text-faint);
      }
      &--none {
        font-size: 1.15rem;
        color: var(--text-faint);
      }
    }
    .vs {
      align-self: center;
      font-family: var(--font-display);
      font-size: 1.7rem;
      font-style: italic;
      letter-spacing: 0.08em;
      line-height: 1;
      color: var(--accent);
      text-shadow: 0 0 18px color-mix(in srgb, var(--accent) 55%, transparent);
      animation: punch 420ms var(--ease-out) both;
      animation-delay: calc(var(--i) * 200ms + 120ms);
    }

    // Desktop: fighters in a row, big avatars, VS between.
    @include bp.up(md) {
      .fighters {
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: var(--space-4);
        max-width: none;

        &.duo {
          gap: var(--space-7);
        }
      }
      .fighter,
      .fighter.alt {
        --from: 0;
        flex: 0 1 170px;
        flex-direction: column;
        gap: var(--space-3);
        min-width: 0;
        padding: 0;
        border-radius: 0;
        background: none;
        text-align: center;

        .info {
          align-items: center;
        }
        .rank {
          align-items: center;
        }
      }
      .fighter.me,
      .fighter.me.alt {
        background: none;
      }
      .ring {
        box-shadow:
          0 0 0 3px var(--surface),
          0 0 0 5px var(--border-strong);

        app-duel-avatar {
          width: 92px;
          height: 92px;
          font-size: 46px;
        }
      }
      .fighter.me .ring {
        box-shadow:
          0 0 0 3px var(--bg),
          0 0 0 5px var(--accent),
          0 0 34px color-mix(in srgb, var(--accent) 45%, transparent);
      }
      .name {
        font-size: 1.9rem;
      }
      .rank {
        font-size: 2.2rem;
      }
      .vs {
        font-size: 2.6rem;
        margin-bottom: var(--space-7);
      }
    }

    .count {
      position: relative;
      display: grid;
      place-items: center;
      width: 104px;
      height: 104px;
      border-radius: 50%;
      background: radial-gradient(circle, var(--accent-soft), transparent 70%);
      box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--accent) 35%, transparent);
    }
    .count__n {
      font-family: var(--font-display);
      font-size: 3.6rem;
      line-height: 1;
      padding-top: 4px;
      color: var(--text);
      animation: tick 700ms var(--ease-out) both;

      &.go {
        font-size: 2.6rem;
        color: var(--accent);
      }
    }
    @keyframes enter {
      from {
        opacity: 0;
        transform: translate(var(--from), 18px) scale(0.92);
      }
    }
    @keyframes punch {
      from {
        opacity: 0;
        transform: scale(2.4) rotate(-8deg);
      }
    }
    @keyframes tick {
      from {
        opacity: 0;
        transform: scale(1.8);
      }
    }
    @keyframes glow {
      to {
        opacity: 0.55;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .fighter,
      .vs,
      .count__n,
      .glow {
        animation: none;
      }
    }
  `,
})
export class DuelSplashComponent {
  protected readonly formatRank = formatRank;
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
