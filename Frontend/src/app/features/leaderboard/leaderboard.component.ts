import {
  LucideAward,
  LucideCrown,
  LucideFlame,
  LucideGamepad2,
  LucideRefreshCw,
  LucideServerCrash,
} from '@lucide/angular';
import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { StateMessageComponent } from '../../shared/state-message/state-message.component';

@Component({
  selector: 'app-leaderboard',
  templateUrl: './leaderboard.component.html',
  styleUrl: './leaderboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LucideAward,
    LucideCrown,
    LucideFlame,
    LucideGamepad2,
    LucideRefreshCw,
    SpinnerComponent,
    StateMessageComponent,
  ],
})
export class LeaderboardComponent {
  private readonly api = inject(ApiService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  // Live data only: the prerendered page ships the heading + spinner, scores load in the browser.
  protected readonly entries = rxResource({
    params: () => (this.isBrowser ? true : undefined),
    stream: () => this.api.getLeaderboard(),
  });
  protected readonly me = inject(AuthService).username;
  protected readonly icons = { error: LucideServerCrash };
}
