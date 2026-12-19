import { LucideDynamicIcon } from '@lucide/angular';
import { Crown, DoorOpen, RotateCcw, Trophy } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DuelPlayer, DuelResult } from '@hangman/shared';
import { DuelAvatarComponent } from './duel-avatar.component';
import { DuelStandingsComponent } from './duel-standings.component';

const ICONS = iconSet({ Crown, DoorOpen, RotateCcw, Trophy });

/** End of the duel: the winner crowned (or a shared win), final standings, rematch for the host. */
@Component({
  selector: 'app-duel-final',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, DuelStandingsComponent, LucideDynamicIcon],
  template: `
    <div class="champ" aria-hidden="true">
      @if (winner(); as w) {
        <svg [lucideIcon]="icons.Crown" class="champ__crown"></svg>
        <app-duel-avatar [uid]="w.uid" [name]="w.username" [size]="96" />
      } @else {
        <svg [lucideIcon]="icons.Trophy" class="champ__trophy"></svg>
      }
    </div>
    <p class="eyebrow">Duel over</p>
    @if (winner(); as w) {
      <h2>{{ w.uid === meUid() ? 'You win!' : w.username + ' wins!' }}</h2>
    } @else if (result().shared) {
      <h2>Shared win!</h2>
      <p class="note">A tie for first: nobody gets the duel win.</p>
    } @else {
      <h2>That's a wrap</h2>
    }
    @if (myPlace(); as place) {
      @if (place.rank !== 1 || place.left) {
        <p class="note">You finished #{{ place.rank }} with {{ place.score }} points.</p>
      }
    }

    <app-duel-standings [standings]="result().standings" [players]="players()" [meUid]="meUid()" [animate]="true" />

    <div class="actions">
      @if (isHost()) {
        <button type="button" class="btn btn--primary rematch" (click)="rematch.emit()"><svg [lucideIcon]="icons.RotateCcw"></svg> Rematch</button>
      } @else {
        <p class="note">Waiting for the host to start a rematch…</p>
      }
      <button type="button" class="btn btn--ghost" (click)="leave.emit()"><svg [lucideIcon]="icons.DoorOpen"></svg> Leave</button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-4);
      width: 100%;
      max-width: 560px;
      margin-inline: auto;
      padding-top: var(--space-5);
    }
    .eyebrow {
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: var(--accent);
    }
    h2 {
      margin-top: calc(var(--space-2) * -1);
      font-size: clamp(2.8rem, 10vw, 3.8rem);
      line-height: 1;
      text-align: center;
    }
    .note {
      text-align: center;
      color: var(--text-muted);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: var(--space-2) var(--space-3);
      margin-top: var(--space-3);
    }
    .rematch {
      min-height: 52px;
      padding: 0 var(--space-6);
      font-family: var(--font-display);
      font-weight: 400;
      font-size: 1.35rem;
      letter-spacing: 0.1em;
    }

    // The winner, crowned, in a soft glow.
    .champ {
      position: relative;
      display: grid;
      place-items: center;
      margin-bottom: var(--space-2);
      padding-top: var(--space-5);
      animation: punch 650ms var(--ease-out) both;

      &::before {
        content: '';
        position: absolute;
        inset: -30px;
        border-radius: 50%;
        background: radial-gradient(circle, var(--bg-glow), transparent 65%);
        z-index: -1;
      }
      app-duel-avatar {
        box-shadow:
          0 0 0 4px var(--bg),
          0 0 0 6px var(--accent),
          0 0 40px color-mix(in srgb, var(--accent) 45%, transparent);
      }
      &__crown {
        position: absolute;
        top: 0;
        width: 40px;
        height: 40px;
        color: #f5c542;
        fill: color-mix(in srgb, #f5c542 35%, transparent);
        transform: rotate(-12deg) translate(-6px, -4px);
        filter: drop-shadow(0 4px 10px rgba(245, 197, 66, 0.45));
      }
      &__trophy {
        width: 64px;
        height: 64px;
        color: var(--accent);
      }
    }
    @keyframes punch {
      from {
        opacity: 0;
        transform: scale(1.4);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .champ {
        animation: none;
      }
    }
  `,
})
export class DuelFinalComponent {
  protected readonly icons = ICONS;
  readonly result = input.required<DuelResult>();
  readonly players = input.required<ReadonlyMap<string, DuelPlayer>>();
  readonly meUid = input<string | null>(null);
  readonly isHost = input(false);
  readonly rematch = output<void>();
  readonly leave = output<void>();

  /** The sole winner, or null on a shared win / no winner. */
  protected readonly winner = computed(() => {
    const uid = this.result().winnerUid;
    return uid ? (this.players().get(uid) ?? null) : null;
  });
  protected readonly myPlace = computed(() => this.result().standings.find((s) => s.uid === this.meUid()) ?? null);
}
