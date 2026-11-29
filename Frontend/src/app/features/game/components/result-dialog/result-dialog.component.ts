import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { LucideFrown, LucideTrophy } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { AuthDialogService } from '../../../auth/auth-dialog.service';
import { ResultAction } from '../../game.types';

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
  imports: [LucideFrown, LucideTrophy],
})
export class ResultDialogComponent {
  private readonly dialogRef = inject<DialogRef<ResultAction>>(DialogRef);
  private readonly authDialogs = inject(AuthDialogService);
  protected readonly data = inject<ResultDialogData>(DIALOG_DATA);
  protected readonly isLoggedIn = inject(AuthService).isLoggedIn;

  choose(action: ResultAction) {
    this.dialogRef.close(action);
  }

  signIn() {
    this.authDialogs.openLogin();
  }
}
