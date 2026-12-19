import { BreakpointObserver } from '@angular/cdk/layout';
import { Dialog } from '@angular/cdk/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { Binary, Keyboard } from 'lucide';
import { iconSet } from '../../core/lucide';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { GUESSABLE_KEY, GameEvent, GuessFeedback, ResultAction } from '@hangman/shared';
import { NotificationService } from '../../core/services/notification.service';
import { safeStorage } from '../../core/utils/safe-storage';
import { AuthDialogService } from '../auth/auth-dialog.service';
import { GameHudComponent } from './components/game-hud/game-hud.component';
import { GuessFeedbackComponent } from './components/guess-feedback/guess-feedback.component';
import { HangmanFigureComponent } from './components/hangman-figure/hangman-figure.component';
import { KeypadComponent } from './components/keypad/keypad.component';
import { MovieClueComponent } from './components/movie-clue/movie-clue.component';
import { ResultDialogComponent, ResultDialogData } from './components/result-dialog/result-dialog.component';
import { WordDisplayComponent, WordFlash } from './components/word-display/word-display.component';
import { GameSessionService } from './data-access/game-session.service';
import { GameStateService } from './data-access/game-state.service';
import { GameTimerService } from './data-access/game-timer.service';

const ICONS = iconSet({ Binary, Keyboard });

const KEYPAD_STORAGE_KEY = 'keyboardToggleState';
const FLASH_MS = 600;

/** Game screen: wires input and presentation to the session. Rules live on the server. */
@Component({
  selector: 'app-game-page',
  templateUrl: './game-page.component.html',
  styleUrl: './game-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [GameStateService, GameTimerService, GameSessionService],
  host: { '(document:keydown)': 'onKeyDown($event)' },
  imports: [
    GameHudComponent,
    WordDisplayComponent,
    HangmanFigureComponent,
    GuessFeedbackComponent,
    KeypadComponent,
    MovieClueComponent,
    LucideDynamicIcon,
  ],
})
export class GamePageComponent implements OnInit {
  protected readonly icons = ICONS;
  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);
  private readonly notify = inject(NotificationService);
  private readonly authDialogs = inject(AuthDialogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(GameSessionService);
  protected readonly game = inject(GameStateService);

  protected readonly feedback = signal<GuessFeedback | null>(null);
  protected readonly flash = signal<WordFlash>(null);
  private flashTimer?: ReturnType<typeof setTimeout>;

  // On-screen keyboard: always on for small screens, a saved preference on desktop (physical keys work there).
  private readonly isSmallScreen = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 575.98px)')
      .pipe(takeUntilDestroyed()),
    { initialValue: { matches: false, breakpoints: {} } },
  );
  private readonly keypadPreference = signal(safeStorage.get(KEYPAD_STORAGE_KEY) !== 'false');
  protected readonly canToggleKeypad = computed(() => !this.isSmallScreen().matches);
  protected readonly keypadVisible = computed(() => this.isSmallScreen().matches || this.keypadPreference());
  protected readonly inputLocked = computed(() => !this.game.isActive() || this.session.busy());

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.flashTimer));
  }

  ngOnInit() {
    this.session.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => this.onEvent(event));
    this.session.start();
  }

  // ---- input -----------------------------------------------------------------
  protected onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return; // e.g. Cmd+R
    if (this.dialog.openDialogs.length) return; // typing in a dialog
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    const key = (event.key ?? '').toLowerCase(); // lower-case so Shift / Caps Lock never drop guesses
    if (GUESSABLE_KEY.test(key)) this.session.guess(key);
  }

  protected press(key: string) {
    this.session.guess(key);
  }

  protected toggleKeypad() {
    const next = !this.keypadPreference();
    this.keypadPreference.set(next);
    safeStorage.set(KEYPAD_STORAGE_KEY, String(next));
  }

  // ---- session events ----------------------------------------------------------
  private onEvent(event: GameEvent) {
    switch (event.type) {
      case 'feedback':
        this.showFeedback(event.feedback);
        break;
      case 'round-over':
        this.showResult(event.won);
        break;
      case 'username-required':
        this.notify.chooseUsernameToPlay();
        this.authDialogs.openOnboarding();
        break;
      case 'abort':
        if (event.reason === 'session-replaced') this.notify.sessionReplaced();
        else this.notify.gameError();
        void this.router.navigateByUrl('/');
        break;
    }
  }

  private showFeedback(feedback: GuessFeedback) {
    this.feedback.set(feedback);
    // Re-trigger the CSS animation even when the same kind repeats back to back.
    this.flash.set(null);
    queueMicrotask(() => {
      this.flash.set(feedback.kind === 'correct' || feedback.kind === 'repeat-correct' ? 'correct' : 'wrong');
      clearTimeout(this.flashTimer);
      this.flashTimer = setTimeout(() => this.flash.set(null), FLASH_MS);
    });
  }

  private showResult(won: boolean) {
    const data: ResultDialogData = {
      won,
      round: this.game.round(),
      score: this.game.score(),
      roundsWon: this.game.roundsWon(),
      roundPoints: this.game.roundPoints(),
      answer: this.game.answer(),
      isGuestRun: this.game.isGuestRun(),
    };
    this.dialog
      .open<ResultAction, ResultDialogData>(ResultDialogComponent, {
        data,
        disableClose: true,
        panelClass: 'app-dialog-panel',
        backdropClass: 'app-dialog-backdrop',
      })
      .closed.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((action) => this.onResultAction(action ?? (won ? 'next' : 'home')));
  }

  private onResultAction(action: ResultAction) {
    this.feedback.set(null);
    switch (action) {
      case 'next':
        this.session.nextRound();
        break;
      case 'retry':
        this.session.start();
        break;
      default:
        void this.router.navigateByUrl('/');
    }
  }
}
