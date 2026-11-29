import {
  LucideAward,
  LucideCrown,
  LucideFlame,
  LucideGamepad2,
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
import { StatTileComponent } from './components/stat-tile.component';

/** Player titles, earned by total rounds won. */
const TIERS = [
  { name: 'Rookie', min: 0 },
  { name: 'Apprentice', min: 10 },
  { name: 'Regular', min: 30 },
  { name: 'Cinephile', min: 75 },
  { name: 'Maestro', min: 150 },
  { name: 'Legend', min: 300 },
] as const;

@Component({
  selector: 'app-stats-page',
  templateUrl: './stats-page.component.html',
  styleUrl: './stats-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LucideCrown,
    LucideFlame,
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
  protected readonly stats = rxResource({ stream: () => this.api.getMyStats() });
  protected readonly icons = { error: LucideServerCrash };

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
