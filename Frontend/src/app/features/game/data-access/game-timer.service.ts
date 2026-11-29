import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Subscription, timer } from 'rxjs';

/** Per-round countdown. Ticks once a second and calls `onExpire` when it reaches zero. */
@Injectable()
export class GameTimerService {
  private current?: Subscription;

  readonly total = signal(60);
  readonly secondsLeft = signal(60);
  /** Percentage of the round that has elapsed (0-100). */
  readonly progress = computed(() => (100 * (this.total() - this.secondsLeft())) / this.total());
  readonly isLow = computed(() => this.secondsLeft() <= 10);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  start(seconds: number, total: number, onExpire: () => void) {
    this.stop();
    this.total.set(total);
    this.secondsLeft.set(seconds);
    this.current = timer(1000, 1000).subscribe((tick) => {
      const left = Math.max(0, seconds - (tick + 1));
      this.secondsLeft.set(left);
      if (left === 0) {
        this.stop();
        onExpire();
      }
    });
  }

  stop() {
    this.current?.unsubscribe();
    this.current = undefined;
  }
}
