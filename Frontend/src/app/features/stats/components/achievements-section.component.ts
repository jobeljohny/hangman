import { Dialog } from '@angular/cdk/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { Lock, Trophy } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { UserStatistic } from '@hangman/shared';
import { ApiService } from '../../../core/services/api.service';
import { ACHIEVEMENTS, AchievementDef, achievementProgress } from '../achievements.data';
import { AchievementDialogComponent, AchievementDialogData } from './achievement-dialog.component';

const ICONS = iconSet({ Lock, Trophy });

type Filter = 'all' | 'unlocked' | 'locked';

@Component({
  selector: 'app-achievements-section',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="achievements" aria-labelledby="ach-title">
      <header>
        <h2 id="ach-title"><svg [lucideIcon]="icons.Trophy"></svg> Achievements</h2>
        <span class="count"><strong>{{ unlockedCount() }}</strong> / {{ total }}</span>
      </header>
      <div class="meter" role="progressbar" [attr.aria-valuenow]="unlockedCount()" aria-valuemin="0" [attr.aria-valuemax]="total" aria-label="Achievements unlocked">
        <span [style.width.%]="(100 * unlockedCount()) / total"></span>
      </div>

      <div class="filters" role="group" aria-label="Filter achievements">
        @for (f of filters; track f.value) {
          <button type="button" [class.on]="filter() === f.value" [attr.aria-pressed]="filter() === f.value" (click)="filter.set(f.value)">
            {{ f.label }}
          </button>
        }
      </div>

      @if (unlocked.error()) {
        <p class="note">Couldn't load your achievements. <button type="button" class="link" (click)="unlocked.reload()">Try again</button></p>
      }

      <ul class="grid">
        @for (a of visible(); track a.def.id) {
          <li>
            <button type="button" class="badge" [class.done]="a.unlockedAt !== null" (click)="open(a.def, a.unlockedAt)">
              <span class="icon">
                <svg [lucideIcon]="a.def.icon"></svg>
                @if (a.unlockedAt === null) {
                  <i class="lock"><svg [lucideIcon]="icons.Lock"></svg></i>
                }
              </span>
              <span class="name">{{ a.def.title }}</span>
              <span class="sr-only">{{ a.unlockedAt === null ? 'Locked' : 'Unlocked' }}</span>
            </button>
          </li>
        } @empty {
          <li class="empty">{{ filter() === 'unlocked' ? 'Nothing unlocked yet. Go win a round!' : 'You unlocked everything. Wow.' }}</li>
        }
      </ul>
    </section>
  `,
  styles: `
    @use 'breakpoints' as bp;

    .achievements {
      margin-top: var(--space-5);
      padding: var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
      box-shadow: var(--shadow-card);

      @include bp.up(md) {
        padding: var(--space-5);
      }
    }
    header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-2);
    }
    h2 {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: 1.3rem;

      @include bp.up(md) {
        font-size: 1.6rem;
      }
    }
    h2 svg {
      width: 22px;
      height: 22px;
      color: var(--accent);
    }
    .count {
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    .count strong {
      font-family: var(--font-display);
      font-size: 1.5rem;
      color: var(--accent);
    }
    .meter {
      height: 8px;
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-pill);
      background: var(--surface-sunken);
    }
    .meter span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--accent), var(--accent-strong));
      transition: width 0.9s var(--ease-out);
    }
    .filters {
      display: flex;
      gap: var(--space-2);
      margin: var(--space-4) 0 var(--space-3);
    }
    .filters button {
      padding: 4px var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-pill);
      background: transparent;
      color: var(--text-muted);
      font: inherit;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
    }
    .filters button.on {
      border-color: var(--accent);
      background: var(--accent);
      color: var(--on-accent);
    }
    .note {
      color: var(--text-muted);
      font-size: 0.85rem;
    }
    .link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent);
      font: inherit;
      text-decoration: underline;
      cursor: pointer;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;

      @include bp.up(md) {
        grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
      }
    }
    .empty {
      grid-column: 1 / -1;
      padding: var(--space-5) 0;
      text-align: center;
      color: var(--text-muted);
    }
    .badge {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      height: 100%;
      padding: var(--space-3) var(--space-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: transparent;
      color: var(--text-muted);
      font: inherit;
      cursor: pointer;
      transition: transform var(--duration) var(--ease-out), border-color var(--duration);
    }
    .badge:hover,
    .badge:focus-visible {
      transform: translateY(-2px);
      border-color: var(--accent);
    }
    .badge.done {
      border-color: var(--accent);
      background: var(--accent-soft);
      color: var(--text);
    }
    .icon {
      position: relative;
      display: grid;
      place-items: center;
      width: 46px;
      height: 46px;
      border-radius: 50%;
      background: var(--surface-sunken);
      color: var(--text-faint);
    }
    .done .icon {
      background: var(--accent);
      color: var(--on-accent);
    }
    .icon > svg {
      width: 24px;
      height: 24px;
    }
    .lock {
      position: absolute;
      right: -3px;
      bottom: -3px;
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      border: 1px solid var(--border-strong);
      border-radius: 50%;
      background: var(--surface);
      color: var(--text-muted);
    }
    .lock svg {
      width: 10px;
      height: 10px;
    }
    .name {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
      font-size: 0.74rem;
      font-weight: 600;
      line-height: 1.2;
      text-align: center;
    }
  `,
})
export class AchievementsSectionComponent {
  protected readonly icons = ICONS;
  private readonly api = inject(ApiService);
  private readonly dialog = inject(Dialog);

  readonly stats = input.required<UserStatistic>();

  protected readonly unlocked = rxResource({ stream: () => this.api.getMyAchievements() });
  protected readonly total = ACHIEVEMENTS.length;
  protected readonly filter = signal<Filter>('all');
  protected readonly filters: readonly { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'unlocked', label: 'Unlocked' },
    { value: 'locked', label: 'Locked' },
  ];

  private readonly unlockedAt = computed(() => new Map((this.unlocked.value() ?? []).map((u) => [u.id, u.unlockedAt])));

  protected readonly unlockedCount = computed(() => (this.unlocked.hasValue() ? this.unlockedAt().size : this.stats().achievements));

  protected readonly visible = computed(() => {
    const at = this.unlockedAt();
    const f = this.filter();
    return ACHIEVEMENTS.map((def) => ({ def, unlockedAt: at.get(def.id) ?? null })).filter(
      (a) => f === 'all' || (f === 'unlocked') === (a.unlockedAt !== null),
    );
  });

  protected open(def: AchievementDef, unlockedAt: number | null) {
    const s = this.stats();
    const data: AchievementDialogData = {
      def,
      unlockedAt,
      progress:
        unlockedAt === null
          ? achievementProgress(def, {
              gamesPlayed: s.gamesPlayed,
              roundsWon: s.roundsWon,
              bestStreak: s.bestStreak,
              highscore: s.highscore,
              unlocked: this.unlockedCount(),
            })
          : null,
    };
    this.dialog.open(AchievementDialogComponent, {
      width: 'min(94vw, 420px)',
      data,
      panelClass: 'app-dialog-panel',
      backdropClass: 'app-dialog-backdrop',
    });
  }
}
