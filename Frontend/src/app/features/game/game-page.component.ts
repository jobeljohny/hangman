import { BreakpointObserver } from '@angular/cdk/layout';
import { Dialog } from '@angular/cdk/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { Binary, Keyboard } from 'lucide';
import { iconSet } from '../../core/lucide';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { BestAtRunStart, GUESSABLE_KEY, GameEvent, GuessFeedback, ResultAction, runVsBest } from '@hangman/shared';
import { ApiService } from '../../core/services/api.service';
import { NotificationService } from '../../core/services/notification.service';
import { SettingsService } from '../../core/services/settings.service';
import { AuthDialogService } from '../auth/auth-dialog.service';
import { GameHudComponent } from './components/game-hud/game-hud.component';
import { GuessFeedbackComponent } from './components/guess-feedback/guess-feedback.component';
import { HangmanFigureComponent } from './components/hangman-figure/hangman-figure.component';
import { MissedLettersComponent } from './components/missed-letters/missed-letters.component';
import { KeypadComponent } from './components/keypad/keypad.component';
import { MovieClueComponent } from './components/movie-clue/movie-clue.component';
import { ResultDialogComponent, ResultDialogData } from './components/result-dialog/result-dialog.component';
import { WordDisplayComponent, WordFlash } from './components/word-display/word-display.component';
import { GameCuesService, SOLO_CUES } from './data-access/game-cues.service';
import { GameSessionService } from './data-access/game-session.service';
import { GameStateService } from './data-access/game-state.service';
import { GameTimerService } from './data-access/game-timer.service';

const ICONS = iconSet({ Binary, Keyboard });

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
    MissedLettersComponent,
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
  private readonly cues = inject(GameCuesService);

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
  private readonly settings = inject(SettingsService);
  private readonly keypadPreference = this.settings.keypad;
  protected readonly canToggleKeypad = computed(() => !this.isSmallScreen().matches);
  protected readonly keypadVisible = computed(() => this.isSmallScreen().matches || this.keypadPreference());
  protected readonly inputLocked = computed(() => !this.game.isActive() || this.session.busy());

  /**
   * Lifetime rounds won as a saved run got under way, and the run's wins at that point: the lost-round
   * dialog's title bar works out the total from these, so it shows at once (no fetch when the dialog opens).
   */
  private winsAtRunStart: { total: number; runWins: number } | null = null;
  /** The best score as the run got under way (same source), for the dialog's "short of your best" line. */
  private bestAtStart: BestAtRunStart | null = null;
  /** Best score of the runs finished on this page, in case the stats haven't caught up with them yet. */
  private bestSeen = 0;
  private readonly api = inject(ApiService);

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.flashTimer));
    // Once per run: on its first round, or on the round it was resumed at. The start reply carries the
    // lifetime totals; only an older server (or a resumed run) needs the stats request.
    effect(() => {
      if (!this.game.isActive() || this.game.isGuestRun()) return;
      const round = this.game.round();
      const runWins = this.game.roundsWon();
      untracked(() => {
        if (round !== 1 && this.winsAtRunStart) return;
        this.winsAtRunStart = null;
        this.bestAtStart = null;
        const runScore = this.game.score();
        const lifetime = this.game.lifetime();
        if (lifetime) {
          this.winsAtRunStart = { total: lifetime.roundsWon, runWins };
          this.bestAtStart = { highscore: Math.max(lifetime.highscore, this.bestSeen), runScore };
          return;
        }
        this.api
          .getMyStats()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (s) => {
              this.winsAtRunStart = { total: s.statistics.roundsWon, runWins };
              this.bestAtStart = { highscore: Math.max(s.statistics.highscore, this.bestSeen), runScore };
            },
            error: () => undefined, // the dialog fetches them itself
          });
      });
    });
  }

  ngOnInit() {
    this.cues.preload(SOLO_CUES);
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

  /** On-screen key (like the app, physical keys make no tap sound: they have their own click). */
  protected press(key: string) {
    this.cues.cue('tap');
    this.session.guess(key);
  }

  protected toggleKeypad() {
    this.settings.setFlag('keypad', !this.keypadPreference());
  }

  // ---- session events ----------------------------------------------------------
  private onEvent(event: GameEvent) {
    switch (event.type) {
      case 'feedback':
        this.showFeedback(event.feedback);
        break;
      case 'round-over':
        this.cues.cue(event.won ? 'win' : 'lose');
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
    if (feedback.kind === 'correct') this.cues.cue('correct');
    else if (feedback.kind === 'wrong') this.cues.cue('wrong');
    // Re-trigger the CSS animation even when the same kind repeats back to back.
    this.flash.set(null);
    queueMicrotask(() => {
      this.flash.set(feedback.kind === 'correct' || feedback.kind === 'repeat-correct' ? 'correct' : 'wrong');
      clearTimeout(this.flashTimer);
      this.flashTimer = setTimeout(() => this.flash.set(null), FLASH_MS);
    });
  }

  private showResult(won: boolean) {
    const isGuestRun = this.game.isGuestRun();
    const vsBest = won || isGuestRun ? null : runVsBest(this.game.score(), this.bestAtStart);
    if (!won) this.bestSeen = Math.max(this.bestSeen, this.game.score());
    const data: ResultDialogData = {
      won,
      round: this.game.round(),
      score: this.game.score(),
      roundsWon: this.game.roundsWon(),
      roundPoints: this.game.roundPoints(),
      answer: this.game.answer(),
      template: this.game.template(),
      vsBest,
      isGuestRun,
      totalWins: this.winsAtRunStart ? this.winsAtRunStart.total + this.game.roundsWon() - this.winsAtRunStart.runWins : null,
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
