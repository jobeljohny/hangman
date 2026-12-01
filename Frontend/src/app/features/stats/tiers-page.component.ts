import { LucideChevronLeft, LucideRefreshCw, LucideServerCrash } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { StateMessageComponent } from '../../shared/state-message/state-message.component';
import { TiersListComponent } from './components/tiers-list.component';

/** Full-page version of the titles dialog, used on small screens. */
@Component({
  selector: 'app-tiers-page',
  imports: [
    LucideChevronLeft,
    LucideRefreshCw,
    RouterLink,
    SpinnerComponent,
    StateMessageComponent,
    TiersListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <a class="back" routerLink="/stats" aria-label="Back to stats"><svg lucideChevronLeft></svg></a>

      @if (stats.isLoading()) {
        <div class="center"><app-spinner /></div>
      } @else if (stats.error()) {
        <app-state-message [icon]="icons.error" message="We couldn't load your titles.">
          <button type="button" class="btn btn--secondary btn--sm" (click)="stats.reload()">
            <svg lucideRefreshCw></svg> Try again
          </button>
        </app-state-message>
      } @else if (stats.value(); as data) {
        <app-tiers-list [roundsWon]="data.statistics.roundsWon" />
      }
    </div>
  `,
  styles: `
    :host {
      --tiers-max-height: none;
    }
    .page {
      position: relative;
      padding: 0;
    }
    // Arrow floats over the top-left corner of the titles header.
    .back {
      position: absolute;
      top: var(--space-3);
      left: var(--space-3);
      z-index: 1;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      color: var(--text-muted);
    }
    .back:hover,
    .back:focus-visible {
      background: var(--surface-sunken);
      color: var(--text);
    }
    .back svg {
      width: 22px;
      height: 22px;
    }
    .center {
      display: flex;
      justify-content: center;
      padding: var(--space-7) 0;
    }
  `,
})
export class TiersPageComponent {
  private readonly api = inject(ApiService);
  protected readonly stats = rxResource({ stream: () => this.api.getMyStats() });
  protected readonly icons = { error: LucideServerCrash };
}
