import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../data-access/game-state.service';
import { GameTimerService } from '../../data-access/game-timer.service';

/** Round, score and the countdown for the current round. */
@Component({
  selector: 'app-game-hud',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stats">
      <div class="stat">
        <span class="label">Round</span>
        <strong class="value">{{ game.round() }}</strong>
      </div>
      <div class="clock" [class.low]="timer.isLow()" role="timer" [attr.aria-label]="timer.secondsLeft() + ' seconds left'">
        {{ clock() }}
      </div>
      <div class="stat stat--end">
        <span class="label">Score</span>
        <strong class="value">{{ game.score() }}</strong>
      </div>
    </div>
    <div class="track" aria-hidden="true">
      <div class="fill" [style.width.%]="100 - timer.progress()" [style.background-color]="color()"></div>
    </div>
  `,
  styleUrl: './game-hud.component.scss',
})
export class GameHudComponent {
  protected readonly game = inject(GameStateService);
  protected readonly timer = inject(GameTimerService);

  protected readonly clock = computed(() => {
    const s = this.timer.secondsLeft();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  /** Remaining time fades from green to red. */
  protected readonly color = computed(() => `hsl(${Math.round(140 * (1 - this.timer.progress() / 100))} 75% 50%)`);
}
