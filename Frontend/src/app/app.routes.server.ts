import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Build-time rendering (static output, no Node server at runtime).
 * Public, crawlable pages are prerendered to HTML; anything personal or
 * session-driven renders in the browser from `index.csr.html`.
 */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'instructions', renderMode: RenderMode.Prerender },
  { path: 'leaderboard', renderMode: RenderMode.Prerender },
  { path: 'privacy', renderMode: RenderMode.Prerender },
  { path: 'terms', renderMode: RenderMode.Prerender },
  { path: 'delete-account', renderMode: RenderMode.Prerender },
  { path: 'game', renderMode: RenderMode.Client },
  { path: 'stats', renderMode: RenderMode.Client },
  { path: 'settings', renderMode: RenderMode.Client },
  { path: 'duel', renderMode: RenderMode.Client },
  { path: 'duel/:code', renderMode: RenderMode.Client },
  { path: 'admin', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Client },
];
