import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Subscription, interval } from 'rxjs';

const TICK_MS = 250;

/**
 * Per-round countdown towards a wall-clock deadline (the session's `deadline`), so it stays right
 * after the tab was throttled or the machine slept. Once it reaches zero it calls `onExpire` on every
 * tick until stopped; the session's `expire()` is idempotent and stops it by clearing the deadline.
 */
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

  run(deadline: number, total: number, onExpire: () => void) {
    this.stop();
    this.total.set(total);
    const tick = () => {
      const msLeft = deadline - Date.now();
      this.secondsLeft.set(Math.min(total, Math.max(0, Math.ceil(msLeft / 1000))));
      if (msLeft <= 0) onExpire();
    };
    tick();
    this.current = interval(TICK_MS).subscribe(tick);
  }

  stop() {
    this.current?.unsubscribe();
    this.current = undefined;
  }
}
