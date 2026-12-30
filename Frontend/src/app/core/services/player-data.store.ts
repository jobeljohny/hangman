import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import type { Observable, Subscription } from 'rxjs';
import { STATS_SETTLE_MS, type LeaderboardEntry, type UnlockedAchievement, type UserStat } from '@hangman/shared';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

/** Data younger than this is served from memory without a request (the mobile app uses the same 30 s). */
export const PLAYER_DATA_STALE_MS = 30_000;

type Status = 'idle' | 'loading' | 'reloading' | 'resolved' | 'error';

/**
 * One piece of server data shared by every component that shows it: fetched once, kept in memory,
 * re-fetched only when it is older than `PLAYER_DATA_STALE_MS` or was invalidated by something that
 * changed it (a finished round or duel). Stale data stays on screen while it refreshes.
 * Exposes the part of Angular's resource API the pages use (`value`, `isLoading`, `error`, `reload`...).
 */
export class CachedQuery<T> {
  private readonly _value = signal<T | undefined>(undefined);
  private readonly _error = signal<unknown>(undefined);
  private readonly _status = signal<Status>('idle');
  private fetchedAt = 0;
  private stale = false;
  private inFlight: Subscription | null = null;
  /** Bumped by `clear()`, so a response to a request from before it is dropped. */
  private generation = 0;

  readonly value = this._value.asReadonly();
  readonly error = this._error.asReadonly();
  readonly status = this._status.asReadonly();
  /** True only while nothing can be shown yet (a refresh keeps the previous value on screen). */
  readonly isLoading = computed(() => this._status() === 'loading');
  readonly hasValue = computed(() => this._value() !== undefined);

  constructor(private readonly fetch: () => Observable<T>) {}

  /** Loads the data unless a fresh copy is in memory (or already on its way). */
  ensure() {
    if (this.inFlight) return;
    const fresh = this._value() !== undefined && !this.stale && Date.now() - this.fetchedAt < PLAYER_DATA_STALE_MS;
    if (!fresh) this.load();
  }

  /** Loads it now (a "Try again" button). */
  reload() {
    this.inFlight?.unsubscribe();
    this.inFlight = null;
    this.load();
  }

  /** It changed on the server: the next `ensure()` fetches it. */
  invalidate() {
    this.stale = true;
  }

  /** Forgets it (sign-out, another account). */
  clear() {
    this.generation++;
    this.inFlight?.unsubscribe();
    this.inFlight = null;
    this._value.set(undefined);
    this._error.set(undefined);
    this._status.set('idle');
    this.fetchedAt = 0;
    this.stale = false;
  }

  private load() {
    const generation = this.generation;
    this._status.set(this._value() === undefined ? 'loading' : 'reloading');
    this._error.set(undefined);
    this.stale = false;
    const subscription = this.fetch().subscribe({
      next: (value) => {
        if (generation !== this.generation) return;
        this._value.set(value);
        this.fetchedAt = Date.now();
        this._status.set('resolved');
      },
      error: (err: unknown) => {
        if (generation !== this.generation) return;
        this.inFlight = null;
        this._error.set(err);
        this._status.set('error');
      },
      complete: () => {
        if (generation === this.generation) this.inFlight = null;
      },
    });
    // A source that finished synchronously has already run `complete`: nothing is in flight.
    if (!subscription.closed) this.inFlight = subscription;
  }
}

/**
 * The signed-in player's stats and achievements and the public leaderboard, shared across pages so
 * moving between Leaderboard, Stats and Titles doesn't fetch the same data again. Pages call
 * `ensure()` when they show; finished rounds and duels invalidate what they changed.
 */
@Injectable({ providedIn: 'root' })
export class PlayerDataStore {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private settleTimer?: ReturnType<typeof setTimeout>;

  readonly myStats = new CachedQuery<UserStat>(() => this.api.getMyStats());
  readonly myAchievements = new CachedQuery<UnlockedAchievement[]>(() => this.api.getMyAchievements());
  readonly leaderboard = new CachedQuery<LeaderboardEntry[]>(() => this.api.getLeaderboard());

  constructor() {
    // Everything under "my" belongs to one account: drop it when the signed-in user changes.
    let uid: string | null = null;
    effect(() => {
      const next = this.auth.user()?.uid ?? null;
      if (next === uid) return;
      uid = next;
      untracked(() => {
        this.myStats.clear();
        this.myAchievements.clear();
      });
    });
  }

  /** Loads the player's stats (signed-in, browser only). */
  ensureMyStats() {
    if (this.browser && this.auth.isLoggedIn()) this.myStats.ensure();
  }

  ensureMyAchievements() {
    if (this.browser && this.auth.isLoggedIn()) this.myAchievements.ensure();
  }

  ensureLeaderboard() {
    if (this.browser) this.leaderboard.ensure();
  }

  /**
   * A saved round or a duel just ended: stats, achievements and the leaderboard changed. The result
   * reaches the player before it is recorded, so the data is marked stale a moment later.
   */
  playedRecently() {
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.myStats.invalidate();
      this.myAchievements.invalidate();
      this.leaderboard.invalidate();
    }, STATS_SETTLE_MS);
  }
}
