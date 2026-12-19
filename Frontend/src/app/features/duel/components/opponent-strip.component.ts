import { LucideCheck, LucideX } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DuelPlayer } from '@hangman/shared';
import { DuelAvatarComponent } from './duel-avatar.component';

/**
 * Opponents during a round: avatar + state only (never their letters). Playing players blink softly,
 * finished ones get a tick or a cross, disconnected or departed players are dimmed.
 */
@Component({
  selector: 'app-opponent-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, LucideCheck, LucideX],
  template: `
    @for (p of players(); track p.uid) {
      <div
        class="opponent"
        [class]="'opponent opponent--' + p.status"
        [class.away]="!p.connected"
        [attr.aria-label]="p.username + ': ' + label(p)"
      >
        <span class="badge-wrap">
          <app-duel-avatar [uid]="p.uid" [name]="p.username" [size]="36" />
          @if (p.status === 'solved') {
            <span class="badge badge--solved"><svg lucideCheck></svg></span>
          } @else if (p.status === 'failed') {
            <span class="badge badge--failed"><svg lucideX></svg></span>
          }
        </span>
        <span class="name">{{ p.username }}</span>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      gap: var(--space-4);
    }
    .opponent {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-1);
      width: 64px;
      transition: opacity var(--duration);
    }
    .badge-wrap {
      position: relative;
      display: inline-flex;
    }
    .opponent--playing app-duel-avatar {
      animation: blink 1.4s ease-in-out infinite;
    }
    .opponent--left,
    .away {
      opacity: 0.35;
    }
    .opponent--left .name {
      text-decoration: line-through;
    }
    .badge {
      position: absolute;
      right: -4px;
      bottom: -4px;
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 2px solid var(--bg);
      color: #fff;
      animation: pop var(--duration) var(--ease-out);

      svg {
        width: 11px;
        height: 11px;
        stroke-width: 3.5;
      }
      &--solved {
        background: var(--success);
      }
      &--failed {
        background: var(--danger);
      }
    }
    .name {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 0.75rem;
      color: var(--text-muted);
    }
    @keyframes blink {
      50% {
        opacity: 0.45;
        transform: scale(0.94);
      }
    }
    @keyframes pop {
      from {
        transform: scale(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .opponent--playing app-duel-avatar,
      .badge {
        animation: none;
      }
    }
  `,
})
export class OpponentStripComponent {
  readonly players = input.required<readonly DuelPlayer[]>();

  protected label(p: DuelPlayer): string {
    if (p.status === 'left') return 'left the duel';
    if (!p.connected) return 'disconnected';
    if (p.status === 'solved') return 'solved it';
    if (p.status === 'failed') return 'failed';
    return 'still playing';
  }
}
