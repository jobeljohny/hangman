import { LucideDynamicIcon } from '@lucide/angular';
import { Crown, Swords, Timer } from 'lucide';
import { AppIcon, iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaqItem, MAX_DUEL_PLAYERS, faqFor } from '@hangman/shared';

const ICONS = iconSet({ Crown, Swords, Timer });

interface Feature {
  readonly icon: AppIcon;
  readonly title: string;
  readonly text: string;
  readonly link?: { readonly label: string; readonly route: string };
}

/**
 * Below-the-fold intro, features and short FAQ for the homepage. Static content, prerendered with
 * the page so search engines get real text (the title screen above is mostly visual).
 */
@Component({
  selector: 'app-home-about',
  templateUrl: './home-about.component.html',
  styleUrl: './home-about.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LucideDynamicIcon],
})
export class HomeAboutComponent {
  protected readonly features: readonly Feature[] = [
    {
      icon: ICONS.Timer,
      title: 'Beat the clock',
      text: 'Sixty seconds and six lives per round. Chain solved rounds together for bonus points and a bigger score.',
    },
    {
      icon: ICONS.Crown,
      title: 'Climb the leaderboard',
      text: 'Sign in to save your runs and rank globally by highscore, rounds won and best streak.',
      link: { label: 'See the top players', route: '/leaderboard' },
    },
    {
      icon: ICONS.Swords,
      title: 'Duel your friends',
      text: `Open a room, share the code and race up to ${MAX_DUEL_PLAYERS - 1} friends to solve the same movie titles.`,
      link: { label: 'Start a duel', route: '/duel' },
    },
  ];

  protected readonly faq: readonly FaqItem[] = faqFor('web').filter((f) => f.home);
}
