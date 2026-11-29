import { LucideCircleHelp, LucideCrown, LucideCodeXml, LucidePlay, LucideDynamicIcon, LucideIcon } from '@lucide/angular';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TipCardComponent } from './components/tip-card.component';

interface HomeLink {
  readonly label: string;
  readonly description: string;
  readonly icon: LucideIcon;
  readonly route?: string;
  readonly href?: string;
}

@Component({
  selector: 'app-home-page',
  templateUrl: './home-page.component.html',
  styleUrl: './home-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TipCardComponent, LucidePlay, LucideDynamicIcon],
})
export class HomePageComponent {
  protected readonly links: readonly HomeLink[] = [
    { label: 'How to play', description: 'Rules and scoring', icon: LucideCircleHelp, route: '/instructions' },
    { label: 'Leaderboard', description: 'See the top players', icon: LucideCrown, route: '/leaderboard' },
    {
      label: 'About',
      description: 'Source code and bug reports',
      icon: LucideCodeXml,
      href: 'https://github.com/jobeljohny/hangman',
    },
  ];
}
