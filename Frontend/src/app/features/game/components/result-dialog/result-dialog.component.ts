import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { Frown, Trophy } from 'lucide';
import { iconSet } from '../../../../core/lucide';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthDialogService } from '../../../auth/auth-dialog.service';
import { ResultAction } from '@hangman/shared';

const ICONS = iconSet({ Frown, Trophy });

export interface ResultDialogData {
  won: boolean;
  round: number;
  score: number;
  roundsWon: number;
  /** Points earned by the round just won. */
  roundPoints: number;
  /** The movie title. */
  answer: string;
  /** Unsaved stateless run (player was not signed in when it started). */
  isGuestRun: boolean;
}

@Component({
  selector: 'app-result-dialog',
  templateUrl: './result-dialog.component.html',
  styleUrl: './result-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideDynamicIcon],
})
export class ResultDialogComponent {
  protected readonly icons = ICONS;
  private readonly dialogRef = inject<DialogRef<ResultAction>>(DialogRef);
  private readonly authDialogs = inject(AuthDialogService);
  protected readonly data = inject<ResultDialogData>(DIALOG_DATA);
  protected readonly isLoggedIn = inject(AuthService).isLoggedIn;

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
}
