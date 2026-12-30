import { LucideDynamicIcon } from '@lucide/angular';
import { Copy, Crown, DoorOpen, Play, Share2, WifiOff } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DUEL_ROUND_OPTIONS, DuelRoom, DuelRounds, MAX_DUEL_PLAYERS, MIN_DUEL_PLAYERS, formatRank } from '@hangman/shared';
import { tierFor } from '../../stats/tiers';
import { DuelAvatarComponent } from './duel-avatar.component';

const ICONS = iconSet({ Copy, Crown, DoorOpen, Play, Share2, WifiOff });

/** Waiting room: the code to share and the rounds on one side, who's in on the other. */
@Component({
  selector: 'app-duel-lobby',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, LucideDynamicIcon],
  template: `
    <section class="room" aria-label="Room">
      <p class="kicker">Room code</p>
      <button type="button" class="code" [attr.aria-label]="'Room code ' + spelled() + '. Copy invite link'" title="Copy invite link" (click)="copyLink.emit()">
        @for (ch of chars(); track $index) {
          <span class="slot" [style.animation-delay.ms]="$index * 60">{{ ch }}</span>
        }
      </button>
      <div class="invite">
        <button type="button" class="btn btn--secondary btn--sm" (click)="copyLink.emit()"><svg [lucideIcon]="icons.Copy"></svg> Copy link</button>
        @if (canShare()) {
          <button type="button" class="btn btn--secondary btn--sm" (click)="share.emit()"><svg [lucideIcon]="icons.Share2"></svg> Share</button>
        }
      </div>
    </section>

    <section class="setup" aria-label="Setup">
      <div class="rounds">
        <span class="label" id="lobby-rounds">Rounds</span>
        @if (isHost()) {
          <div class="segmented" role="radiogroup" aria-labelledby="lobby-rounds">
            @for (n of roundOptions; track n) {
              <button type="button" role="radio" [attr.aria-checked]="room().rounds === n" [class.on]="room().rounds === n" (click)="configure.emit(n)">
                {{ n }}
              </button>
            }
          </div>
        } @else {
          <strong class="rounds__value">{{ room().rounds }}</strong>
        }
      </div>

      @if (isHost()) {
        <button type="button" class="btn btn--primary btn--block start" [disabled]="!canStart()" (click)="start.emit()">
          <svg [lucideIcon]="icons.Play"></svg> Start duel
        </button>
        <p class="hint">
          @if (canStart()) {
            Everyone in? Room locks once you start.
          } @else {
            Share the code: you need at least {{ min }} players.
          }
        </p>
      } @else {
        <p class="waiting" role="status">Waiting for the host to start<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></p>
      }
      <button type="button" class="btn btn--ghost btn--sm leave" (click)="leave.emit()"><svg [lucideIcon]="icons.DoorOpen"></svg> Leave room</button>
    </section>

    <section class="players" aria-labelledby="lobby-players">
      <header>
        <h2 id="lobby-players">Players</h2>
        <span class="seats" [attr.aria-label]="room().players.length + ' of ' + max + ' seats taken'">
          @for (taken of seats(); track $index) {
            <i [class.on]="taken"></i>
          }
          <b>{{ room().players.length }}/{{ max }}</b>
        </span>
      </header>
      <ul>
        @for (p of players(); track p.uid) {
          <li class="player" [class.away]="!p.connected" [class.me]="p.uid === meUid()">
            <app-duel-avatar [uid]="p.uid" [name]="p.username" [size]="46" />
            <span class="who">
              <span class="name">
                <span class="name__text">{{ p.username }}</span>
                @if (p.uid === room().hostUid) {
                  <svg [lucideIcon]="icons.Crown" class="crown" aria-label="Host"></svg>
                }
                @if (p.uid === meUid()) {
                  <span class="you-tag">you</span>
                }
              </span>
              <span class="tier-tag"><svg [lucideIcon]="p.tier.icon"></svg>{{ p.tier.name }}</span>
            </span>
            @if (!p.connected) {
              <span class="away-tag"><svg [lucideIcon]="icons.WifiOff"></svg> away</span>
            } @else {
              <span class="rank" [class.rank--none]="p.rank === null">
                <small>Rank</small>{{ p.rank === null ? '—' : '#' + formatRank(p.rank) }}
              </span>
            }
          </li>
        }
        @for (slot of emptySlots(); track $index) {
          <li class="player player--open" aria-hidden="true">
            <span class="ghost"></span>
            <span class="open">Open seat</span>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    @use 'breakpoints' as bp;

    // Phones: code, players, then setup. Desktop: code + setup on the left, players on the right, no scroll.
    :host {
      display: grid;
      grid-template-areas: 'room' 'players' 'setup';
      gap: var(--space-5);
      width: 100%;
      max-width: 480px;
      margin: 0 auto;

      @include bp.up(md) {
        grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
        grid-template-rows: auto 1fr;
        grid-template-areas: 'room players' 'setup players';
        align-items: start;
        gap: var(--space-5) var(--space-7);
        max-width: 920px;
        padding-top: var(--space-4);
      }
    }
    .kicker,
    .label {
      font-size: 0.7rem;
      font-weight: 600;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--text-muted);
    }
    .kicker {
      color: var(--accent);
    }

    // ---- room code + setup -------------------------------------------------------
    .room {
      grid-area: room;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-3);
      text-align: center;

      @include bp.up(md) {
        align-items: flex-start;
        text-align: left;
      }
    }
    // The code on hangman letter slots; clicking it copies the invite link.
    .code {
      display: flex;
      gap: 0.4rem;
      margin: var(--space-1) 0 var(--space-2);
      padding: 0;
      border: 0;
      background: none;
      cursor: copy;
    }
    .slot {
      display: inline-grid;
      place-items: end center;
      width: clamp(2.3rem, 10vw, 3rem);
      height: clamp(3rem, 13vw, 3.9rem);
      border-bottom: 3px solid var(--accent);
      font-family: var(--font-display);
      font-size: clamp(2.5rem, 11vw, 3.3rem);
      line-height: 1;
      color: var(--accent);
      animation: slot-in 0.4s var(--ease-out) both;
    }
    .invite {
      display: flex;
      gap: var(--space-2);
    }
    .setup {
      grid-area: setup;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding-top: var(--space-5);
      border-top: 1px solid var(--border);
    }
    .rounds {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);

      .segmented {
        flex: 0 1 200px;
      }
      &__value {
        font-family: var(--font-display);
        font-size: 2rem;
        font-weight: 400;
        line-height: 1;
        color: var(--accent);
      }
    }
    .start {
      min-height: 56px;
      margin-top: var(--space-2);
      font-family: var(--font-display);
      font-weight: 400;
      font-size: 1.5rem;
      letter-spacing: 0.12em;

      svg {
        fill: currentColor;
      }
    }
    .hint,
    .waiting {
      font-size: 0.85rem;
      text-align: center;
      color: var(--text-muted);
    }
    .waiting {
      margin-top: var(--space-2);
      padding: var(--space-3);
      border-radius: var(--radius-pill);
      background: var(--accent-soft);
      color: var(--text);
    }
    .dots {
      display: inline-flex;
      gap: 3px;
      margin-left: 4px;

      i {
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: var(--accent);
        animation: dot 1.2s ease-in-out infinite;

        &:nth-child(2) {
          animation-delay: 0.15s;
        }
        &:nth-child(3) {
          animation-delay: 0.3s;
        }
      }
    }
    .leave {
      align-self: center;
    }

    // ---- players -------------------------------------------------------------------
    .players {
      grid-area: players;

      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: var(--space-3);
      }
      h2 {
        font-size: 1.9rem;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
    }
    .seats {
      display: inline-flex;
      align-items: center;
      gap: 5px;

      i {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--surface-raised);
        box-shadow: inset 0 0 0 1px var(--border-strong);
        transition: background-color var(--duration);

        &.on {
          background: var(--accent);
          box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 50%, transparent);
        }
      }
      b {
        margin-left: var(--space-2);
        font-family: var(--font-display);
        font-size: 1.3rem;
        font-weight: 400;
        color: var(--text-muted);
      }
    }
    // Rows on hairlines, like the leaderboard.
    .player {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 72px;
      padding: var(--space-2) var(--space-3);
      border-top: 1px solid var(--border);
      animation: enter var(--duration) var(--ease-out);
      transition: opacity var(--duration);

      &.me {
        background: linear-gradient(90deg, var(--accent-soft), transparent 80%);
      }
      &.away {
        opacity: 0.5;
      }
    }
    .who {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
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
        font-size: 1.35rem;
        letter-spacing: 0.04em;
        line-height: 1.1;
        padding-top: 2px;
      }
    }
    .crown {
      flex: none;
      width: 16px;
      height: 16px;
      color: var(--accent);
    }
    .rank {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-family: var(--font-display);
      font-size: 1.6rem;
      line-height: 1;
      font-variant-numeric: tabular-nums;

      small {
        font-family: var(--font-body);
        font-size: 0.6rem;
        font-weight: 600;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--text-faint);
      }
      &--none {
        color: var(--text-faint);
      }
    }
    .away-tag {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: 0.78rem;
      color: var(--text-muted);

      svg {
        width: 14px;
        height: 14px;
      }
    }
    .player--open {
      animation: none;

      // Phones: one open seat is enough of a hint (the counter shows the rest).
      @include bp.down(md) {
        & ~ & {
          display: none;
        }
      }
    }
    .ghost {
      flex: none;
      width: 46px;
      height: 46px;
      border-radius: 50%;
      border: 2px dashed var(--border-strong);
      animation: breathe 2.4s ease-in-out infinite;
    }
    .open {
      font-size: 0.85rem;
      color: var(--text-faint);
    }
    @keyframes enter {
      from {
        opacity: 0;
        transform: translateX(16px);
      }
    }
    @keyframes slot-in {
      from {
        opacity: 0;
        transform: translateY(40%) scale(0.6);
      }
    }
    @keyframes dot {
      0%,
      100% {
        opacity: 0.25;
      }
      40% {
        opacity: 1;
      }
    }
    @keyframes breathe {
      50% {
        opacity: 0.45;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .player,
      .slot,
      .dots i,
      .ghost {
        animation: none;
      }
    }
  `,
})
export class DuelLobbyComponent {
  protected readonly formatRank = formatRank;
  protected readonly icons = ICONS;
  readonly room = input.required<DuelRoom>();
  readonly meUid = input<string | null>(null);
  readonly isHost = input(false);
  readonly canShare = input(false);

  readonly configure = output<DuelRounds>();
  readonly start = output<void>();
  readonly leave = output<void>();
  readonly copyLink = output<void>();
  readonly share = output<void>();

  protected readonly roundOptions = DUEL_ROUND_OPTIONS;
  protected readonly max = MAX_DUEL_PLAYERS;
  protected readonly min = MIN_DUEL_PLAYERS;

  protected readonly players = computed(() => this.room().players.map((p) => ({ ...p, tier: tierFor(p.roundsWon) })));
  protected readonly emptySlots = computed(() => Array.from({ length: Math.max(0, MAX_DUEL_PLAYERS - this.room().players.length) }));
  protected readonly canStart = computed(() => this.room().players.filter((p) => p.connected).length >= MIN_DUEL_PLAYERS);
  protected readonly chars = computed(() => [...this.room().code]);
  protected readonly seats = computed(() => Array.from({ length: MAX_DUEL_PLAYERS }, (_, i) => i < this.room().players.length));
  /** The code letter by letter, for screen readers. */
  protected readonly spelled = computed(() => [...this.room().code].join(' '));
}
