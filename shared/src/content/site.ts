/** Public identity and links, shared by the web app and the mobile app (which links to these pages). */
export const SITE_INFO = {
  name: 'Hangman Online',
  /** Canonical origin. No trailing slash. */
  url: 'https://hangmanonline.in',
  /** Public contact for legal/privacy requests. Must be a mailbox you actually monitor. */
  contactEmail: 'jobeljohny@gmail.com',
  feedbackUrl: 'https://feedback.hangmanonline.in',
  /** Android app listing on Google Play. */
  playStoreUrl: 'https://play.google.com/store/apps/details?id=in.hangmanonline.app',
  /** Web routes, relative to `url`. */
  paths: {
    privacy: '/privacy',
    terms: '/terms',
    deleteAccount: '/delete-account',
    instructions: '/instructions',
  },
} as const;

/** Share text for a finished solo run (native share sheet, Web Share API or clipboard). */
export function runShareText(roundsWon: number, score: number): string {
  const brag =
    roundsWon > 0
      ? `I guessed ${roundsWon} ${roundsWon === 1 ? 'movie' : 'movies'} in a row and scored ${score} points in ${SITE_INFO.name} 🎬`
      : `I just played ${SITE_INFO.name} 🎬`;
  return `${brag} Can you beat me? ${SITE_INFO.url}`;
}
