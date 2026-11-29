import { Component, computed, inject } from '@angular/core';
import { GameTimerService } from '../../../services/game-timer.service';

@Component({
  selector: 'app-progressbar',
  templateUrl: './progressbar.component.html',
  styleUrl: './progressbar.component.scss',
})
export class ProgressbarComponent {
  protected readonly value = inject(GameTimerService).progressValue;
  /** Fades from green (0%) to red (100%) as the round runs out. */
  protected readonly color = computed(() => {
    const v = this.value();
    return `rgb(${(255 * v) / 100},${255 - (255 * v) / 100},0)`;
  });
}
