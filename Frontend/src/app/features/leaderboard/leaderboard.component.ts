import { LucideDynamicIcon } from '@lucide/angular';
import { Crown, Flame, RefreshCw, ServerCrash, Trophy } from 'lucide';
import { iconSet } from '../../core/lucide';
import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { StateMessageComponent } from '../../shared/state-message/state-message.component';
import { tierFor } from '../stats/tiers';

const ICONS = iconSet({ Crown, Flame, RefreshCw, ServerCrash, Trophy });

@Component({
  selector: 'app-leaderboard',
  templateUrl: './leaderboard.component.html',
  styleUrl: './leaderboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideDynamicIcon, SpinnerComponent, StateMessageComponent],
})
export class LeaderboardComponent {
  protected readonly icons = { ...ICONS, error: ICONS.ServerCrash };
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  // Live data only: the prerendered page ships the heading + spinner, scores load in the browser.
  protected readonly entries = rxResource({
    params: () => (this.isBrowser ? true : undefined),
    stream: () => this.api.getLeaderboard(),
  });
  // The signed-in player's own standing, so they can compare themselves with the board.
  private readonly myStats = rxResource({
    params: () => (this.isBrowser && this.auth.isLoggedIn() ? true : undefined),
    stream: () => this.api.getMyStats(),
  });
  protected readonly me = this.auth.username;

  /** Board rows with their position and title. */
  protected readonly rows = computed(() =>
    (this.entries.value() ?? []).map((e, i) => ({ ...e, pos: i + 1, tier: tierFor(e.roundsWon) })),
  );

  /** Top three, arranged 2-1-3 so the winner sits in the middle. */
  protected readonly podium = computed(() => {
    const [a, b, c] = this.rows();
    return [b, a, c].filter((r) => !!r);
  });
  protected readonly rest = computed(() => this.rows().slice(3));

  /** The current player's row (from the full stats endpoint, so it works even outside the top list). */
  protected readonly mine = computed(() => {
    const data = this.myStats.value();
    if (!data) return null;
    const s = data.statistics;
    return { ...s, pos: data.rank, tier: tierFor(s.roundsWon) };
  });
  protected readonly meOnBoard = computed(() => this.rows().some((r) => r.username === this.me()));
}
