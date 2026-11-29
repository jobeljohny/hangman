import { LucideAward, LucideChartNoAxesColumn, LucideCrown, LucideFlame, LucideGamepad2, LucideTarget, LucideTrophy, LucideZap } from '@lucide/angular';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { UserStat } from '../../Models/stats.model';
import { ApiService } from '../../services/api.service';
import { SpinnerService } from '../../services/spinner.service';
import { ToasterService } from '../../services/toaster.service';
import { StatBoxComponent } from '../stat-box/stat-box.component';
import { StatProfileComponent } from '../stat-profile/stat-profile.component';

@Component({
  selector: 'app-stats-page',
  templateUrl: './stats-page.component.html',
  styleUrl: './stats-page.component.scss',
  imports: [MatProgressSpinner, StatProfileComponent, StatBoxComponent],
})
export class StatsPageComponent {
  protected readonly icons = {
    Award: LucideAward,
    ChartNoAxesColumn: LucideChartNoAxesColumn,
    Crown: LucideCrown,
    Flame: LucideFlame,
    Gamepad2: LucideGamepad2,
    Target: LucideTarget,
    Trophy: LucideTrophy,
    Zap: LucideZap,
  };
  protected readonly loading = inject(SpinnerService).visible;
  protected readonly userStat = signal<UserStat | undefined>(undefined);

  /** Share of rounds won; every finished game ends with exactly one lost round. */
  protected readonly winRate = computed(() => {
    const stat = this.userStat()?.statistics;
    if (!stat) return 0;
    const played = stat.roundsWon + stat.gamesPlayed;
    return played ? Math.round((100 * stat.roundsWon) / played) : 0;
  });

  constructor() {
    const toaster = inject(ToasterService);
    inject(ApiService)
      .getMyStats()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (data) => this.userStat.set(data),
        error: (error) => {
          console.error(error);
          toaster.errorUserStat();
        },
      });
  }
}
