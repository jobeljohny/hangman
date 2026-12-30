import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { Observable, Subject, firstValueFrom, switchMap, tap } from 'rxjs';
import {
  ApiError,
  ApiErrorCode,
  GameEvent,
  GameSession,
  ROUND_SECONDS,
  GuestRealtimeDeps,
  RealtimeDeps,
  achievementById,
  gameSocketUrl,
  guestSocketUrl,
} from '@hangman/shared';
import { baseUrl } from '../../../core/config/api.config';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { PlayerDataStore } from '../../../core/services/player-data.store';
import { ToastService } from '../../../core/services/toast.service';
import { GameStateService } from './game-state.service';
import { GameTimerService } from './game-timer.service';

/** How long a tab stays hidden before its game socket disconnects. */
const HIDDEN_DISCONNECT_MS = 30_000;

/** HttpClient observable → promise that rejects with the shared `ApiError` the session understands. */
function call<T>(request: Observable<T>): Promise<T> {
  return firstValueFrom(request).catch((err: unknown) => {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { error?: ApiErrorCode } | null;
      throw new ApiError(err.status, body?.error, body);
    }
    throw err;
  });
}

/**
 * Angular adapter over the shared `GameSession` (shared/src/game/session.ts), which drives a run:
 * the WebSocket for signed-in players (HTTP fallback), HTTP for guests, ordering, reconnects and
 * timeouts. This service only feeds its snapshot into signals (`GameStateService`), runs the
 * countdown (`GameTimerService`), shows achievement toasts and re-emits the other events for the
 * page. Provided per game page.
 */
@Injectable()
export class GameSessionService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly state = inject(GameStateService);
  private readonly timer = inject(GameTimerService);
  private readonly toasts = inject(ToastService);
  private readonly playerData = inject(PlayerDataStore);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _events = new Subject<GameEvent>();
  readonly events$ = this._events.asObservable();

  /** True while a request that must not be interleaved with guesses is in flight. */
  readonly busy = signal(false);

  private readonly session: GameSession;
  private deadline: number | null = null;

  constructor() {
    this.session = new GameSession({
      api: {
        startGame: () => call(this.api.startGame()),
        submitGuess: (ref, key) => call(this.api.submitGuess({ key, ...ref })),
        reportTimeout: (ref) => call(this.api.reportTimeout(ref)),
        nextRound: (ref) => call(this.api.nextRound(ref)),
      },
      realtime: this.realtimeDeps(),
      guestRealtime: this.guestRealtimeDeps(),
      waitUntilReady: () => this.waitUntilReady(),
    });
    const unsubscribe = this.session.subscribe(() => this.onSnapshot());
    const off = this.session.onEvent((event) => this.onEvent(event));
    this.onSnapshot();
    const stopWatchingVisibility = this.watchVisibility();
    inject(DestroyRef).onDestroy(() => {
      unsubscribe();
      off();
      stopWatchingVisibility();
      this.session.dispose();
    });
  }

  /** Begins a brand new run. */
  start() {
    void this.session.start();
  }

  nextRound() {
    void this.session.nextRound();
  }

  guess(rawKey: string) {
    this.session.guess(rawKey);
  }

  // ---- wiring ---------------------------------------------------------------------
  /**
   * A tab hidden for a while disconnects its socket (as the mobile app does in the background) and
   * reconnects with a fresh snapshot when it is shown again. The delay keeps a quick tab switch from
   * costing a reconnect.
   */
  private watchVisibility(): () => void {
    if (!this.browser) return () => undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(timer);
      if (this.document.visibilityState === 'hidden') {
        timer = setTimeout(() => this.session.setForeground(false), HIDDEN_DISCONNECT_MS);
      } else {
        this.session.setForeground(true);
      }
    };
    this.document.addEventListener('visibilitychange', onChange);
    return () => {
      clearTimeout(timer);
      this.document.removeEventListener('visibilitychange', onChange);
    };
  }

  /** Signed-in players play over the game WebSocket (browser only; guests and SSR use HTTP). */
  private realtimeDeps(): RealtimeDeps | undefined {
    if (!this.browser || typeof WebSocket === 'undefined') return undefined;
    return {
      enabled: () => this.auth.isSignedIn(),
      getTicket: () => call(this.api.getGameTicket()),
      url: (ticket) => gameSocketUrl(new URL(baseUrl, this.document.location.href).href, ticket),
      createSocket: (url) => new WebSocket(url),
    };
  }

  /**
   * Guests play over their own socket too: a guess is then a socket frame, not an HTTP request
   * (Worker requests are capped per day on the free plan). HTTP stays the fallback.
   */
  private guestRealtimeDeps(): GuestRealtimeDeps | undefined {
    if (!this.browser || typeof WebSocket === 'undefined') return undefined;
    return {
      url: () => guestSocketUrl(new URL(baseUrl, this.document.location.href).href),
      createSocket: (url) => new WebSocket(url),
    };
  }

  /**
   * A new run waits for the Firebase session restore (so a reload doesn't start a signed-in user as
   * a guest) and, for signed-in users, for a username.
   */
  private async waitUntilReady(): Promise<void> {
    await firstValueFrom(
      this.auth.authReady$.pipe(
        tap(() => this.auth.needsUsername() && this.emit({ type: 'username-required' })),
        switchMap(() => this.auth.readyToPlay$),
      ),
    );
  }

  private onSnapshot() {
    const snapshot = this.session.getSnapshot();
    this.state.sync(snapshot);
    this.busy.set(snapshot.busy);
    if (snapshot.deadline === this.deadline) return;
    this.deadline = snapshot.deadline;
    if (snapshot.deadline === null) this.timer.stop();
    else
      this.timer.run(snapshot.deadline, snapshot.view?.roundSeconds ?? ROUND_SECONDS, () => void this.session.expire());
  }

  private onEvent(event: GameEvent) {
    if (event.type === 'achievements') return this.announceAchievements(event.ids);
    // A saved round changed the player's stats (and maybe the leaderboard).
    if (event.type === 'round-over' && !this.session.getSnapshot().isGuestRun) this.playerData.playedRecently();
    this.emit(event);
  }

  /** One toast per unlock; a pile (e.g. a veteran's first game after the feature shipped) is summarised. */
  private announceAchievements(ids: string[]) {
    const titles = ids.map((id) => achievementById(id)?.title).filter((t): t is string => !!t);
    if (titles.length === 0) return;
    if (titles.length <= 2) {
      titles.forEach((t) => this.toasts.achievement(t));
    } else {
      this.toasts.achievement(`${titles.length} new achievements. Check your stats!`, 'Achievements unlocked');
    }
  }

  private emit(event: GameEvent) {
    this._events.next(event);
  }
}
