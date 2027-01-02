import { LucideDynamicIcon } from '@lucide/angular';
import { CircleHelp, CodeXml, Crown, MessageSquareText, Play, Swords } from 'lucide';
import { AppIcon, iconSet } from '../../core/lucide';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { interval } from 'rxjs';
import { SITE } from '../../core/config/site.config';
import { HomeAboutComponent } from './components/home-about.component';
import { TipCardComponent } from './components/tip-card.component';
import { PlayBadgeComponent } from '../../shared/play-badge/play-badge.component';

const ICONS = iconSet({ CircleHelp, CodeXml, Crown, MessageSquareText, Play, Swords });

interface HomeLink {
  readonly label: string;
  readonly description: string;
  readonly icon: AppIcon;
  readonly route?: string;
  readonly href?: string;
  /** Hidden on phones to keep the landing page short (still reachable from the nav menu / footer). */
  readonly desktopOnly?: boolean;
}

/** Decorative demo puzzles for the title screen. */
const DEMO_TITLES = ['Casablanca', 'The Matrix', 'Jaws', 'Pulp Fiction', 'Inception', 'Star Wars'];
const STEP_MS = 650;
/** Extra ticks to hold the solved title before moving on. */
const HOLD_TICKS = 4;

@Component({
  selector: 'app-home-page',
  templateUrl: './home-page.component.html',
  styleUrl: './home-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TipCardComponent, HomeAboutComponent, LucideDynamicIcon, PlayBadgeComponent],
})
export class HomePageComponent {
  protected readonly icons = ICONS;
  protected readonly links: readonly HomeLink[] = [
    { label: 'How to play', description: 'Rules and scoring', icon: ICONS.CircleHelp, route: '/instructions' },
    { label: 'Leaderboard', description: 'See the top players', icon: ICONS.Crown, route: '/leaderboard', desktopOnly: true },
    {
      label: 'Feedback',
      description: 'Share ideas, report bugs',
      icon: ICONS.MessageSquareText,
      href: SITE.feedbackUrl,
    },
    {
      label: 'About',
      description: 'Source code on GitHub',
      icon: ICONS.CodeXml,
      href: 'https://github.com/jobeljohny/hangman',
      desktopOnly: true,
    },
  ];

  private readonly tick = signal(0);

  /** The current demo title with letters revealed one at a time (in a shuffled-looking but fixed order). */
  protected readonly demoWords = computed(() => {
    let t = this.tick();
    let idx = 0;
    // Each title lasts (letters + hold) ticks.
    for (;;) {
      const title = DEMO_TITLES[idx % DEMO_TITLES.length];
      const len = title.replace(/\s/g, '').length + HOLD_TICKS;
      if (t < len) break;
      t -= len;
      idx++;
    }
    const title = DEMO_TITLES[idx % DEMO_TITLES.length];
    const letters = [...title.replace(/\s/g, '')];
    // Reveal order: rotate by a fixed stride so letters appear scattered.
    const order = letters.map((_, i) => (i * 3) % letters.length);
    const stride = new Set(order).size === letters.length ? order : letters.map((_, i) => i);
    const revealed = new Set(stride.slice(0, t));
    let n = 0;
    return title.split(' ').map((word) =>
      [...word].map((char) => ({ char: char.toUpperCase(), shown: revealed.has(n++) })),
    );
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Browser only: the prerendered page ships the first frame, the animation starts after hydration.
    afterNextRender(() =>
      interval(STEP_MS)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe(() => this.tick.update((n) => n + 1)),
    );
  }
}
