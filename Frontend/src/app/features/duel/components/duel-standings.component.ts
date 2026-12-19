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
}

const ROW_PX = 56;
const GAP_PX = 8;

/**
 * Standings table. Rows start at their previous position and slide to the new one, with ▲/▼ for
 * places gained or lost. Shared ranks (ties) show the same number.
 */
@Component({
  selector: 'app-duel-standings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, LucideChevronUp, LucideChevronDown],
  host: { '[style.--row.px]': 'rowPx', '[style.--gap.px]': 'gapPx' },
  template: `
    <ol>
      @for (row of rows(); track row.s.uid) {
        <li
          class="row"
          [class.me]="row.s.uid === meUid()"
          [class.left]="row.s.left"
          [class.first]="row.s.rank === 1 && !row.s.left"
          [style.--from]="row.from"
          [style.animation-delay.ms]="animate() ? 250 : 0"
          [class.animate]="animate() && row.from !== 0"
        >
          <span class="rank">{{ row.s.rank }}</span>
          <app-duel-avatar [uid]="row.s.uid" [name]="row.name" [size]="32" />
          <span class="name">
            {{ row.name }}
            @if (row.s.uid === meUid()) {
              <small>(you)</small>
            }
            @if (row.s.left) {
              <small>left</small>
            }
          </span>
          @if (row.points !== null) {
            <span class="points" [class.zero]="row.points === 0">+{{ row.points }}</span>
          }
          @if (row.change > 0) {
            <span class="change up" [attr.aria-label]="'up ' + row.change"><svg lucideChevronUp></svg>{{ row.change }}</span>
          } @else if (row.change < 0) {
            <span class="change down" [attr.aria-label]="'down ' + -row.change"><svg lucideChevronDown></svg>{{ -row.change }}</span>
          } @else {
            <span class="change"></span>
          }
          <strong class="score">{{ row.s.score }}</strong>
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
      display: grid;
      grid-template-columns: 28px 32px 1fr auto 40px 56px;
      align-items: center;
      gap: var(--space-3);
      height: var(--row);
      padding: 0 var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: var(--surface);

      &.me {
        border-color: var(--accent);
        background: var(--accent-soft);
      }
      &.left {
        opacity: 0.5;
      }
      &.animate {
        animation: slide 700ms var(--ease-out) both;
      }
    }
    .rank {
      font-family: var(--font-display);
      font-size: 1.4rem;
      color: var(--text-muted);
      text-align: center;
    }
    .first .rank {
      color: var(--accent);
    }
    .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 600;

      small {
        margin-left: var(--space-1);
        font-weight: 400;
        color: var(--text-muted);
      }
    }
    .points {
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--success);

      &.zero {
        color: var(--text-faint);
      }
    }
    .change {
      display: inline-flex;
      align-items: center;
      font-size: 0.8rem;
      font-weight: 600;

      svg {
        width: 16px;
        height: 16px;
      }
      &.up {
        color: var(--success);
      }
      &.down {
        color: var(--danger);
      }
    }
    .score {
      font-family: var(--font-display);
      font-size: 1.5rem;
      text-align: right;
    }
    @keyframes slide {
      from {
        transform: translateY(calc(var(--from) * (var(--row) + var(--gap))));
      }
    }
    @media (max-width: 480px) {
      .row {
        grid-template-columns: 22px 32px 1fr auto 34px 44px;
        gap: var(--space-2);
        padding: 0 var(--space-3);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .row.animate {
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
    return list.map((s, i) => ({
      s,
      name: this.players().get(s.uid)?.username ?? 'Player',
      change: rankChange(s),
      from: s.prevRank === null ? 0 : prevOrder.indexOf(s.uid) - i,
      points: points ? (points[s.uid] ?? 0) : null,
    }));
  });
}
