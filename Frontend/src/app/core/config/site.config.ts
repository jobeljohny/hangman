import { SITE_INFO } from '@hangman/shared';

/**
 * Public site identity, used for canonical URLs and social/SEO metadata. Name, URL and contact
 * details come from @hangman/shared (also used by the mobile app); the SEO fields are web-only.
 */
export const SITE = {
  ...SITE_INFO,
  defaultTitle: 'Hangman Online – Free Movie Guessing Game',
  defaultDescription:
    'Play Hangman online for free. Guess the hidden movie title letter by letter in 60 seconds with six lives, chain rounds for bonus points and climb the global leaderboard.',
  ogImage: '/og-image.png',
  repoUrl: 'https://github.com/jobeljohny/hangman',
} as const;

/** Per-route SEO, set via `data: { seo: {...} }` in the route config. */
export interface RouteSeo {
  readonly description?: string;
  /** Keep the page out of search results (personal / admin screens). */
  readonly noindex?: boolean;
}
