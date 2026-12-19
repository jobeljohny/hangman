import { LucideDynamicIcon } from '@lucide/angular';
import { Check, WifiOff, X } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DuelPlayer } from '@hangman/shared';
import { DuelAvatarComponent } from './duel-avatar.component';

const ICONS = iconSet({ Check, WifiOff, X });

/**
 * Opponents during a round: a pill per player with their state only (never their letters). Playing
 * players get a spinning accent ring, finished ones a tick or a cross, departed or offline ones fade.
 */
@Component({
  selector: 'app-opponent-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAvatarComponent, LucideDynamicIcon],
  host: { '[class.crowded]': 'players().length >= 3' },
  template: `
    @for (p of players(); track p.uid) {
      <div class="pill" [class]="'pill pill--' + state(p)" role="img" [attr.aria-label]="p.username + ': ' + label(p)">
        <span class="avatar">
          <app-duel-avatar [uid]="p.uid" [name]="p.username" [size]="28" />
          @switch (state(p)) {
            @case ('solved') {
              <span class="badge"><svg [lucideIcon]="icons.Check"></svg></span>
            }
            @case ('failed') {
              <span class="badge"><svg [lucideIcon]="icons.X"></svg></span>
            }
            @case ('away') {
              <span class="badge"><svg [lucideIcon]="icons.WifiOff"></svg></span>
            }
          }
        </span>
        <span class="text">
          <span class="name">{{ p.username }}</span>
          <span class="status">{{ short(p) }}</span>
        </span>
      </div>
    }
  `,
  styles: `
    @use 'breakpoints' as bp;

    :host {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    // Glassy pill with a gradient edge, like the home screen's links; the edge takes the player's state colour.
    .pill {
      --tone: var(--accent);
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      max-width: 180px;
      padding: 4px var(--space-3) 4px 4px;
      border: 1px solid transparent;
      border-radius: var(--radius-pill);
      background:
        linear-gradient(180deg, var(--surface-raised), var(--surface)) padding-box,
        linear-gradient(135deg, color-mix(in srgb, var(--tone) 55%, transparent), var(--border) 60%) border-box;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
      transition:
        opacity var(--duration),
        background var(--duration);

      &--solved {
        --tone: var(--success);
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.05),
          0 6px 18px -10px var(--success);
      }
      &--failed {
        --tone: var(--danger);
      }
      &--away,
      &--left {
        --tone: var(--text-faint);
        opacity: 0.45;
      }
      &--left .name {
        text-decoration: line-through;
      }
    }
    .avatar {
      position: relative;
      display: inline-flex;
      flex: none;
      border-radius: 50%;
    }
    // Still guessing: a comet ring circles the avatar.
    .pill--playing .avatar::after {
      content: '';
      position: absolute;
      inset: -3px;
      border-radius: 50%;
      background: conic-gradient(from 0deg, transparent 0 65%, var(--accent));
      -webkit-mask: radial-gradient(circle, transparent 15px, #000 15.5px);
      mask: radial-gradient(circle, transparent 15px, #000 15.5px);
      animation: spin 1.3s linear infinite;
    }
    .badge {
      position: absolute;
      right: -5px;
      bottom: -5px;
      display: grid;
      place-items: center;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      border: 2px solid var(--surface);
      background: var(--tone);
      color: #fff;
      animation: pop var(--duration) var(--ease-out);

      svg {
        width: 9px;
        height: 9px;
        stroke-width: 4;
      }
    }
    .text {
      display: flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.1;
    }
    .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--font-display);
      font-size: 1.02rem;
      letter-spacing: 0.04em;
      padding-top: 2px;
    }
    .status {
      font-size: 0.6rem;
      font-weight: 600;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--tone);
    }
    .pill--playing .status {
      color: var(--text-muted);
    }
    @include bp.down(sm) {
      :host(:not(.crowded)) .pill {
        max-width: 132px;
        padding-right: var(--space-2);
      }
    }
    // Phones with 3+ opponents: avatar + name only, one row; the state shows as the ring and badge.
    @include bp.down(md) {
      :host(.crowded) {
        flex-wrap: nowrap;
        gap: var(--space-3);

        .pill {
          flex-direction: column;
          gap: 4px;
          width: 60px;
          max-width: none;
          padding: 0;
          border: 0;
          background: none;
          box-shadow: none;
        }
        .avatar {
          box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px color-mix(in srgb, var(--tone) 70%, transparent);
        }
        .pill--playing .avatar {
          box-shadow: none;
        }
        .text {
          align-items: center;
          max-width: 100%;
        }
        .name {
          max-width: 100%;
          font-size: 0.85rem;
        }
        .status {
          display: none;
        }
      }
    }
    @keyframes spin {
      to {
        transform: rotate(1turn);
      }
    }
    @keyframes pop {
      from {
        transform: scale(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .pill--playing .avatar::after {
        animation: none;
        background: var(--accent);
        opacity: 0.6;
      }
      .badge {
        animation: none;
      }
    }
  `,
})
export class OpponentStripComponent {
  protected readonly icons = ICONS;
  readonly players = input.required<readonly DuelPlayer[]>();

  /** One visual state per pill; a departed player wins over everything, then being offline. */
  protected state(p: DuelPlayer): 'left' | 'away' | 'solved' | 'failed' | 'playing' {
    if (p.status === 'left') return 'left';
    if (!p.connected) return 'away';
    if (p.status === 'solved' || p.status === 'failed') return p.status;
    return 'playing';
  }

  protected short(p: DuelPlayer): string {
    switch (this.state(p)) {
      case 'left':
        return 'Left';
      case 'away':
        return 'Offline';
      case 'solved':
        return 'Solved';
      case 'failed':
        return 'Out';
      default:
        return 'Guessing…';
    }
  }

  protected label(p: DuelPlayer): string {
    if (p.status === 'left') return 'left the duel';
    if (!p.connected) return 'disconnected';
    if (p.status === 'solved') return 'solved it';
    if (p.status === 'failed') return 'failed';
    return 'still playing';
  }
}
