import {
  LucideAward,
  LucideClapperboard,
  LucideCrown,
  LucideEye,
  LucideFilm,
  LucideFlame,
  LucideGem,
  LucideGlasses,
  LucideInfinity,
  LucideLandmark,
  LucideMegaphone,
  LucidePopcorn,
  LucideScrollText,
  LucideSparkles,
  LucideStar,
  LucideSwords,
  LucideTicket,
  LucideVideo,
  LucideWandSparkles,
  LucideZap,
} from '@lucide/angular';

/** Player titles, earned by total rounds won. */
export const TIERS = [
  { name: 'Rookie', min: 0, icon: LucideTicket, joke: 'Still thinks Citizen Kane is a fruit.' },
  { name: 'Apprentice', min: 10, icon: LucidePopcorn, joke: 'Here for the popcorn, staying for the plot.' },
  { name: 'Regular', min: 30, icon: LucideFilm, joke: 'The usher knows your name now.' },
  { name: 'Cinephile', min: 75, icon: LucideGlasses, joke: 'Says "the book was better" unprompted.' },
  { name: 'Maestro', min: 150, icon: LucideClapperboard, joke: 'Yells "cut!" at home videos.' },
  { name: 'Buff', min: 300, icon: LucideVideo, joke: 'Has opinions about aspect ratios.' },
  { name: 'Critic', min: 500, icon: LucideScrollText, joke: 'Gave 3 stars to a masterpiece, just because.' },
  { name: 'Aficionado', min: 800, icon: LucideAward, joke: 'Watches the credits. All of them.' },
  { name: 'Curator', min: 1200, icon: LucideLandmark, joke: 'Your DVD shelf has its own insurance.' },
  { name: 'Auteur', min: 2000, icon: LucideMegaphone, joke: 'Wears a scarf indoors. Artistic reasons.' },
  { name: 'Virtuoso', min: 3000, icon: LucideWandSparkles, joke: 'Guesses the movie from one letter. Rude.' },
  { name: 'Connoisseur', min: 4500, icon: LucideGem, joke: 'Can taste the difference between sequels.' },
  { name: 'Visionary', min: 7000, icon: LucideEye, joke: 'Saw the plot twist in the trailer.' },
  { name: 'Luminary', min: 10000, icon: LucideSparkles, joke: 'Hollywood calls you for trivia.' },
  { name: 'Icon', min: 15000, icon: LucideStar, joke: 'Has a star on the Walk of Fame. Self-installed.' },
  { name: 'Master', min: 25000, icon: LucideSwords, joke: 'Duels people over the best Bond.' },
  { name: 'Grandmaster', min: 40000, icon: LucideCrown, joke: 'Films quote YOU now.' },
  { name: 'Legend', min: 60000, icon: LucideFlame, joke: 'The Academy renamed a category after you.' },
  { name: 'Mythic', min: 80000, icon: LucideZap, joke: 'Existed before cinema. Allegedly.' },
  { name: 'Immortal', min: 100000, icon: LucideInfinity, joke: 'Go outside. The movies will wait.' },
] as const;

/** The title earned for a given number of total rounds won. */
export function tierFor(roundsWon: number) {
  return TIERS.reduce((acc, t) => (roundsWon >= t.min ? t : acc), TIERS[0]);
}
