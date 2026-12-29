import { LucideDynamicIcon } from '@lucide/angular';
import { Activity, Award, Film, Gamepad2, Radio, RefreshCw, ServerCrash, Swords, Target, Users, Wrench } from 'lucide';
import { iconSet } from '../../core/lucide';
import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ACHIEVEMENTS, achievementById } from '@hangman/shared';
import { NotificationService } from '../../core/services/notification.service';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { StateMessageComponent } from '../../shared/state-message/state-message.component';
import { AdminApiService } from './admin-api.service';
import { TimeAgoPipe, describeRun, pct } from './admin-format';
import { BarListComponent, type BarListItem } from './components/bar-list.component';
import { DayBarsComponent } from './components/day-bars.component';
import { PlayerDirectoryComponent } from './components/player-directory.component';

const ICONS = iconSet({ Activity, Award, Film, Gamepad2, Radio, RefreshCw, ServerCrash, Swords, Target, Users, Wrench });

type Pending = 'reset-stats' | null;

/** Admin dashboard: player activity and engagement insights, a player directory, and maintenance tools. */
@Component({
  selector: 'app-admin-page',
  templateUrl: './admin-page.component.html',
  styleUrl: './admin-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BarListComponent,
    DatePipe,
    DayBarsComponent,
    DecimalPipe,
    LucideDynamicIcon,
    PlayerDirectoryComponent,
    SpinnerComponent,
    StateMessageComponent,
    TimeAgoPipe,
  ],
})
export class AdminPageComponent {
  protected readonly icons = { ...ICONS, error: ICONS.ServerCrash };
  private readonly api = inject(AdminApiService);
  private readonly notify = inject(NotificationService);
  private readonly directory = viewChild(PlayerDirectoryComponent);

  protected readonly overview = rxResource({ stream: () => this.api.overview() });
  protected readonly describeRun = describeRun;
  /** Ticks so every "x ago" stays current without refetching. */
  protected readonly now = signal(Date.now());
  protected readonly pending = signal<Pending>(null);
  protected readonly backfilling = signal(false);
  private confirmTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const tick = setInterval(() => this.now.set(Date.now()), 15_000);
      destroyRef.onDestroy(() => clearInterval(tick));
    });
    destroyRef.onDestroy(() => clearTimeout(this.confirmTimer));
  }

  protected readonly kpis = computed(() => {
    const t = this.overview.value()?.totals;
    if (!t) return [];
    return [
      { label: 'Players', value: t.users, note: `+${t.new7d} this week`, icon: ICONS.Users },
      { label: 'Online now', value: t.online, note: 'played in the last 15 min', icon: ICONS.Radio, live: t.online > 0 },
      { label: 'Active today', value: t.active24h, note: `${t.active7d} this week · ${t.active30d} this month`, icon: ICONS.Activity },
      { label: 'Games played', value: t.gamesPlayed, note: `${t.gamesPlayed ? (t.roundsWon / t.gamesPlayed).toFixed(1) : 0} wins per game`, icon: ICONS.Gamepad2 },
      { label: 'Round win rate', value: pct(t.roundsWon, t.roundsWon + t.gamesPlayed), suffix: '%', note: `${t.roundsWon} rounds won`, icon: ICONS.Target },
      { label: 'Achievements', value: t.achievementUnlocks, note: `held by ${pct(t.playersWithAchievements, t.users)}% of players`, icon: ICONS.Award },
    ];
  });

  /** When players were last seen: buckets add up to every account. */
  protected readonly recency = computed<BarListItem[]>(() => {
    const t = this.overview.value()?.totals;
    if (!t) return [];
    const rows: [string, number][] = [
      ['Last 24 hours', t.active24h],
      ['1 to 7 days ago', t.active7d - t.active24h],
      ['8 to 30 days ago', t.active30d - t.active7d],
      ['Over 30 days ago', t.seen - t.active30d],
      ['Never played', t.users - t.seen],
    ];
    return rows.map(([label, value]) => ({ label, value, note: `${pct(value, t.users)}%` }));
  });

  /** How far sign-ups get. Each step is a share of all accounts. */
  protected readonly funnel = computed<BarListItem[]>(() => {
    const t = this.overview.value()?.totals;
    if (!t) return [];
    const rows: [string, number][] = [
      ['Signed up', t.users],
      ['Played a game', t.played],
      ['Won a round', t.wonARound],
      ['10+ games', t.played10],
      ['50+ games', t.played50],
    ];
    return rows.map(([label, value]) => ({ label, value, note: `${pct(value, t.users)}%` }));
  });

  protected readonly achievements = computed(() => {
    const o = this.overview.value();
    if (!o) return null;
    const players = Math.max(1, o.totals.played);
    const held = o.achievementCounts
      .map((c) => ({ ...c, def: achievementById(c.id) }))
      .filter((c) => !!c.def)
      .map((c) => ({ title: c.def!.title, desc: c.def!.desc, count: c.count, share: pct(c.count, players) }));
    const byCount = [...held].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
    const heldIds = new Set(o.achievementCounts.map((c) => c.id));
    return {
      common: byCount.slice(0, 5),
      rare: byCount.slice(-5).reverse(),
      unclaimed: ACHIEVEMENTS.filter((a) => !heldIds.has(a.id)).length,
      catalogSize: ACHIEVEMENTS.length,
      recent: o.recentUnlocks.map((u) => ({ ...u, title: achievementById(u.id)?.title ?? u.id })),
    };
  });

  protected reload() {
    this.now.set(Date.now());
    this.overview.reload();
    this.directory()?.refresh();
  }

  protected onPlayerDeleted() {
    this.overview.reload();
  }

  protected backfill() {
    this.backfilling.set(true);
    let users = 0;
    let awarded = 0;
    const page = (after?: string) =>
      this.api.backfillAchievements(after).subscribe({
        next: (res) => {
          users += res.processed;
          awarded += res.awarded;
          if (res.next) {
            page(res.next);
            return;
          }
          this.backfilling.set(false);
          this.notify.adminSuccess(`Backfilled: ${awarded} unlocks across ${users} players`);
          this.overview.reload();
        },
        error: (err) => {
          this.backfilling.set(false);
          this.fail(err);
        },
      });
    page();
  }

  protected resetStats() {
    if (!this.confirm('reset-stats')) return;
    this.api.resetStatistics().subscribe({
      next: () => {
        this.notify.adminSuccess('Statistics reset');
        this.reload();
      },
      error: (err) => this.fail(err),
    });
  }

  /** First click arms the action for a few seconds; the second click confirms it. */
  private confirm(action: Exclude<Pending, null>): boolean {
    clearTimeout(this.confirmTimer);
    if (this.pending() === action) {
      this.pending.set(null);
      return true;
    }
    this.pending.set(action);
    this.confirmTimer = setTimeout(() => this.pending.set(null), 4000);
    return false;
  }

  private fail(err: unknown) {
    console.error(err);
    this.notify.adminError();
  }
}
