import {
  LucideAward,
  LucideChartNoAxesColumn,
  LucideCrown,
  LucideFlame,
  LucideGamepad2,
  LucideRefreshCw,
  LucideServerCrash,
  LucideTarget,
  LucideTrophy,
  LucideUser,
  LucideZap,
} from '@lucide/angular';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ApiService } from '../../core/services/api.service';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { StateMessageComponent } from '../../shared/state-message/state-message.component';
import { StatTileComponent } from './components/stat-tile.component';

@Component({
  selector: 'app-stats-page',
  templateUrl: './stats-page.component.html',
  styleUrl: './stats-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideRefreshCw, LucideUser, SpinnerComponent, StateMessageComponent, StatTileComponent],
})
export class StatsPageComponent {
  private readonly api = inject(ApiService);
  protected readonly stats = rxResource({ stream: () => this.api.getMyStats() });
  protected readonly icons = { error: LucideServerCrash };

  /** Share of rounds won; every finished game ends with exactly one lost round. */
  private readonly winRate = computed(() => {
    const s = this.stats.value()?.statistics;
    if (!s) return 0;
    const played = s.roundsWon + s.gamesPlayed;
    return played ? Math.round((100 * s.roundsWon) / played) : 0;
  });

  protected readonly tiles = computed(() => {
    const data = this.stats.value();
    if (!data) return [];
    const s = data.statistics;
    return [
      { label: 'Global rank', value: data.rank, icon: LucideCrown, suffix: '' },
      { label: 'Highscore', value: s.highscore, icon: LucideTrophy, suffix: '' },
      { label: 'Peak round', value: s.highestRound, icon: LucideTarget, suffix: '' },
      { label: 'Games played', value: s.gamesPlayed, icon: LucideGamepad2, suffix: '' },
      { label: 'Rounds won', value: s.roundsWon, icon: LucideAward, suffix: '' },
      { label: 'Win rate', value: this.winRate(), icon: LucideChartNoAxesColumn, suffix: '%' },
      { label: 'Current streak', value: s.currentStreak, icon: LucideZap, suffix: '' },
      { label: 'Best streak', value: s.bestStreak, icon: LucideFlame, suffix: '' },
    ];
  });
}
