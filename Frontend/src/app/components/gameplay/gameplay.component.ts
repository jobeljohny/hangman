import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { EMPTY, Observable, Subject, Subscription, catchError, concatMap, defer, map, retry, take, throwError, timer } from 'rxjs';
import { AuthDialogService } from 'src/app/services/auth-dialog.service';
import { Result, Vals } from 'src/app/enums/config';
import { GameView } from 'src/app/Models/game.model';
import { ApiService } from 'src/app/services/api.service';
import { AuthService } from 'src/app/services/auth.service';
import { GameRoundService } from 'src/app/services/game-round.service';
import { GameStateService } from 'src/app/services/game-state.service';
import { GameTimerService } from 'src/app/services/game-timer.service';
import { ThemeService } from 'src/app/services/theme.service';
import { ToasterService } from 'src/app/services/toaster.service';
import { ResultModalComponent, ResultModalData } from './result-modal/result-modal.component';
import { KeyStates } from 'src/app/Classes/key-states';

const KEY_RE = /^[a-z0-9]$/;

@Component({
  selector: 'app-gameplay',
  templateUrl: './gameplay.component.html',
  styleUrls: ['./gameplay.component.scss'],
})
export class GameplayComponent implements OnInit, OnDestroy {
  pressedKey = '';
  panelMsgType = -1;
  guessBlinker: string = Vals.NORMAL;
  errorBlinker: string = Vals.NORMAL;
  isKeyboardVisible: boolean = true;

  /** Keys sent to the server but not answered yet (dedupes double taps). */
  private pendingKeys = new Set<string>();
  /**
   * Guesses are sent strictly one at a time: a guest's stateToken chains from
   * one response to the next, so parallel requests would drop guesses.
   */
  private guesses$ = new Subject<string>();
  private subs = new Subscription();
  private busy = false; // start / next-round / timeout in flight

  constructor(
    private gameRound: GameRoundService,
    private router: Router,
    private theme: ThemeService,
    private dialog: MatDialog,
    private timer: GameTimerService,
    private gameState: GameStateService,
    private api: ApiService,
    private auth: AuthService,
    private authDialogs: AuthDialogService,
    private toaster: ToasterService,
  ) {}

  ngOnInit(): void {
    this.timer.setTimeOutFn(() => this.onTimeout());
    this.loadKeypadToggleState();
    this.subs.add(
      this.guesses$
        .pipe(
          concatMap((key) =>
            defer(() => (this.gameState.isActive ? this.sendGuess(key) : EMPTY)).pipe(
              map((view) => ({ key, view })),
              catchError((err) => {
                this.onGuessError(key, err);
                return EMPTY;
              }),
            ),
          ),
        )
        .subscribe(({ key, view }) => this.onGuessResult(key, view)),
    );
    this.startGame();
  }

  private loadKeypadToggleState() {
    if (window.innerWidth >= 576) {
      const state = localStorage.getItem('keyboardToggleState');
      this.isKeyboardVisible = state === 'true';
      if (state === null) {
        this.isKeyboardVisible = false;
      }
    }
  }
  toggleKeyboardVisibility(vilisbility: boolean) {
    this.isKeyboardVisible = vilisbility;
  }
  get isDarkMode() {
    return this.theme.isDarkMode;
  }

  get game(): GameStateService {
    return this.gameState;
  }

  get keys(): KeyStates {
    return this.gameRound.keyMap;
  }

  get isDigitPresent() {
    return this.gameState.hasDigit;
  }

  // ---- lifecycle of a run -------------------------------------------------
  /**
   * Waits for the Firebase session restore (so a reload doesn't start a signed-in
   * user as a guest) and, for signed-in users, for a username: no game starts without one.
   */
  startGame(): void {
    this.timer.stop();
    this.gameState.reset();
    this.pendingKeys.clear();
    this.setPanelMsg(-1, '');
    this.busy = true;
    this.subs.add(
      this.auth.authReady$.subscribe(() => {
        if (this.auth.needsUsername) {
          this.toaster.chooseUsernameToPlay();
          this.authDialogs.openOnboarding();
        }
        this.subs.add(
          this.auth.readyToPlay$.subscribe(() =>
            this.api.startGame().subscribe({
              next: (view) => this.beginRound(view),
              error: (err) => this.onFatal(err),
            }),
          ),
        );
      }),
    );
  }

  private beginRound(view: GameView) {
    this.busy = false;
    this.gameState.apply(view);
    this.gameRound.sync(view.guessedKeys);
    this.pendingKeys.clear();
    this.setPanelMsg(-1, '');
    this.timer.start();
  }

  goToNextRound() {
    this.busy = true;
    this.api.nextRound(this.gameState.ref).subscribe({
      next: (view) => this.beginRound(view),
      error: (err) => this.onFatal(err),
    });
  }

  // ---- input --------------------------------------------------------------
  @HostListener('document:keydown', ['$event'])
  onKeyPress(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return; // e.g. Cmd+R
    if (this.dialog.openDialogs.length) return; // typing in login/onboarding dialogs
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    // Lower-case so Shift / Caps Lock no longer drop guesses.
    const key = (event.key ?? '').toLowerCase();
    if (!KEY_RE.test(key)) return;
    this.process(key);
  }

  process(key: string) {
    key = key.toLowerCase();
    if (!KEY_RE.test(key) || !this.gameState.isActive || this.busy) return;
    if (this.gameState.guessedKeys.includes(key)) {
      // Repeats never cost a life; answer locally without a round-trip.
      if (this.gameState.wrongKeys.includes(key)) {
        this.blink('ERROR_BUFFER', Vals.ERROR);
        this.setPanelMsg(Vals.ERRORLIST_MSG, key);
      } else {
        this.blink('GUESSER', Vals.CORRECT);
        this.setPanelMsg(Vals.CORRECT_MSG, key);
      }
      return;
    }
    if (this.pendingKeys.has(key)) return;
    this.pendingKeys.add(key);
    this.gameRound.keyMap.disableKey(key); // optimistic
    this.guesses$.next(key);
  }

  private sendGuess(key: string): Observable<GameView> {
    return defer(() => this.api.submitGuess({ key, ...this.gameState.ref })).pipe(
      // A 409 CONFLICT means a concurrent write (e.g. second tab); retry once with fresh state.
      retry({
        count: 1,
        delay: (err) =>
          err instanceof HttpErrorResponse && err.error?.error === 'CONFLICT' ? timer(150) : throwError(() => err),
      }),
    );
  }

  private onGuessResult(key: string, view: GameView) {
    this.pendingKeys.delete(key);
    this.gameState.apply(view);
    this.gameRound.sync(view.guessedKeys);
    switch (view.outcome) {
      case 'correct':
        this.blink('GUESSER', Vals.CORRECT);
        this.setPanelMsg(Vals.CORRECT_MSG, key);
        break;
      case 'wrong':
        this.blink('GUESSER', Vals.ERROR);
        this.setPanelMsg(Vals.INCORRECT_MSG, key);
        break;
      case 'repeat':
        if (view.wrongKeys.includes(key)) {
          this.blink('ERROR_BUFFER', Vals.ERROR);
          this.setPanelMsg(Vals.ERRORLIST_MSG, key);
        }
        break;
    }
    this.checkRoundOver(view);
  }

  private onGuessError(key: string, err: unknown) {
    this.pendingKeys.delete(key);
    const code = err instanceof HttpErrorResponse ? err.error?.error : undefined;
    if (code === 'ROUND_NOT_ACTIVE' && err instanceof HttpErrorResponse && err.error?.status) {
      // Server already finished the round (e.g. timer); render its verdict.
      this.gameState.apply(err.error as GameView);
      this.checkRoundOver(err.error as GameView);
      return;
    }
    this.gameRound.enable(key);
    this.onFatal(err);
  }

  private onTimeout() {
    if (!this.gameState.isActive || this.busy) return;
    this.busy = true;
    defer(() => this.api.reportTimeout(this.gameState.ref))
      .pipe(
        // The client clock may run slightly ahead of the server's; wait as instructed.
        retry({
          count: 3,
          delay: (err) =>
            err instanceof HttpErrorResponse && err.error?.error === 'TOO_EARLY'
              ? timer(Math.max(100, Number(err.error.retryAfterMs) || 500))
              : throwError(() => err),
        }),
      )
      .subscribe({
        next: (view) => {
          this.busy = false;
          this.gameState.apply(view);
          this.checkRoundOver(view);
        },
        error: (err) => this.onFatal(err),
      });
  }

  private checkRoundOver(view: GameView) {
    if (view.status === 'round_won') {
      this.timer.stop();
      this.showModal(true);
    } else if (view.status === 'lost') {
      this.timer.stop();
      this.showModal(false);
    }
  }

  private onFatal(err: unknown) {
    this.busy = false;
    const code = err instanceof HttpErrorResponse ? err.error?.error : undefined;
    if (code === 'SESSION_MISMATCH' || code === 'NO_SESSION') {
      this.toaster.sessionReplaced();
    } else {
      console.error(err);
      this.toaster.gameError();
    }
    this.timer.stop();
    this.router.navigate(['/']);
  }

  // ---- presentation -------------------------------------------------------
  setPanelMsg(type: any, value: string) {
    this.pressedKey = value;
    this.panelMsgType = type;
  }

  blink(entity: string, blinker: string) {
    switch (entity) {
      case 'GUESSER':
        this.guessBlinker = blinker;
        setTimeout(() => (this.guessBlinker = Vals.WHITE), Vals.BLINK_TIMER);
        break;
      case 'ERROR_BUFFER':
        this.errorBlinker = blinker;
        setTimeout(() => (this.errorBlinker = Vals.WHITE), Vals.BLINK_TIMER);
        break;
    }
  }

  showModal(isWin: boolean) {
    const g = this.gameState;
    const data: ResultModalData = {
      round: g.Round,
      name: g.answer,
      isWin,
      score: g.Score,
      roundsWon: g.roundsWon,
      // A run started as a guest stays unsaved even if the player signs in mid-run.
      isGuestRun: g.mode === 'guest',
    };
    const dialogRef = this.dialog.open(ResultModalComponent, { width: '500px', data });
    dialogRef
      .afterClosed()
      .pipe(take(1))
      .subscribe((result?: Result) => this.resultHandler(result ?? (isWin ? Result.PASSED : Result.FAILED)));
  }

  resultHandler(result: Result) {
    switch (result) {
      case Result.PASSED:
        this.goToNextRound();
        break;
      case Result.RETRY:
        this.startGame();
        break;
      default:
        this.router.navigate(['/']);
    }
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.timer.stop();
    this.gameState.reset();
  }
}
