import { DOCUMENT } from '@angular/common';
import { Dialog } from '@angular/cdk/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlarmClockOff, Binary, CircleCheck, CircleX, DoorOpen, House, RotateCcw, Swords } from 'lucide';
import { iconSet } from '../../core/lucide';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import {
  DUEL_STANDINGS_MS,
  DuelEvent,
  DuelPhase,
  GUESSABLE_KEY,
  GuessFeedback,
  duelEndMessage,
  duelShareUrl,
  normalizeRoomCode,
} from '@hangman/shared';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { GuessFeedbackComponent } from '../game/components/guess-feedback/guess-feedback.component';
import { HangmanFigureComponent } from '../game/components/hangman-figure/hangman-figure.component';
import { MissedLettersComponent } from '../game/components/missed-letters/missed-letters.component';
import { KeypadComponent } from '../game/components/keypad/keypad.component';
import { MovieClueComponent } from '../game/components/movie-clue/movie-clue.component';
import { DUEL_CUES, GameCuesService } from '../game/data-access/game-cues.service';
import { WordDisplayComponent, WordFlash } from '../game/components/word-display/word-display.component';
import { DuelAuthGateComponent } from './components/duel-auth-gate.component';
import { DuelFinalComponent } from './components/duel-final.component';
import { DuelHudComponent } from './components/duel-hud.component';
import { DuelLobbyComponent } from './components/duel-lobby.component';
import { DuelRevealComponent } from './components/duel-reveal.component';
import { DuelSplashComponent } from './components/duel-splash.component';
import { DuelStandingsComponent } from './components/duel-standings.component';
import { OpponentStripComponent } from './components/opponent-strip.component';
import { PhaseBarComponent } from './components/phase-bar.component';
import { DuelSessionService } from './data-access/duel-session.service';

const ICONS = iconSet({ AlarmClockOff, Binary, CircleCheck, CircleX, DoorOpen, House, RotateCcw, Swords });

const FLASH_MS = 600;
const IN_DUEL: readonly DuelPhase[] = ['splash', 'playing', 'reveal', 'standings'];

/** `/duel/:code`: one page that follows the room through lobby → splash → rounds → final. */
@Component({
  selector: 'app-duel-room-page',
  templateUrl: './duel-room-page.component.html',
  styleUrl: './duel-room-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DuelSessionService],
  host: { '(document:keydown)': 'onKeyDown($event)' },
  imports: [
    RouterLink,
    SpinnerComponent,
    DuelAuthGateComponent,
    DuelFinalComponent,
    DuelHudComponent,
    DuelLobbyComponent,
    DuelRevealComponent,
    DuelSplashComponent,
    DuelStandingsComponent,
    OpponentStripComponent,
    PhaseBarComponent,
    WordDisplayComponent,
    HangmanFigureComponent,
    MissedLettersComponent,
    GuessFeedbackComponent,
    KeypadComponent,
    MovieClueComponent,
    LucideDynamicIcon,
  ],
})
export class DuelRoomPageComponent {
  protected readonly icons = ICONS;
  /** Route param. */
  readonly code = input.required<string>();

  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);
  private readonly document = inject(DOCUMENT);
  private readonly notify = inject(NotificationService);
  private readonly auth = inject(AuthService);
  protected readonly duel = inject(DuelSessionService);
  private readonly cues = inject(GameCuesService);

  protected readonly roomCode = computed(() => normalizeRoomCode(this.code()));
  protected readonly room = this.duel.room;
  protected readonly board = this.duel.board;
  protected readonly meUid = computed(() => this.auth.user()?.uid ?? null);
  protected readonly opponents = computed(() => (this.room()?.players ?? []).filter((p) => p.uid !== this.meUid()));
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  protected readonly feedback = signal<GuessFeedback | null>(null);
  protected readonly flash = signal<WordFlash>(null);
  private flashTimer?: ReturnType<typeof setTimeout>;

  protected readonly correctKeys = computed(() => {
    const b = this.board();
    return b ? b.guessedKeys.filter((k) => !b.wrongKeys.includes(k)) : [];
  });
  /** The clock hit 0: the server ends the round a moment later; no more guesses meanwhile. */
  protected readonly timeUp = computed(() => this.room()?.phase === 'playing' && this.duel.secondsLeft() <= 0);
  protected readonly playing = computed(
    () => this.room()?.phase === 'playing' && this.board()?.status === 'playing' && !this.timeUp(),
  );
  protected readonly roundNumbers = computed(() => Array.from({ length: this.room()?.rounds ?? 0 }, (_, i) => i + 1));
  protected readonly standingsMs = DUEL_STANDINGS_MS;
  protected readonly endMessage = computed(() => {
    const end = this.duel.end();
    return end ? duelEndMessage(end.reason, end.error) : null;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => clearTimeout(this.flashTimer));
    this.cues.preload(DUEL_CUES);
    // Leaving mid-break must not leave the track playing.
    destroyRef.onDestroy(() => this.cues.stop('roundBetween'));

    // Join once the player is signed in with a username (the gate shows the sign-in prompt until then).
    effect(() => {
      const code = this.roomCode();
      const uid = this.meUid();
      if (code && uid && this.auth.isLoggedIn()) untracked(() => this.duel.connect(code, uid));
    });

    this.duel.events$.pipe(takeUntilDestroyed(destroyRef)).subscribe((event) => this.onEvent(event));
  }

  // ---- input -----------------------------------------------------------------
  protected onKeyDown(event: KeyboardEvent) {
    if (!this.playing() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.dialog.openDialogs.length) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    const key = (event.key ?? '').toLowerCase();
    if (GUESSABLE_KEY.test(key)) this.duel.guess(key);
  }

  /** On-screen key (physical keys make no tap sound, as in the solo game). */
  protected press(key: string) {
    this.cues.cue('tap');
    this.duel.guess(key);
  }

  // ---- actions ---------------------------------------------------------------
  protected async copyLink() {
    try {
      await navigator.clipboard.writeText(this.shareUrl());
      this.notify.duelLinkCopied();
    } catch {
      /* clipboard blocked: the code is on screen and selectable */
    }
  }

  protected async share() {
    try {
      await navigator.share({
        title: 'Hangman duel',
        text: `Join my Hangman duel! Room code ${this.room()?.code}`,
        url: this.shareUrl(),
      });
    } catch {
      /* dismissed */
    }
  }

  protected leave() {
    const phase = this.room()?.phase;
    if (phase && IN_DUEL.includes(phase) && !confirm('Leave the duel? It counts as played, not won.')) return;
    this.duel.leave();
  }

  protected retry() {
    const code = this.roomCode();
    const uid = this.meUid();
    if (code && uid) this.duel.restart(code, uid);
  }

  // ---- events ----------------------------------------------------------------
  private onEvent(event: DuelEvent) {
    switch (event.type) {
      case 'feedback':
        return this.showFeedback(event.feedback);
      case 'phase':
        this.feedback.set(null);
        return this.phaseCues(event.phase);
      case 'error':
        return this.notify.duelError(event.code);
      case 'ended':
        if (event.end.reason === 'left') void this.router.navigateByUrl('/duel');
        return;
    }
  }

  /** Same as the app: VS sting, one long track over reveal + standings, then the final result. */
  private phaseCues(phase: DuelPhase) {
    if (phase === 'splash') this.cues.cue('vs');
    if (phase === 'reveal') this.cues.cue('roundBetween');
    else if (phase !== 'standings') this.cues.stop('roundBetween');
    if (phase === 'final') {
      // The session updates the room before it emits the phase change, so the result is already here.
      const result = this.room()?.result;
      const uid = this.meUid();
      this.cues.cue(result && (result.winnerUid === uid || result.shared) ? 'win' : 'lose');
    }
  }

  private showFeedback(feedback: GuessFeedback) {
    this.feedback.set(feedback);
    if (feedback.kind === 'correct') this.cues.cue('correct');
    else if (feedback.kind === 'wrong') this.cues.cue('wrong');
    this.flash.set(null);
    queueMicrotask(() => {
      this.flash.set(feedback.kind === 'correct' || feedback.kind === 'repeat-correct' ? 'correct' : 'wrong');
      clearTimeout(this.flashTimer);
      this.flashTimer = setTimeout(() => this.flash.set(null), FLASH_MS);
    });
  }

  private shareUrl(): string {
    return duelShareUrl(this.document.location.origin, this.room()?.code ?? this.roomCode() ?? '');
  }
}
