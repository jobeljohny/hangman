import { LucideDynamicIcon } from '@lucide/angular';
import { DoorOpen } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ROUND_SECONDS } from '@hangman/shared';

const ICONS = iconSet({ DoorOpen });

const LOW_SECONDS = 10;

/**
 * The solo game's HUD (round, clock, score and the draining time bar) for a duel round, with a leave
 * button tucked in front of the round counter. Shares the solo HUD's stylesheet so both stay identical.
 */
@Component({
  selector: 'app-duel-hud',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideDynamicIcon],
  template: `
    <div class="stats">
      <div class="start">
        <button type="button" class="btn-icon btn-icon--leave" aria-label="Leave duel" title="Leave duel" (click)="leave.emit()">
          <svg [lucideIcon]="icons.DoorOpen"></svg>
        </button>
        <div class="stat">
          <span class="label">Round</span>
          <strong class="value">{{ round() }}<small>/{{ rounds() }}</small></strong>
        </div>
      </div>
      <div class="clock" [class.low]="low()" role="timer" [attr.aria-label]="secondsLeft() + ' seconds left'">
        {{ clock() }}
      </div>
      <div class="stat stat--end">
        <span class="label">Score</span>
        <strong class="value">{{ score() }}</strong>
      </div>
    </div>
    <div class="track" aria-hidden="true">
      <div class="fill" [style.width.%]="100 - progress()" [style.background-color]="color()"></div>
    </div>
  `,
  styleUrls: ['../../game/components/game-hud/game-hud.component.scss'],
  styles: `
    .start {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    .value small {
      font-size: 0.65em;
      color: var(--text-muted);
    }
  `,
})
export class DuelHudComponent {
  protected readonly icons = ICONS;
  readonly round = input.required<number>();
  readonly rounds = input.required<number>();
  readonly score = input(0);
  readonly secondsLeft = input.required<number>();
  readonly leave = output<void>();

  protected readonly clock = computed(() => {
    const s = this.secondsLeft();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  protected readonly low = computed(() => this.secondsLeft() <= LOW_SECONDS);
  /** Elapsed share of the round, 0–100 (the solo timer's `progress`). */
  protected readonly progress = computed(() => (100 * (ROUND_SECONDS - Math.min(ROUND_SECONDS, this.secondsLeft()))) / ROUND_SECONDS);
  /** Remaining time fades from green to red, as in the solo game. */
  protected readonly color = computed(() => `hsl(${Math.round(140 * (1 - this.progress() / 100))} 75% 50%)`);
}
