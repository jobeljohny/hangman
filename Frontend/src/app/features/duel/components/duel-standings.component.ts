import { LucideChevronDown, LucideChevronUp } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DuelPlayer, DuelStanding, rankChange } from '@hangman/shared';
import { DuelAvatarComponent } from './duel-avatar.component';

interface Row {
  readonly s: DuelStanding;
  readonly name: string;
  readonly change: number;
  /** Rows to slide in from (previous position − new position). */
  readonly from: number;
  readonly points: number | null;
  /** Race bar: share of the leader's score now, and before this round's points (0–100). */
  readonly bar: number;
  readonly barFrom: number;
}

const ROW_PX = 64;
const GAP_PX = 4;

/**
 * Standings as a race: medals for the podium, a bar per player measured against the leader that grows by
 * this round's points, and ▲/▼ for places gained or lost. Rows start at their previous position and slide
 * to the new one. Shared ranks (ties) show the same number.
 */
@Component({
  selector: 'app-duel-standings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, LucideChevronUp, LucideChevronDown],
  host: { '[style.--row.px]': 'rowPx', '[style.--gap.px]': 'gapPx' },
  template: `
    <ol>
      @for (row of rows(); track row.s.uid; let i = $index) {
        <li
          class="row"
          [class.me]="row.s.uid === meUid()"
          [class.left]="row.s.left"
          [class.first]="row.s.rank === 1 && !row.s.left"
          [attr.data-place]="row.s.left ? null : row.s.rank"
          [style.--from]="row.from"
          [style.--bar.%]="row.bar"
          [style.--bar-from.%]="animate() ? row.barFrom : row.bar"
          [style.--i]="i"
          [class.animate]="animate() && row.from !== 0"
        >
          <span class="rank">{{ row.s.rank }}</span>
          <app-duel-avatar [uid]="row.s.uid" [name]="row.name" [size]="36" />
          <span class="main">
            <span class="name">
              <span class="name__text">{{ row.name }}</span>
              @if (row.s.uid === meUid()) {
                <span class="you-tag">you</span>
              }
              @if (row.s.left) {
                <small>left</small>
              }
            </span>
            <span class="bar" aria-hidden="true"><i></i></span>
          </span>
          @if (row.change > 0) {
            <span class="change up" [attr.aria-label]="'up ' + row.change"><svg lucideChevronUp></svg>{{ row.change }}</span>
          } @else if (row.change < 0) {
            <span class="change down" [attr.aria-label]="'down ' + -row.change"><svg lucideChevronDown></svg>{{ -row.change }}</span>
          } @else {
            <span class="change"></span>
          }
          <span class="tally">
            <strong class="score">{{ row.s.score }}</strong>
            @if (row.points !== null) {
              <span class="points" [class.zero]="row.points === 0">+{{ row.points }}</span>
            }
          </span>
        </li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    ol {
      display: flex;
      flex-direction: column;
      gap: var(--gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .row {
      --medal: var(--text-muted);
      position: relative;
      display: grid;
      grid-template-columns: 32px 36px minmax(0, 1fr) 36px auto;
      align-items: center;
      gap: var(--space-3);
      height: var(--row);
      padding: 0 var(--space-3);
      border-radius: var(--radius-md);
      animation: fade 400ms var(--ease-out) both;
      animation-delay: calc(var(--i) * 70ms);

      & + & {
        &::before {
          content: '';
          position: absolute;
          top: calc(var(--gap) / -2);
          left: var(--space-3);
          right: var(--space-3);
          height: 1px;
          background: var(--border);
        }
      }

      &[data-place='1'] {
        --medal: #f5c542;
      }
      &[data-place='2'] {
        --medal: #c4c9d1;
      }
      &[data-place='3'] {
        --medal: #d08a52;
      }
      &.me {
        background: linear-gradient(90deg, var(--accent-soft), transparent 90%);

        &::before,
        & + .row::before {
          opacity: 0;
        }
      }
      &.left {
        opacity: 0.45;
      }
      &.animate {
        animation:
          fade 400ms var(--ease-out) both,
          slide 700ms var(--ease-out) 250ms both;
      }
    }
    .rank {
      font-family: var(--font-display);
      font-size: 1.4rem;
      line-height: 1;
      text-align: center;
      color: var(--text-muted);
      padding-top: 2px;
    }
    // Podium places sit in a medal, like the leaderboard.
    .row[data-place='1'] .rank,
    .row[data-place='2'] .rank,
    .row[data-place='3'] .rank {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: var(--medal);
      color: #1a1a1a;
      font-size: 1.1rem;
    }
    .first .rank {
      box-shadow: 0 0 14px color-mix(in srgb, var(--medal) 55%, transparent);
    }
    .main {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }
    .name {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;

      &__text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: var(--font-display);
        font-size: 1.3rem;
        letter-spacing: 0.04em;
        line-height: 1;
        padding-top: 2px;
      }
      small {
        font-size: 0.75rem;
        color: var(--text-muted);
      }
    }
    // Race bar: share of the leader's score; grows from last round's share.
    .bar {
      display: block;
      height: 4px;
      border-radius: var(--radius-pill);
      background: var(--surface-raised);
      overflow: hidden;

      i {
        display: block;
        width: var(--bar);
        height: 100%;
        border-radius: inherit;
        background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 55%, transparent), var(--accent));
        animation: grow 900ms var(--ease-out) 350ms both;
      }
    }
    .first .bar i {
      background: linear-gradient(90deg, color-mix(in srgb, var(--medal) 55%, transparent), var(--medal));
    }
    .change {
      display: inline-flex;
      align-items: center;
      justify-content: flex-end;
      font-size: 0.8rem;
      font-weight: 700;

      svg {
        width: 16px;
        height: 16px;
        stroke-width: 3;
      }
      &.up {
        color: var(--success);
      }
      &.down {
        color: var(--danger);
      }
    }
    .tally {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      min-width: 52px;
    }
    .score {
      font-family: var(--font-display);
      font-size: 1.75rem;
      font-weight: 400;
      line-height: 1;
      font-variant-numeric: tabular-nums;
      padding-top: 2px;
    }
    .first .score {
      color: var(--medal);
    }
    .points {
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--success);
      animation: float 600ms var(--ease-out) 500ms both;

      &.zero {
        color: var(--text-faint);
      }
    }
    @keyframes slide {
      from {
        transform: translateY(calc(var(--from) * (var(--row) + var(--gap))));
      }
    }
    @keyframes grow {
      from {
        width: var(--bar-from);
      }
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
    @keyframes float {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
    }
    @media (max-width: 480px) {
      .row {
        grid-template-columns: 28px 36px minmax(0, 1fr) 30px auto;
        gap: var(--space-2);
        padding: 0 var(--space-2);
      }
      .name__text {
        font-size: 1.15rem;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .row,
      .row.animate,
      .bar i,
      .points {
        animation: none;
      }
    }
  `,
})
export class DuelStandingsComponent {
  readonly standings = input.required<readonly DuelStanding[]>();
  readonly players = input.required<ReadonlyMap<string, DuelPlayer>>();
  readonly meUid = input<string | null>(null);
  /** Points earned this round, shown as "+n" (reveal). */
  readonly points = input<Readonly<Record<string, number>> | null>(null);
  /** Slide rows from their previous places. */
  readonly animate = input(false);

  protected readonly rowPx = ROW_PX;
  protected readonly gapPx = GAP_PX;

  protected readonly rows = computed<Row[]>(() => {
    const list = this.standings();
    // Previous order: by previous rank, ties in the current order.
    const prevOrder = list
      .map((s, i) => ({ uid: s.uid, key: s.prevRank ?? s.rank, i }))
      .sort((a, b) => a.key - b.key || a.i - b.i)
      .map((x) => x.uid);
    const points = this.points();
    const top = Math.max(1, ...list.map((s) => s.score));
    const topBefore = Math.max(1, ...list.map((s) => s.score - (points?.[s.uid] ?? 0)));
    return list.map((s, i) => {
      const earned = points ? (points[s.uid] ?? 0) : null;
      return {
        s,
        name: this.players().get(s.uid)?.username ?? 'Player',
        change: rankChange(s),
        from: s.prevRank === null ? 0 : prevOrder.indexOf(s.uid) - i,
        points: earned,
        bar: (100 * s.score) / top,
        barFrom: (100 * (s.score - (earned ?? 0))) / topBefore,
      };
    });
  });
}
