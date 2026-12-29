import { LucideDynamicIcon } from '@lucide/angular';
import { ChevronDown, Search } from 'lucide';
import { iconSet } from '../../../core/lucide';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import type { AdminPlayer, AdminPlayerSort } from '@hangman/shared';
import { Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { NotificationService } from '../../../core/services/notification.service';
import { SpinnerComponent } from '../../../shared/spinner/spinner.component';
import { AdminApiService } from '../admin-api.service';
import { TimeAgoPipe, describeRun, pct } from '../admin-format';

const ICONS = iconSet({ ChevronDown, Search });

const SORTS: { id: AdminPlayerSort; label: string }[] = [
  { id: 'recent', label: 'Last played' },
  { id: 'highscore', label: 'Highscore' },
  { id: 'games', label: 'Games' },
  { id: 'duels', label: 'Duels' },
  { id: 'joined', label: 'Newest' },
];

/** Searchable, sortable list of every player, with per-player details and removal. */
@Component({
  selector: 'app-player-directory',
  imports: [SpinnerComponent, TimeAgoPipe, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="controls">
      <label class="search">
        <svg [lucideIcon]="icons.Search" aria-hidden="true"></svg>
        <input
          class="field__input"
          type="search"
          placeholder="Search username or name"
          aria-label="Search players"
          autocomplete="off"
          [value]="query()"
          (input)="query.set($any($event.target).value)"
        />
      </label>
      <div class="sorts" role="group" aria-label="Sort players by">
        @for (s of sorts; track s.id) {
          <button type="button" [class.on]="sort() === s.id" [attr.aria-pressed]="sort() === s.id" (click)="sort.set(s.id)">
            {{ s.label }}
          </button>
        }
      </div>
    </div>

    @if (failed()) {
      <p class="muted">Could not load players. <button type="button" class="link" (click)="refresh()">Retry</button></p>
    } @else if (!loading() && !players().length) {
      <p class="muted">No players match "{{ query() }}".</p>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Last played</th>
              <th class="hide-sm">Latest run</th>
              <th class="num">Best</th>
              <th class="num hide-sm">Games</th>
              <th class="num hide-sm">Joined</th>
              <th><span class="visually-hidden">Details</span></th>
            </tr>
          </thead>
          <tbody>
            @for (p of players(); track p.username) {
              @let run = describeRun(p, now());
              @let open = expanded() === p.username;
              <tr class="main" [class.open]="open" (click)="toggle(p.username)">
                <td>
                  <span class="name">{{ p.username }}</span>
                  @if (p.role === 'admin') {
                    <span class="badge">admin</span>
                  }
                </td>
                <td [class.faint]="!p.lastPlayedAt">{{ p.lastPlayedAt | timeAgo: now() }}</td>
                <td class="hide-sm">
                  @if (run) {
                    <span class="run" [attr.data-tone]="run.tone">{{ run.label }}</span>
                  } @else {
                    <span class="faint">-</span>
                  }
                </td>
                <td class="num">{{ p.highscore }}</td>
                <td class="num hide-sm">{{ p.gamesPlayed }}</td>
                <td class="num hide-sm">{{ p.createdAt | timeAgo: now() }}</td>
                <td class="chev">
                  <button type="button" class="icon-btn" [attr.aria-expanded]="open" [attr.aria-label]="'Details for ' + p.username" (click)="$event.stopPropagation(); toggle(p.username)">
                    <svg [lucideIcon]="icons.ChevronDown"></svg>
                  </button>
                </td>
              </tr>
              @if (open) {
                <tr class="detail">
                  <td colspan="7">
                    <dl>
                      <div><dt>Name</dt><dd>{{ [p.firstName, p.lastName].join(' ').trim() || '-' }}</dd></div>
                      <div><dt>Joined</dt><dd>{{ p.createdAt | timeAgo: now() }}</dd></div>
                      <div><dt>Games</dt><dd>{{ p.gamesPlayed }}</dd></div>
                      <div><dt>Rounds won</dt><dd>{{ p.roundsWon }}</dd></div>
                      <div><dt>Round win rate</dt><dd>{{ winRate(p) }}%</dd></div>
                      <div><dt>Streak (now / best)</dt><dd>{{ p.currentStreak }} / {{ p.bestStreak }}</dd></div>
                      <div><dt>Achievements</dt><dd>{{ p.achievements }}</dd></div>
                      <div><dt>Duels (played / won)</dt><dd>{{ p.duelsPlayed }} / {{ p.duelsWon }}</dd></div>
                      <div class="wide">
                        <dt>Latest run</dt>
                        <dd>
                          @if (p.run; as r) {
                            {{ run?.label }}, {{ r.score }} pts, {{ r.lives }} lives left · <em>{{ r.title }}</em>
                          } @else {
                            No saved run
                          }
                        </dd>
                      </div>
                    </dl>
                    <button type="button" class="btn btn--danger btn--sm" [disabled]="deleting()" (click)="remove(p.username)">
                      {{ armed() === p.username ? 'Click again to delete ' + p.username : 'Delete player' }}
                    </button>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
      <div class="foot">
        @if (loading()) {
          <app-spinner [size]="24" />
        } @else if (hasMore()) {
          <button type="button" class="btn btn--secondary btn--sm" (click)="loadMore()">Load more</button>
        }
      </div>
    }
  `,
  styles: `
    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      margin-bottom: var(--space-4);
    }
    .search {
      position: relative;
      flex: 1 1 220px;

      svg {
        position: absolute;
        top: 50%;
        left: var(--space-3);
        width: 16px;
        height: 16px;
        transform: translateY(-50%);
        color: var(--text-faint);
      }
      input {
        padding-left: 2.25rem;
      }
    }
    .sorts {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
      padding: 3px;
      border-radius: var(--radius-pill);
      background: var(--surface-sunken);

      button {
        padding: 0 var(--space-3);
        min-height: 38px;
        border: 0;
        border-radius: var(--radius-pill);
        background: transparent;
        color: var(--text-muted);
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;

        &.on {
          background: var(--accent);
          color: var(--on-accent);
        }
      }
    }
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
    }
    th {
      padding: var(--space-2);
      text-align: left;
      font-size: 0.7rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--text-faint);
      border-bottom: 1px solid var(--border);
    }
    td {
      padding: var(--space-2);
      border-bottom: 1px solid var(--border);
      vertical-align: middle;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    tr.main {
      cursor: pointer;

      &:hover,
      &.open {
        background: var(--surface-sunken);
      }
    }
    .name {
      font-weight: 600;
      word-break: break-all;
    }
    .badge {
      margin-left: var(--space-2);
      padding: 1px 6px;
      border-radius: var(--radius-pill);
      background: var(--accent-soft);
      color: var(--accent);
      font-size: 0.65rem;
      font-weight: 700;
      text-transform: uppercase;
    }
    .faint {
      color: var(--text-faint);
    }
    .run {
      font-size: 0.82rem;
      color: var(--text-muted);

      &::before {
        content: '';
        display: inline-block;
        width: 7px;
        height: 7px;
        margin-right: 6px;
        border-radius: 50%;
        background: var(--text-faint);
        vertical-align: 1px;
      }
      &[data-tone='live'] {
        color: var(--text);
        &::before {
          background: var(--success);
          box-shadow: 0 0 0 3px var(--success-soft);
        }
      }
      &[data-tone='lost']::before {
        background: var(--danger);
      }
      &[data-tone='won']::before {
        background: var(--accent);
      }
    }
    .chev {
      width: 1%;
    }
    .icon-btn {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;

      svg {
        width: 18px;
        height: 18px;
        transition: transform var(--duration-fast);
      }
      &[aria-expanded='true'] svg {
        transform: rotate(180deg);
      }
    }
    tr.detail td {
      padding: var(--space-4);
      background: var(--surface-sunken);
    }
    dl {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: var(--space-3);
      margin: 0 0 var(--space-4);

      .wide {
        grid-column: 1 / -1;
      }
      dt {
        font-size: 0.7rem;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-faint);
      }
      dd {
        margin: 0;
        font-weight: 500;
      }
    }
    .foot {
      display: flex;
      justify-content: center;
      padding-top: var(--space-4);
    }
    .muted {
      color: var(--text-muted);
    }
    .link {
      border: 0;
      background: none;
      color: var(--accent);
      font-weight: 600;
      cursor: pointer;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    @media (max-width: 767.98px) {
      .hide-sm {
        display: none;
      }
    }
  `,
})
export class PlayerDirectoryComponent {
  protected readonly icons = ICONS;
  private readonly api = inject(AdminApiService);
  private readonly notify = inject(NotificationService);

  /** Ticking clock from the page, so relative times stay fresh. */
  readonly now = input.required<number>();
  /** Fires after a player is removed, so the page can refresh its totals. */
  readonly deleted = output<string>();

  protected readonly sorts = SORTS;
  protected readonly describeRun = describeRun;
  protected readonly query = signal('');
  protected readonly sort = signal<AdminPlayerSort>('recent');
  protected readonly players = signal<AdminPlayer[]>([]);
  protected readonly hasMore = signal(false);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly expanded = signal<string | null>(null);
  protected readonly armed = signal<string | null>(null);
  protected readonly deleting = signal(false);

  private readonly debouncedQuery = toSignal(toObservable(this.query).pipe(debounceTime(250), distinctUntilChanged()), {
    initialValue: '',
  });
  private request?: Subscription;
  private armTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const q = this.debouncedQuery();
      const sort = this.sort();
      untracked(() => this.fetch(q, sort, 0));
    });
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      clearTimeout(this.armTimer);
    });
  }

  refresh() {
    this.fetch(this.debouncedQuery(), this.sort(), 0);
  }

  protected loadMore() {
    this.fetch(this.debouncedQuery(), this.sort(), this.players().length);
  }

  protected toggle(username: string) {
    this.expanded.update((cur) => (cur === username ? null : username));
    this.armed.set(null);
  }

  protected winRate(p: AdminPlayer) {
    // Every finished game ends with exactly one lost round.
    return pct(p.roundsWon, p.roundsWon + p.gamesPlayed);
  }

  /** First click arms the delete for a few seconds; the second click confirms it. */
  protected remove(username: string) {
    clearTimeout(this.armTimer);
    if (this.armed() !== username) {
      this.armed.set(username);
      this.armTimer = setTimeout(() => this.armed.set(null), 4000);
      return;
    }
    this.armed.set(null);
    this.deleting.set(true);
    this.api.removeUser(username).subscribe({
      next: () => {
        this.deleting.set(false);
        this.players.update((list) => list.filter((p) => p.username !== username));
        this.expanded.set(null);
        this.notify.adminSuccess(`Removed ${username}`);
        this.deleted.emit(username);
      },
      error: (err: { error?: { error?: string } }) => {
        this.deleting.set(false);
        console.error(err);
        this.notify.adminError(
          err?.error?.error === 'CANNOT_DELETE_SELF' ? 'You cannot delete your own account here' : undefined,
        );
      },
    });
  }

  private fetch(q: string, sort: AdminPlayerSort, offset: number) {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    this.request = this.api.players(q.trim(), sort, offset).subscribe({
      next: (page) => {
        this.players.update((list) => (offset ? [...list, ...page.players] : page.players));
        this.hasMore.set(page.hasMore);
        this.loading.set(false);
      },
      error: (err) => {
        console.error(err);
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }
}
