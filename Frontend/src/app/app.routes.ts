import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    title: 'Hangman Online – Free Movie Guessing Game',
    data: {
      seo: {
        description:
          'Play Hangman online for free. Guess the hidden movie title letter by letter in 60 seconds with six lives, chain rounds for bonus points and climb the global leaderboard.',
      },
    },
    loadComponent: () => import('./features/home/home-page.component').then((m) => m.HomePageComponent),
  },
  {
    path: 'game',
    title: 'Play Hangman Online – Guess the Movie',
    data: { seo: { noindex: true } },
    loadComponent: () => import('./features/game/game-page.component').then((m) => m.GamePageComponent),
  },
  {
    path: 'duel',
    title: 'Duel – Play Hangman With Friends | Hangman Online',
    data: { seo: { noindex: true } },
    loadComponent: () => import('./features/duel/duel-entry-page.component').then((m) => m.DuelEntryPageComponent),
  },
  {
    path: 'duel/:code',
    title: 'Duel | Hangman Online',
    data: { seo: { noindex: true } },
    loadComponent: () => import('./features/duel/duel-room-page.component').then((m) => m.DuelRoomPageComponent),
  },
  {
    path: 'leaderboard',
    title: 'Leaderboard – Top Hangman Players | Hangman Online',
    data: {
      seo: {
        description:
          'The global Hangman Online leaderboard: top players ranked by highscore, rounds won and best streak. Sign in to save your runs and climb the ranks.',
      },
    },
    loadComponent: () => import('./features/leaderboard/leaderboard.component').then((m) => m.LeaderboardComponent),
  },
  {
    path: 'stats',
    title: 'Your Stats | Hangman Online',
    data: { seo: { noindex: true } },
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-page.component').then((m) => m.StatsPageComponent),
  },
  {
    path: 'stats/titles',
    title: 'Titles | Hangman Online',
    data: { seo: { noindex: true } },
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/tiers-page.component').then((m) => m.TiersPageComponent),
  },
  {
    path: 'settings',
    title: 'Settings | Hangman Online',
    data: { seo: { noindex: true } },
    loadComponent: () => import('./features/settings/settings-page.component').then((m) => m.SettingsPageComponent),
  },
  {
    path: 'instructions',
    title: 'How to Play Hangman – Rules & Scoring | Hangman Online',
    data: {
      seo: {
        description:
          'Learn how to play movie Hangman: guess letters, keep your six lives, beat the 60-second clock and chain rounds for a higher score.',
      },
    },
    loadComponent: () =>
      import('./features/instructions/instructions-page.component').then((m) => m.InstructionsPageComponent),
  },
  {
    path: 'privacy',
    title: 'Privacy Policy | Hangman Online',
    data: {
      seo: {
        description:
          'How Hangman Online collects, uses and protects your data: Google sign-in, leaderboard profile, gameplay stats, local storage and your rights, including account deletion.',
      },
    },
    loadComponent: () => import('./features/legal/privacy-page.component').then((m) => m.PrivacyPageComponent),
  },
  {
    path: 'terms',
    title: 'Terms of Service | Hangman Online',
    data: {
      seo: {
        description:
          'The terms for using Hangman Online: acceptable use, usernames and leaderboard rules, accounts, intellectual property and liability.',
      },
    },
    loadComponent: () => import('./features/legal/terms-page.component').then((m) => m.TermsPageComponent),
  },
  {
    path: 'delete-account',
    title: 'Delete Your Account | Hangman Online',
    data: {
      seo: {
        description:
          'How to delete your Hangman Online account and personal data: how to request it, what is removed, what is kept and how long it takes.',
      },
    },
    loadComponent: () =>
      import('./features/legal/delete-account-page.component').then((m) => m.DeleteAccountPageComponent),
  },
  {
    path: 'admin',
    title: 'Admin | Hangman Online',
    data: { seo: { noindex: true } },
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./features/admin/admin-page.component').then((m) => m.AdminPageComponent),
  },
  { path: '**', redirectTo: '' },
];
