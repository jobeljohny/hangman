import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { STATS_SETTLE_MS } from '@hangman/shared';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { PLAYER_DATA_STALE_MS, PlayerDataStore } from './player-data.store';

describe('PlayerDataStore', () => {
  const user = signal<{ uid: string } | null>({ uid: 'u1' });
  const api = {
    getMyStats: vi.fn(() => of({ statistics: { roundsWon: 3 }, rank: 2 })),
    getMyAchievements: vi.fn(() => of([])),
    getLeaderboard: vi.fn(() => of([])),
  };
  let store: PlayerDataStore;

  beforeEach(() => {
    vi.useFakeTimers();
    Object.values(api).forEach((fn) => fn.mockClear());
    user.set({ uid: 'u1' });
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { user, isLoggedIn: () => !!user() } },
      ],
    });
    store = TestBed.inject(PlayerDataStore);
    TestBed.tick();
  });

  afterEach(() => vi.useRealTimers());

  it('serves fresh data from memory, and fetches again once it is stale', () => {
    store.ensureMyStats();
    store.ensureMyStats();
    expect(api.getMyStats).toHaveBeenCalledTimes(1);
    expect(store.myStats.value()?.rank).toBe(2);

    vi.advanceTimersByTime(PLAYER_DATA_STALE_MS + 1);
    store.ensureMyStats();
    expect(api.getMyStats).toHaveBeenCalledTimes(2);
  });

  it('a finished round invalidates stats, achievements and the leaderboard after the settle delay', () => {
    store.ensureMyStats();
    store.ensureMyAchievements();
    store.ensureLeaderboard();
    store.playedRecently();
    store.ensureMyStats();
    expect(api.getMyStats).toHaveBeenCalledTimes(1); // not yet recorded on the server

    vi.advanceTimersByTime(STATS_SETTLE_MS);
    store.ensureMyStats();
    store.ensureMyAchievements();
    store.ensureLeaderboard();
    expect(api.getMyStats).toHaveBeenCalledTimes(2);
    expect(api.getMyAchievements).toHaveBeenCalledTimes(2);
    expect(api.getLeaderboard).toHaveBeenCalledTimes(2);
  });

  it("forgets the player's data when the account changes", () => {
    store.ensureMyStats();
    expect(store.myStats.hasValue()).toBe(true);
    user.set({ uid: 'u2' });
    TestBed.tick();
    expect(store.myStats.hasValue()).toBe(false);
    expect(store.myStats.status()).toBe('idle');
  });

  it('keeps showing the previous value while it refreshes', () => {
    store.ensureMyStats();
    store.myStats.invalidate();
    store.ensureMyStats();
    expect(store.myStats.isLoading()).toBe(false);
    expect(store.myStats.hasValue()).toBe(true);
  });
});
