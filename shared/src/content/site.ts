/** Public identity and links, shared by the web app and the mobile app (which links to these pages). */
export const SITE_INFO = {
  name: 'Hangman Online',
  /** Canonical origin. No trailing slash. */
  url: 'https://hangmanonline.in',
  /** Public contact for legal/privacy requests. Must be a mailbox you actually monitor. */
  contactEmail: 'jobeljohny@gmail.com',
  feedbackUrl: 'https://feedback.hangmanonline.in',
  /** Web routes, relative to `url`. */
  paths: {
    privacy: '/privacy',
    terms: '/terms',
    deleteAccount: '/delete-account',
    instructions: '/instructions',
  },
} as const;
