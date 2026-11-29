import { LucideFrown, LucideTrophy } from '@lucide/angular';
import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Result } from '../../../enums/config';
import { AuthDialogService } from '../../../services/auth-dialog.service';
import { AuthService } from '../../../services/auth.service';

export interface ResultModalData {
  round: number;
  name: string;
  isWin: boolean;
  score: number;
  roundsWon: number;
  /** Unsaved stateless run (player was not signed in when it started). */
  isGuestRun: boolean;
}

@Component({
  selector: 'app-result-modal',
  templateUrl: './result-modal.component.html',
  styleUrl: './result-modal.component.scss',
  imports: [LucideFrown, LucideTrophy],
})
export class ResultModalComponent {
  private readonly authDialogs = inject(AuthDialogService);
  private readonly dialogRef = inject<MatDialogRef<ResultModalComponent>>(MatDialogRef);
  protected readonly data = inject<ResultModalData>(MAT_DIALOG_DATA);
  protected readonly isLoggedIn = inject(AuthService).isLoggedIn;
  protected readonly Result = Result;

  signIn() {
    this.authDialogs.openLogin();
  }

  onClick(result: Result) {
    this.dialogRef.close(result);
  }
}
