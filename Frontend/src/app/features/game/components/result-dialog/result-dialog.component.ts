import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { Check, Share2, Trophy } from 'lucide';
import { iconSet } from '../../../../core/lucide';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map, of } from 'rxjs';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthDialogService } from '../../../auth/auth-dialog.service';
import {
  ResultAction,
  RunVsBest,
  answerLetters,
  lettersMissing,
  lettersMissingText,
  lossHeadline,
  runShareText,
  runVsBestParts,
} from '@hangman/shared';
import { TitleClimbComponent } from '../title-climb/title-climb.component';

const ICONS = iconSet({ Check, Share2, Trophy });
/** How long the share button says "Copied". */
const COPIED_MS = 2000;

export interface ResultDialogData {
  won: boolean;
  round: number;
  score: number;
  roundsWon: number;
  /** Points earned by the round just won. */
  roundPoints: number;
  /** The movie title. */
  answer: string;
  /** The round's final masked title: on a loss, it shows which letters were found. */
  template: string;
  /** A lost, saved run against the player's best (null when there's nothing to say). */
  vsBest: RunVsBest | null;
  /** Unsaved stateless run (player was not signed in when it started). */
  isGuestRun: boolean;
  /** Lifetime rounds won, this run included, when the game page already knows it. */
  totalWins?: number | null;
}

@Component({
  selector: 'app-result-dialog',
  templateUrl: './result-dialog.component.html',
  styleUrl: './result-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideDynamicIcon, TitleClimbComponent],
})
export class ResultDialogComponent {
  protected readonly icons = ICONS;
  private readonly dialogRef = inject<DialogRef<ResultAction>>(DialogRef);
  private readonly authDialogs = inject(AuthDialogService);
  protected readonly data = inject<ResultDialogData>(DIALOG_DATA);
  protected readonly isLoggedIn = inject(AuthService).isLoggedIn;
  private readonly api = inject(ApiService);
  /** The share text just went to the clipboard: the button says so (a toast would sit under the backdrop). */
  protected readonly copied = signal(false);
  private copiedTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.copiedTimer));
  }

  /**
   * Lifetime rounds won after a lost, saved run (for the title bar). Usually passed in; otherwise
   * fetched now: a lost round adds no win and the earlier ones are already recorded, so it's current.
   */
  private readonly totalWins = rxResource({
    stream: () =>
      this.data.won || this.data.isGuestRun || this.data.totalWins != null
        ? of(null)
        : this.api.getMyStats().pipe(map((s) => s.statistics.roundsWon)),
  });
  protected readonly climb = computed(() => {
    const total = this.data.totalWins ?? (this.totalWins.hasValue() ? this.totalWins.value() : null);
    return total == null ? null : { from: total - this.data.roundsWon, to: total };
  });
  protected readonly climbFailed = computed(() => this.totalWins.status() === 'error');

  /** On a loss: the answer as runs of found and missed letters, and how many were missing. */
  protected readonly missed = (() => {
    if (this.data.won) return null;
    const letters = answerLetters(this.data.answer, this.data.template);
    const runs: { text: string; found: boolean }[] = [];
    for (const { ch, found } of letters) {
      const last = runs.at(-1);
      if (last && last.found === found) last.text += ch;
      else runs.push({ text: ch, found });
    }
    const missing = lettersMissing(letters);
    return { runs, text: lettersMissingText(missing), headline: lossHeadline(missing) };
  })();
  protected readonly vsBestParts = this.data.vsBest ? runVsBestParts(this.data.vsBest) : [];

  /** Confetti pieces, only generated for a win. Randomised once per dialog. */
  protected readonly confetti = this.data.won
    ? Array.from({ length: 70 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        duration: 2.2 + Math.random() * 1.8,
        drift: (Math.random() - 0.5) * 240,
        spin: 360 + Math.random() * 720,
        size: 6 + Math.random() * 8,
        color: ['#f5c518', '#ff5d73', '#4cc9a4', '#5b8def', '#c77dff', '#ff9f43'][i % 6],
        round: i % 3 === 0,
      }))
    : [];

  choose(action: ResultAction) {
    this.dialogRef.close(action);
  }

  signIn() {
    this.authDialogs.openLogin();
  }

  /** The device's share sheet where there is one; otherwise the text goes to the clipboard. */
  async share() {
    const text = runShareText(this.data.roundsWon, this.data.score);
    try {
      if (typeof navigator.share === 'function') await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        this.copied.set(true);
        clearTimeout(this.copiedTimer);
        this.copiedTimer = setTimeout(() => this.copied.set(false), COPIED_MS);
      }
    } catch {
      /* dismissed, or the clipboard is blocked */
    }
  }
}
