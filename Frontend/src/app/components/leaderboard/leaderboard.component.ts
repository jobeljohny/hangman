import { LucideAward, LucideCrown, LucideFlame, LucideGamepad2, LucideListOrdered, LucideTarget, LucideTrophy, LucideUser } from '@lucide/angular';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { LeaderboardEntry } from '../../Models/user-statistics.model';
import { ApiService } from '../../services/api.service';
import { SpinnerService } from '../../services/spinner.service';
import { ToasterService } from '../../services/toaster.service';

@Component({
  selector: 'app-leaderboard',
  templateUrl: './leaderboard.component.html',
  styleUrl: './leaderboard.component.scss',
  imports: [LucideAward, LucideCrown, LucideFlame, LucideGamepad2, LucideListOrdered, LucideTarget, LucideTrophy, LucideUser, MatProgressSpinner],
})
export class LeaderboardComponent {
  protected readonly loading = inject(SpinnerService).visible;
  protected readonly leaderboards = signal<LeaderboardEntry[]>([]);

  constructor() {
    const toaster = inject(ToasterService);
    inject(ApiService)
      .getLeaderboard()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (data) => this.leaderboards.set(data),
        error: (error) => {
          console.error(error);
          toaster.errorLeaderboard();
        },
      });
  }
}
