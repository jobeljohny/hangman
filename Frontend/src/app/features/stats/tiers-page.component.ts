import { LucideDynamicIcon } from '@lucide/angular';
import { ChevronLeft, RefreshCw, ServerCrash } from 'lucide';
import { iconSet } from '../../core/lucide';
import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PlayerDataStore } from '../../core/services/player-data.store';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { StateMessageComponent } from '../../shared/state-message/state-message.component';
import { TiersListComponent } from './components/tiers-list.component';

const ICONS = iconSet({ ChevronLeft, RefreshCw, ServerCrash });

/** Full-page version of the titles dialog, used on small screens. */
@Component({
  selector: 'app-tiers-page',
  imports: [RouterLink, SpinnerComponent, StateMessageComponent, TiersListComponent, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <a class="back" routerLink="/stats" aria-label="Back to stats"><svg [lucideIcon]="icons.ChevronLeft"></svg></a>

      @if (stats.isLoading()) {
        <div class="center"><app-spinner /></div>
      } @else if (stats.error()) {
        <app-state-message [icon]="icons.error" message="We couldn't load your titles.">
          <button type="button" class="btn btn--secondary btn--sm" (click)="stats.reload()">
            <svg [lucideIcon]="icons.RefreshCw"></svg> Try again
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
  protected readonly icons = { ...ICONS, error: ICONS.ServerCrash };
  private readonly data = inject(PlayerDataStore);
  /** Usually already loaded by the stats page this one opens from. */
  protected readonly stats = this.data.myStats;

  constructor() {
    const auth = inject(AuthService);
    effect(() => {
      if (auth.isLoggedIn()) untracked(() => this.data.ensureMyStats());
    });
  }
}
