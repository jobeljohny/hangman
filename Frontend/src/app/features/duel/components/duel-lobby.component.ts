import { LucideCopy, LucideCrown, LucideDoorOpen, LucideDynamicIcon, LucidePlay, LucideShare2, LucideWifiOff } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DUEL_ROUND_OPTIONS, DuelRoom, DuelRounds, MAX_DUEL_PLAYERS, MIN_DUEL_PLAYERS } from '@hangman/shared';
import { tierFor } from '../../stats/tiers';
import { DuelAvatarComponent } from './duel-avatar.component';

/** Waiting room: the code to share, who's in, and (for the host) rounds + start. */
@Component({
  selector: 'app-duel-lobby',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, LucideCopy, LucideShare2, LucideCrown, LucidePlay, LucideDoorOpen, LucideWifiOff, LucideDynamicIcon],
  template: `
    <section class="invite card">
      <p class="label">Room code</p>
      <p class="code" [attr.aria-label]="'Room code ' + spelled()">{{ room().code }}</p>
      <div class="invite__actions">
        <button type="button" class="btn btn--secondary btn--sm" (click)="copyLink.emit()"><svg lucideCopy></svg> Copy link</button>
        @if (canShare()) {
          <button type="button" class="btn btn--secondary btn--sm" (click)="share.emit()"><svg lucideShare2></svg> Share</button>
        }
      </div>
    </section>

    <section class="players">
      <h2>Players <span>{{ room().players.length }}/{{ max }}</span></h2>
      <ul>
        @for (p of players(); track p.uid) {
          <li [class.away]="!p.connected" [class.me]="p.uid === meUid()">
            <app-duel-avatar [uid]="p.uid" [name]="p.username" [size]="40" />
            <span class="who">
              <strong>
                {{ p.username }}
                @if (p.uid === room().hostUid) {
                  <svg lucideCrown class="crown" aria-label="Host"></svg>
                }
              </strong>
              <span class="meta">
                <svg [lucideIcon]="p.tier.icon"></svg>{{ p.tier.name }} · {{ p.rank === null ? 'Unranked' : '#' + p.rank }}
              </span>
            </span>
            @if (!p.connected) {
              <span class="status"><svg lucideWifiOff></svg> away</span>
            }
          </li>
        }
        @for (slot of emptySlots(); track $index) {
          <li class="empty">Waiting for a player…</li>
        }
      </ul>
    </section>

    <section class="setup card">
      <p class="label">Rounds</p>
      @if (isHost()) {
        <div class="segmented" role="radiogroup" aria-label="Rounds">
          @for (n of roundOptions; track n) {
            <button type="button" role="radio" [attr.aria-checked]="room().rounds === n" [class.on]="room().rounds === n" (click)="configure.emit(n)">
              {{ n }}
            </button>
          }
        </div>
        <button type="button" class="btn btn--primary btn--block start" [disabled]="!canStart()" (click)="start.emit()">
          <svg lucidePlay></svg> Start duel
        </button>
        @if (!canStart()) {
          <p class="hint">Share the code: you need at least {{ min }} players.</p>
        }
      } @else {
        <p class="rounds">{{ room().rounds }} rounds</p>
        <p class="hint">Waiting for the host to start…</p>
      }
    </section>

    <button type="button" class="btn btn--ghost btn--sm leave" (click)="leave.emit()"><svg lucideDoorOpen></svg> Leave room</button>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      width: 100%;
      max-width: 480px;
      margin: 0 auto;
    }
    .card {
      padding: var(--space-5);
    }
    .label {
      margin: 0 0 var(--space-2);
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
    }
    .invite {
      text-align: center;

      &__actions {
        display: flex;
        justify-content: center;
        gap: var(--space-2);
      }
    }
    .code {
      margin: 0 0 var(--space-3);
      font-family: var(--font-display);
      font-size: clamp(2.6rem, 12vw, 3.6rem);
      line-height: 1;
      letter-spacing: 0.18em;
      color: var(--accent);
      user-select: all;
    }
    .players {
      h2 {
        display: flex;
        justify-content: space-between;
        margin: 0 0 var(--space-2);
        font-size: 1rem;

        span {
          color: var(--text-muted);
          font-weight: 400;
        }
      }
      ul {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        min-height: 60px;
        padding: var(--space-2) var(--space-3);
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        background: var(--surface);
        animation: enter var(--duration) var(--ease-out);

        &.me {
          border-color: var(--accent);
        }
        &.away {
          opacity: 0.5;
        }
        &.empty {
          justify-content: center;
          border-style: dashed;
          background: transparent;
          color: var(--text-faint);
          font-size: 0.85rem;
          animation: none;
        }
      }
    }
    .who {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;

      strong {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .crown {
      width: 16px;
      height: 16px;
      color: var(--accent);
    }
    .meta,
    .status {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: 0.8rem;
      color: var(--text-muted);

      svg {
        width: 14px;
        height: 14px;
      }
    }
    .segmented {
      margin-bottom: var(--space-4);
    }
    .rounds {
      margin: 0;
      font-family: var(--font-display);
      font-size: 1.8rem;
    }
    .start {
      min-height: 52px;
      font-family: var(--font-display);
      font-size: 1.4rem;
      letter-spacing: 0.1em;
    }
    .hint {
      margin: var(--space-2) 0 0;
      font-size: 0.85rem;
      text-align: center;
      color: var(--text-muted);
    }
    .leave {
      align-self: center;
    }
    @keyframes enter {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
    }
  `,
})
export class DuelLobbyComponent {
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
  /** The code letter by letter, for screen readers. */
  protected readonly spelled = computed(() => [...this.room().code].join(' '));
}
