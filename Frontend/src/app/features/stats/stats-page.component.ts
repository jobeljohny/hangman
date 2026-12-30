import { LucideDynamicIcon } from '@lucide/angular';
import {
  Award,
  Crown,
  Flame,
  Gamepad2,
  Info,
  Medal,
  RefreshCw,
  Repeat,
  ServerCrash,
  Swords,
  Trophy,
  User,
  Users,
} from 'lucide';
import { iconSet } from '../../core/lucide';
import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { formatRank } from '@hangman/shared';
import { Router } from '@angular/router';
import { BreakpointObserver } from '@angular/cdk/layout';
import { AuthService } from '../../core/services/auth.service';
import { PlayerDataStore } from '../../core/services/player-data.store';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { StateMessageComponent } from '../../shared/state-message/state-message.component';
import { Dialog } from '@angular/cdk/dialog';
import { AchievementsSectionComponent } from './components/achievements-section.component';
import { StatTileComponent } from './components/stat-tile.component';
import { TiersDialogComponent } from './components/tiers-dialog.component';
import { TIERS } from './tiers';

const ICONS = iconSet({
  Award,
  Crown,
  Flame,
  Gamepad2,
  Info,
  Medal,
  RefreshCw,
  Repeat,
  ServerCrash,
  Swords,
  Trophy,
  User,
  Users,
});

@Component({
  selector: 'app-stats-page',
  templateUrl: './stats-page.component.html',
  styleUrl: './stats-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AchievementsSectionComponent,
    SpinnerComponent,
    StateMessageComponent,
    StatTileComponent,
    LucideDynamicIcon,
  ],
})
export class StatsPageComponent {
  protected readonly icons = { ...ICONS, error: ICONS.ServerCrash };
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly isMobile = inject(BreakpointObserver);
  private readonly data = inject(PlayerDataStore);
  protected readonly stats = this.data.myStats;
  protected readonly formatRank = formatRank;

  constructor() {
    // Both at once: the achievements section below needs its list as soon as the stats render.
    effect(() => {
      if (!this.auth.isLoggedIn()) return;
      untracked(() => {
        this.data.ensureMyStats();
        this.data.ensureMyAchievements();
      });
    });
  }

  protected openTiers() {
    // Phones get a full page; larger screens keep the dialog.
    if (this.isMobile.isMatched('(max-width: 767.98px)')) {
      void this.router.navigate(['/stats/titles']);
      return;
    }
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


    return {
      lost,
      wonPct,
      lostPct: total ? 100 - wonPct : 0,
      tier: tier.name,
      next,
      toNext: next ? next.min - s.roundsWon : 0,
      tierProgress,
      streakCaption: s.bestStreak === 0
        ? 'Win a round to start a streak'
        : 'Most rounds won in a row in a single game',
      avgRounds: s.gamesPlayed ? Math.round((10 * s.roundsWon) / s.gamesPlayed) / 10 : 0,
      totalRounds: total,
    };
  });

  protected readonly tiles = computed(() => {
    const s = this.stats.value()?.statistics;
    const d = this.derived();
    if (!s || !d) return [];
    return [
      { label: 'Games played', value: s.gamesPlayed, icon: ICONS.Gamepad2 },
      { label: 'Rounds won', value: s.roundsWon, icon: ICONS.Award },
      { label: 'Rounds played', value: d.totalRounds, icon: ICONS.Swords },
      { label: 'Avg wins / game', value: d.avgRounds, icon: ICONS.Repeat },
      { label: 'Duels played', value: s.duelsPlayed ?? 0, icon: ICONS.Users },
      { label: 'Duels won', value: s.duelsWon ?? 0, icon: ICONS.Medal },
    ];
  });
}
