import {
  LucideAward,
  LucideCrown,
  LucideFlame,
  LucideGamepad2,
  LucideRefreshCw,
  LucideServerCrash,
  LucideTarget,
} from '@lucide/angular';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
    LucideTarget,
    SpinnerComponent,
    StateMessageComponent,
  ],
})
export class LeaderboardComponent {
  private readonly api = inject(ApiService);
  protected readonly entries = rxResource({ stream: () => this.api.getLeaderboard() });
  protected readonly me = inject(AuthService).username;
  protected readonly icons = { error: LucideServerCrash };
}
