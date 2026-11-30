import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  concatMap,
  defer,
  map,
  retry,
  switchMap,
  tap,
  throwError,
  timer,
} from 'rxjs';
import { GUESSABLE_KEY } from '../../../core/config/game.config';
import { GameView } from '../../../core/models/game.model';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { achievementById } from '../../stats/achievements.data';
import { GameEvent } from '../game.types';
import { GameStateService } from './game-state.service';
import { GameTimerService } from './game-timer.service';

type RoundRequest = 'start' | 'next';

const errorCode = (err: unknown): string | undefined =>
  err instanceof HttpErrorResponse ? (err.error?.error as string | undefined) : undefined;

/**
 * Drives a run against the Worker API: starting rounds, sending guesses one at a
 * time, reporting timeouts and translating results into `GameEvent`s. The page
 * only renders state and reacts to events. Provided per game page.
 */
@Injectable()
export class GameSessionService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly state = inject(GameStateService);
  private readonly timer = inject(GameTimerService);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _events = new Subject<GameEvent>();
  readonly events$ = this._events.asObservable();

  /** True while a request that must not be interleaved with guesses is in flight. */
  readonly busy = signal(false);

  private readonly rounds$ = new Subject<RoundRequest>();
  /**
   * Guesses go out strictly one at a time: a guest's stateToken chains from one
   * response to the next, so parallel requests would drop guesses.
   */
  private readonly guesses$ = new Subject<string>();

  constructor() {
    // switchMap: a new "play again" cancels any round request still in flight.
    this.rounds$
      .pipe(
        switchMap((request) => this.requestRound(request)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    this.guesses$
      .pipe(
        concatMap((key) =>
          defer(() => (this.state.isActive() ? this.sendGuess(key) : EMPTY)).pipe(
            map((view) => ({ key, view })),
            catchError((err) => {
              this.onGuessError(key, err);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ key, view }) => this.onGuessResult(key, view));
  }

  /** Begins a brand new run. */
  start() {
    this.timer.stop();
    this.state.reset();
    this.busy.set(true);
    this.rounds$.next('start');
  }

  nextRound() {
    this.busy.set(true);
    this.rounds$.next('next');
  }

  guess(rawKey: string) {
    const key = rawKey.toLowerCase();
    const state = this.state;
    if (!GUESSABLE_KEY.test(key) || !state.isActive() || this.busy()) return;

    if (state.guessedKeys().includes(key)) {
      // Repeats never cost a life; answer locally without a round-trip.
      const wrong = state.wrongKeys().includes(key);
      this.emit({ type: 'feedback', feedback: { kind: wrong ? 'repeat-wrong' : 'repeat-correct', key } });
      return;
    }
    if (state.pendingKeys().has(key)) return;
    state.markPending(key);
    this.guesses$.next(key);
  }

  // ---- rounds ----------------------------------------------------------------
  /**
   * A new run waits for the Firebase session restore (so a reload doesn't start a
   * signed-in user as a guest) and, for signed-in users, for a username.
   */
  private requestRound(request: RoundRequest): Observable<unknown> {
    const view$ =
      request === 'start'
        ? this.auth.authReady$.pipe(
            tap(() => this.auth.needsUsername() && this.emit({ type: 'username-required' })),
            switchMap(() => this.auth.readyToPlay$),
            switchMap(() => this.api.startGame()),
          )
        : defer(() => this.api.nextRound(this.state.ref));

    return view$.pipe(
      tap((view) => this.beginRound(view)),
      catchError((err) => {
        this.fail(err);
        return EMPTY;
      }),
    );
  }

  private beginRound(view: GameView) {
    this.busy.set(false);
    this.announceAchievements(view);
    this.state.apply(view);
    this.state.clearPending();
    this.startTimer(view);
  }

  private startTimer(view: GameView) {
    const seconds = view.timeLeft > 0 ? view.timeLeft : view.roundSeconds;
    this.timer.start(seconds, view.roundSeconds, () => this.onTimeout());
  }

  // ---- guesses ---------------------------------------------------------------
  private sendGuess(key: string): Observable<GameView> {
    return defer(() => this.api.submitGuess({ key, ...this.state.ref })).pipe(
      // A 409 CONFLICT means a concurrent write (e.g. second tab); retry once with fresh state.
      retry({
        count: 1,
        delay: (err) => (errorCode(err) === 'CONFLICT' ? timer(150) : throwError(() => err)),
      }),
    );
  }

  private onGuessResult(key: string, view: GameView) {
    this.state.clearPending(key);
    this.state.apply(view);
    this.announceAchievements(view);

    if (view.outcome === 'correct' || view.outcome === 'wrong') {
      this.emit({ type: 'feedback', feedback: { kind: view.outcome, key } });
    } else if (view.outcome === 'repeat' && view.wrongKeys.includes(key)) {
      this.emit({ type: 'feedback', feedback: { kind: 'repeat-wrong', key } });
    }
    this.checkRoundOver(view);
  }

  private onGuessError(key: string, err: unknown) {
    this.state.clearPending(key);
    if (err instanceof HttpErrorResponse && errorCode(err) === 'ROUND_NOT_ACTIVE' && err.error?.status) {
      // Server already finished the round (e.g. timer); render its verdict.
      const view = err.error as GameView;
      this.state.apply(view);
      this.checkRoundOver(view);
      return;
    }
    this.fail(err);
  }

  // ---- timeout -----------------------------------------------------------------
  private onTimeout() {
    if (!this.state.isActive() || this.busy()) return;
    this.busy.set(true);
    defer(() => this.api.reportTimeout(this.state.ref))
      .pipe(
        // The client clock may run slightly ahead of the server's; wait as instructed.
        retry({
          count: 3,
          delay: (err) =>
            errorCode(err) === 'TOO_EARLY'
              ? timer(Math.max(100, Number((err as HttpErrorResponse).error.retryAfterMs) || 500))
              : throwError(() => err),
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (view) => {
          this.busy.set(false);
          this.state.apply(view);
          this.announceAchievements(view);
          this.checkRoundOver(view);
        },
        error: (err) => this.fail(err),
      });
  }

  /** One toast per unlock; a pile (e.g. a veteran's first game after the feature shipped) is summarised. */
  private announceAchievements(view: GameView) {
    const titles = (view.newAchievements ?? []).map((id) => achievementById(id)?.title).filter((t): t is string => !!t);
    if (titles.length === 0) return;
    if (titles.length <= 2) {
      titles.forEach((t) => this.toasts.achievement(t));
    } else {
      this.toasts.achievement(`${titles.length} new achievements. Check your stats!`, 'Achievements unlocked');
    }
  }

  // ---- outcomes ------------------------------------------------------------------
  private checkRoundOver(view: GameView) {
    if (view.status === 'round_won' || view.status === 'lost') {
      this.timer.stop();
      this.emit({ type: 'round-over', won: view.status === 'round_won' });
    }
  }

  private fail(err: unknown) {
    this.busy.set(false);
    this.timer.stop();
    const code = errorCode(err);
    if (code === 'SESSION_MISMATCH' || code === 'NO_SESSION') {
      this.emit({ type: 'abort', reason: 'session-replaced' });
    } else {
      console.error(err);
      this.emit({ type: 'abort', reason: 'error' });
    }
  }

  private emit(event: GameEvent) {
    this._events.next(event);
  }
}
