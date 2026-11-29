import { Injectable, signal } from '@angular/core';
import { Subject, map, take, takeUntil, timer } from 'rxjs';
import { GameConfig } from '../enums/config';

@Injectable({
  providedIn: 'root',
})
export class GameTimerService {
  /** Percentage of the round that has elapsed (0-100). */
  readonly progressValue = signal(0);
  readonly timeRemaining = signal(0);
  private timerDestroy$ = new Subject<void>();
  private timeOutFn!: () => void;

  start() {
    this.stop();
    this.timerDestroy$ = new Subject<void>();
    this.progressValue.set(0);
    timer(0, 1000)
      .pipe(
        // 60, 59, ... 0: the timeout fires after the full 60 s, matching the server clock.
        take(GameConfig.GAME_TIME + 1),
        takeUntil(this.timerDestroy$),
        map((elapsed) => GameConfig.GAME_TIME - elapsed),
      )
      .subscribe((secondsLeft) => {
        this.updateProgress(secondsLeft);
        if (secondsLeft <= 0) this.timeOutFn();
      });
  }

  stop() {
    this.timerDestroy$.next();
  }

  updateProgress(timeLeft: number) {
    this.timeRemaining.set(timeLeft);
    this.progressValue.set((100 * (GameConfig.GAME_TIME - timeLeft)) / GameConfig.GAME_TIME);
  }

  setTimeOutFn(fn: () => void) {
    this.timeOutFn = fn;
  }
}
