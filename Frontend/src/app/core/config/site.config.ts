/** Public site identity, used for canonical URLs and social/SEO metadata. */
export const SITE = {
  name: 'Hangman Online',
  /** Canonical origin. No trailing slash. */
  url: 'https://hangmanonline.in',
  defaultTitle: 'Hangman Online – Free Movie Guessing Game',
  defaultDescription:
    'Play Hangman online for free. Guess the hidden movie title letter by letter in 60 seconds with six lives, chain rounds for bonus points and climb the global leaderboard.',
  ogImage: '/og-image.png',
  /** Public contact for legal/privacy requests. Must be a mailbox you actually monitor. */
  contactEmail: 'jobeljohny@gmail.com',
  feedbackUrl: 'https://feedback.hangmanonline.in',
} as const;

/** Per-route SEO, set via `data: { seo: {...} }` in the route config. */
export interface RouteSeo {
  readonly description?: string;
  /** Keep the page out of search results (personal / admin screens). */
  readonly noindex?: boolean;
}
