import { Routes } from '@angular/router';
import { adminGuard } from './gaurds/admin.guard';
import { authGuard } from './gaurds/auth.guard';

export const routes: Routes = [
  {
    path: 'about',
    loadChildren: () =>
      new Promise(() => {
        window.open('https://github.com/jobeljohny/hangman', '_blank');
      }),
  },
  {
    path: '',
    loadComponent: () => import('./components/homepage/homepage.component').then((m) => m.HomepageComponent),
  },
  {
    path: 'game',
    loadComponent: () => import('./components/gameplay/gameplay.component').then((m) => m.GameplayComponent),
  },
  {
    path: 'leaderboard',
    loadComponent: () =>
      import('./components/leaderboard/leaderboard.component').then((m) => m.LeaderboardComponent),
  },
  {
    path: 'stats',
    loadComponent: () => import('./components/stats-page/stats-page.component').then((m) => m.StatsPageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'instructions',
    loadComponent: () =>
      import('./components/instructions-page/instructions-page.component').then((m) => m.InstructionsPageComponent),
  },
  {
    path: 'admin',
    loadComponent: () =>
      import('./components/admin-tools/admin-tools.component').then((m) => m.AdminToolsComponent),
    canActivate: [authGuard, adminGuard],
  },
];
