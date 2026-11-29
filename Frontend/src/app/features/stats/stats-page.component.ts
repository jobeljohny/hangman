import {
  LucideAward,
  LucideCrown,
  LucideFlame,
  LucideGamepad2,
  LucideInfo,
  LucideRefreshCw,
  LucideRepeat,
  LucideServerCrash,
  LucideSwords,
  LucideTrophy,
  LucideUser,
} from '@lucide/angular';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ApiService } from '../../core/services/api.service';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { StateMessageComponent } from '../../shared/state-message/state-message.component';
import { Dialog } from '@angular/cdk/dialog';
import { StatTileComponent } from './components/stat-tile.component';
import { TiersDialogComponent } from './components/tiers-dialog.component';
import { TIERS } from './tiers';

@Component({
  selector: 'app-stats-page',
  templateUrl: './stats-page.component.html',
  styleUrl: './stats-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LucideCrown,
    LucideFlame,
    LucideInfo,
    LucideRefreshCw,
    LucideTrophy,
    LucideUser,
    SpinnerComponent,
    StateMessageComponent,
    StatTileComponent,
  ],
})
export class StatsPageComponent {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(Dialog);
  protected readonly stats = rxResource({ stream: () => this.api.getMyStats() });
  protected readonly icons = { error: LucideServerCrash };

  protected openTiers() {
    this.dialog.open(TiersDialogComponent, {
      width: 'min(94vw, 580px)',
      data: { roundsWon: this.stats.value()?.statistics.roundsWon ?? 0 },
      panelClass: 'app-dialog-panel',
      backdropClass: 'app-dialog-backdrop',
    });
  }

  /** Everything below is derived client-side from the raw counters. */
  protected readonly derived = computed(() => {
    const s = this.stats.value()?.statistics;
    if (!s) return null;

    // Every finished game ends with exactly one lost round.
    const lost = s.gamesPlayed;
    const total = s.roundsWon + lost;
    const wonPct = total ? (100 * s.roundsWon) / total : 0;

    const tierIdx = TIERS.reduce((acc, t, i) => (s.roundsWon >= t.min ? i : acc), 0);
    const tier = TIERS[tierIdx];
    const next = TIERS[tierIdx + 1] ?? null;
    const tierProgress = next ? (100 * (s.roundsWon - tier.min)) / (next.min - tier.min) : 100;

    const streakPct = s.bestStreak ? Math.min(100, (100 * s.currentStreak) / s.bestStreak) : 0;
    const toBeat = s.bestStreak - s.currentStreak + 1;

    return {
      lost,
      wonPct,
      lostPct: total ? 100 - wonPct : 0,
      tier: tier.name,
      next,
      toNext: next ? next.min - s.roundsWon : 0,
      tierProgress,
      streakPct,
      streakCaption:
        s.currentStreak > 0 && s.currentStreak >= s.bestStreak
          ? 'You are on your best streak!'
          : s.bestStreak === 0
            ? 'Win a round to start a streak'
            : `${toBeat} more ${toBeat === 1 ? 'win' : 'wins'} to beat your best`,
      avgRounds: s.gamesPlayed ? Math.round((10 * s.roundsWon) / s.gamesPlayed) / 10 : 0,
      totalRounds: total,
    };
  });

  protected readonly tiles = computed(() => {
    const s = this.stats.value()?.statistics;
    const d = this.derived();
    if (!s || !d) return [];
    return [
      { label: 'Games played', value: s.gamesPlayed, icon: LucideGamepad2 },
      { label: 'Rounds won', value: s.roundsWon, icon: LucideAward },
      { label: 'Rounds played', value: d.totalRounds, icon: LucideSwords },
      { label: 'Avg wins / game', value: d.avgRounds, icon: LucideRepeat },
    ];
  });
}
