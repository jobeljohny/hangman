import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    title: 'Hangman',
    loadComponent: () => import('./features/home/home-page.component').then((m) => m.HomePageComponent),
  },
  {
    path: 'game',
    title: 'Play · Hangman',
    loadComponent: () => import('./features/game/game-page.component').then((m) => m.GamePageComponent),
  },
  {
    path: 'leaderboard',
    title: 'Leaderboard · Hangman',
    loadComponent: () => import('./features/leaderboard/leaderboard.component').then((m) => m.LeaderboardComponent),
  },
  {
    path: 'stats',
    title: 'Your stats · Hangman',
    canActivate: [authGuard],
    loadComponent: () => import('./features/stats/stats-page.component').then((m) => m.StatsPageComponent),
  },
  {
    path: 'instructions',
    title: 'How to play · Hangman',
    loadComponent: () =>
      import('./features/instructions/instructions-page.component').then((m) => m.InstructionsPageComponent),
  },
  {
    path: 'admin',
    title: 'Admin · Hangman',
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./features/admin/admin-page.component').then((m) => m.AdminPageComponent),
  },
  { path: '**', redirectTo: '' },
];
