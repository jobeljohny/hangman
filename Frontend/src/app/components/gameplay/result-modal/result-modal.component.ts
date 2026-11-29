import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
// import party from 'party-js'; // confetti disabled for now
import { Result } from 'src/app/enums/config';
import { AuthDialogService } from 'src/app/services/auth-dialog.service';
import { AuthService } from 'src/app/services/auth.service';
import { ThemeService } from 'src/app/services/theme.service';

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
  styleUrls: ['./result-modal.component.scss'],
})
export class ResultModalComponent {
  round: number = -1;
  score: number = -1;
  Status: Boolean = true;
  movie: string = '';
  isGuestRun = false;

  constructor(
    private theme: ThemeService,
    private auth: AuthService,
    private authDialogs: AuthDialogService,
    public dialogRef: MatDialogRef<ResultModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ResultModalData,
  ) {
    this.round = data.round;
    this.score = data.score;
    this.movie = data.name;
    this.Status = data.isWin;
    this.isGuestRun = data.isGuestRun;
    // Confetti disabled for now (party-js removed).
    // if (this.Status)
    //   setTimeout(
    //     () =>
    //       party.confetti(document.getElementById('dbody')!, {
    //         count: party.variation.range(20, 100),
    //       }),
    //     500,
    //   );
  }

  get isDarkMode() {
    return this.theme.isDarkMode;
  }

  get Result() {
    return Result;
  }

  get isLoggedIn() {
    return this.auth.isLoggedIn;
  }

  signIn() {
    this.authDialogs.openLogin();
  }

  onClick(result: Result) {
    this.dialogRef.close(result);
  }
}
