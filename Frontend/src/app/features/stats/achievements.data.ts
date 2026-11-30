import {
  LucideActivity,
  LucideAperture,
  LucideArrowDownAZ,
  LucideArrowDownToLine,
  LucideAward,
  LucideBadgeCheck,
  LucideBasketball,
  LucideBrainCircuit,
  LucideEraser,
  LucideGalleryVerticalEnd,
  LucideRibbon,
  LucideBadgeDollarSign,
  LucideBedDouble,
  LucideBrain,
  LucideCake,
  LucideCalculator,
  LucideCalendar,
  LucideCalendarCheck,
  LucideCalendarDays,
  LucideCamera,
  LucideChartNoAxesColumnIncreasing,
  LucideChevronsRight,
  LucideCircleOff,
  LucideClapperboard,
  LucideCloudSun,
  LucideCoins,
  LucideCrown,
  LucideDices,
  LucideDoorOpen,
  LucideDroplets,
  LucideFilm,
  LucideFingerprint,
  LucideFish,
  LucideFlame,
  LucideFrown,
  LucideGavel,
  LucideGem,
  LucideGhost,
  LucideGraduationCap,
  LucideHand,
  LucideHeartCrack,
  LucideHeartPulse,
  LucideHourglass,
  LucideIcon,
  LucideImage,
  LucideKeyboard,
  LucideLamp,
  LucideLandmark,
  LucideLayers,
  LucideLeaf,
  LucideLibrary,
  LucideMartini,
  LucideMedal,
  LucideMic,
  LucideMinimize2,
  LucideMountainSnow,
  LucideMoon,
  LucideMoonStar,
  LucideNewspaper,
  LucideOrbit,
  LucidePiggyBank,
  LucidePlay,
  LucidePopcorn,
  LucideQuote,
  LucideRabbit,
  LucideRepeat,
  LucideRocket,
  LucideRoute,
  LucideRuler,
  LucideScissors,
  LucideScroll,
  LucideShield,
  LucideShieldCheck,
  LucideSkull,
  LucideSnowflake,
  LucideSofa,
  LucideSparkles,
  LucideSprout,
  LucideStar,
  LucideSunrise,
  LucideTarget,
  LucideThumbsUp,
  LucideTicket,
  LucideTicketCheck,
  LucideTimer,
  LucideTrendingDown,
  LucideTrendingUp,
  LucideTrophy,
  LucideUsers,
  LucideVolume2,
  LucideWind,
  LucideZap,
  LucideAlarmClockOff,
  LucideAnchor,
  LucideBomb,
  LucideEyeOff,
  LucideMapPin,
  LucideMusic,
} from '@lucide/angular';

export type AchievementCategory =
  | 'Rounds'
  | 'Games'
  | 'Streaks'
  | 'Score'
  | 'Loyalty'
  | 'Skill'
  | 'Speed'
  | 'Jackpots'
  | 'Titles'
  | 'Heartbreak'
  | 'Collector';

/** Counters an achievement's progress bar can be derived from (mirrors the Worker's criteria). */
export type ProgressStat = 'gamesPlayed' | 'roundsWon' | 'bestStreak' | 'highscore' | 'count';

export interface AchievementDef {
  /** Permanent. Matches the Worker catalog (worker/src/achievements.ts) and the rows in user_achievements. */
  readonly id: string;
  readonly title: string;
  readonly desc: string;
  readonly icon: LucideIcon;
  readonly cat: AchievementCategory;
  /** Counter-based achievements carry their target so locked ones can show progress. */
  readonly stat?: ProgressStat;
  readonly target?: number;
}

/**
 * Display data for every achievement, in the Worker's order.
 * Keep one entry per line: scripts/check-achievements.mjs compares ids and targets with the Worker catalog.
 * Adding one = append a line here + a line in worker/src/achievements.ts (no migration).
 */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // ---- rounds won ----------------------------------------------------------------
  { id: 'rounds_1', title: 'Opening Credits', desc: 'Win your first round. Roll the film!', icon: LucidePlay, cat: 'Rounds', stat: 'roundsWon', target: 1 },
  { id: 'rounds_5', title: 'Getting the Hang of It', desc: 'Win 5 rounds. Pun absolutely intended.', icon: LucideHand, cat: 'Rounds', stat: 'roundsWon', target: 5 },
  { id: 'rounds_10', title: 'Double Digits', desc: 'Win 10 rounds. Your parents would be vaguely impressed.', icon: LucideBadgeCheck, cat: 'Rounds', stat: 'roundsWon', target: 10 },
  { id: 'rounds_25', title: 'Popcorn Prodigy', desc: 'Win 25 rounds. Butter levels: rising.', icon: LucidePopcorn, cat: 'Rounds', stat: 'roundsWon', target: 25 },
  { id: 'rounds_50', title: 'Fifty Shades of Correct', desc: 'Win 50 rounds. Every shade was the right one.', icon: LucideLayers, cat: 'Rounds', stat: 'roundsWon', target: 50 },
  { id: 'rounds_100', title: 'Century Club', desc: 'Win 100 rounds. Hollywood called. It was a wrong number.', icon: LucideMedal, cat: 'Rounds', stat: 'roundsWon', target: 100 },
  { id: 'rounds_250', title: 'The Plot Thickens', desc: 'Win 250 rounds. So does your résumé.', icon: LucideScroll, cat: 'Rounds', stat: 'roundsWon', target: 250 },
  { id: 'rounds_500', title: 'Keyboard Warrior', desc: 'Win 500 rounds. Your keyboard is filing for overtime.', icon: LucideKeyboard, cat: 'Rounds', stat: 'roundsWon', target: 500 },
  { id: 'rounds_1000', title: 'Four Digits Deep', desc: 'Win 1,000 rounds. At this point it is a lifestyle.', icon: LucideRocket, cat: 'Rounds', stat: 'roundsWon', target: 1000 },
  { id: 'rounds_2500', title: 'The Reel Deal', desc: 'Win 2,500 rounds. No pun left unturned.', icon: LucideFilm, cat: 'Rounds', stat: 'roundsWon', target: 2500 },
  { id: 'rounds_5000', title: 'Local Legend', desc: 'Win 5,000 rounds. The cinema named a seat after you.', icon: LucideLandmark, cat: 'Rounds', stat: 'roundsWon', target: 5000 },
  { id: 'rounds_10000', title: 'Ten Thousand Takes', desc: 'Win 10,000 rounds. Even Kubrick would call that excessive.', icon: LucideCamera, cat: 'Rounds', stat: 'roundsWon', target: 10000 },
  { id: 'rounds_25000', title: 'Touch Grass (Optional)', desc: 'Win 25,000 rounds. We are not judging. Okay, a little.', icon: LucideSprout, cat: 'Rounds', stat: 'roundsWon', target: 25000 },

  // ---- games played --------------------------------------------------------------
  { id: 'games_1', title: 'Ticket Stub', desc: 'Start your first game. Welcome to the show.', icon: LucideTicket, cat: 'Games', stat: 'gamesPlayed', target: 1 },
  { id: 'games_5', title: 'Return Customer', desc: 'Play 5 games. The usher recognises you.', icon: LucideRepeat, cat: 'Games', stat: 'gamesPlayed', target: 5 },
  { id: 'games_10', title: 'Season Pass', desc: 'Play 10 games. Commitment issues? Not here.', icon: LucideCalendarCheck, cat: 'Games', stat: 'gamesPlayed', target: 10 },
  { id: 'games_25', title: 'Regular Seat', desc: 'Play 25 games. They stopped checking your ticket.', icon: LucideSofa, cat: 'Games', stat: 'gamesPlayed', target: 25 },
  { id: 'games_50', title: 'Film Club President', desc: 'Play 50 games. Meetings are on Thursdays. Obviously.', icon: LucideUsers, cat: 'Games', stat: 'gamesPlayed', target: 50 },
  { id: 'games_100', title: 'Hundred Game Club', desc: 'Play 100 games. Sleep is a rumour.', icon: LucideMoonStar, cat: 'Games', stat: 'gamesPlayed', target: 100 },
  { id: 'games_250', title: 'Midnight Marathon', desc: 'Play 250 games. The sun came up. Again.', icon: LucideSunrise, cat: 'Games', stat: 'gamesPlayed', target: 250 },
  { id: 'games_500', title: 'Hangman Enthusiast', desc: 'Play 500 games. The word "hobby" no longer covers it.', icon: LucideSkull, cat: 'Games', stat: 'gamesPlayed', target: 500 },
  { id: 'games_1000', title: 'One Thousand and One Nights', desc: 'Play 1,000 games. Scheherazade wants her number back.', icon: LucideLibrary, cat: 'Games', stat: 'gamesPlayed', target: 1000 },
  { id: 'games_2500', title: 'Lifer', desc: 'Play 2,500 games. This is your life now.', icon: LucideAnchor, cat: 'Games', stat: 'gamesPlayed', target: 2500 },
  { id: 'games_5000', title: 'Part of the Furniture', desc: 'Play 5,000 games. The couch has your shape.', icon: LucideLamp, cat: 'Games', stat: 'gamesPlayed', target: 5000 },

  // ---- best streak (rounds won in a row in one game) -------------------------------
  { id: 'streak_2', title: 'Back to Back', desc: 'Win 2 rounds in a row. A two-peat!', icon: LucideChevronsRight, cat: 'Streaks', stat: 'bestStreak', target: 2 },
  { id: 'streak_3', title: 'Hat Trick', desc: 'Win 3 rounds in a row. Please throw the hat responsibly.', icon: LucideGraduationCap, cat: 'Streaks', stat: 'bestStreak', target: 3 },
  { id: 'streak_5', title: 'High Five', desc: 'Win 5 rounds in a row. Nobody left hanging.', icon: LucideThumbsUp, cat: 'Streaks', stat: 'bestStreak', target: 5 },
  { id: 'streak_7', title: 'Lucky Seven', desc: 'Win 7 rounds in a row. Cue the slot machine noises.', icon: LucideDices, cat: 'Streaks', stat: 'bestStreak', target: 7 },
  { id: 'streak_10', title: 'Perfect Ten', desc: 'Win 10 rounds in a row. The judges hold up their cards. All tens.', icon: LucideStar, cat: 'Streaks', stat: 'bestStreak', target: 10 },
  { id: 'streak_12', title: 'The Dirty Dozen', desc: 'Win 12 rounds in a row. Twelve titles, zero mercy.', icon: LucideBomb, cat: 'Streaks', stat: 'bestStreak', target: 12 },
  { id: 'streak_15', title: 'On Fire', desc: 'Win 15 rounds in a row. Somebody call the fire department.', icon: LucideFlame, cat: 'Streaks', stat: 'bestStreak', target: 15 },
  { id: 'streak_20', title: 'Unstoppable', desc: 'Win 20 rounds in a row. The movie titles are running scared.', icon: LucideZap, cat: 'Streaks', stat: 'bestStreak', target: 20 },
  { id: 'streak_25', title: 'Silver Anniversary', desc: 'Win 25 rounds in a row. Twenty-five years of being right.', icon: LucideAward, cat: 'Streaks', stat: 'bestStreak', target: 25 },
  { id: 'streak_30', title: 'Plot Armor', desc: 'Win 30 rounds in a row. The writers clearly need you alive.', icon: LucideShield, cat: 'Streaks', stat: 'bestStreak', target: 30 },
  { id: 'streak_40', title: 'Beyond Reasonable Doubt', desc: 'Win 40 rounds in a row. We checked. It was not luck.', icon: LucideGavel, cat: 'Streaks', stat: 'bestStreak', target: 40 },
  { id: 'streak_50', title: 'Fifty and Fabulous', desc: 'Win 50 rounds in a row. Go ahead, take a victory lap.', icon: LucideCrown, cat: 'Streaks', stat: 'bestStreak', target: 50 },
  { id: 'streak_100', title: 'The Chosen One', desc: 'Win 100 rounds in a row. The prophecy was true.', icon: LucideSparkles, cat: 'Streaks', stat: 'bestStreak', target: 100 },

  // ---- highscore -------------------------------------------------------------------
  { id: 'score_50', title: 'Opening Weekend', desc: 'Score 50 points in a single game. Not bad for a debut.', icon: LucideTrendingUp, cat: 'Score', stat: 'highscore', target: 50 },
  { id: 'score_100', title: 'Sleeper Hit', desc: 'Score 100 points in a single game. Nobody saw it coming.', icon: LucideTarget, cat: 'Score', stat: 'highscore', target: 100 },
  { id: 'score_250', title: "Critics' Choice", desc: 'Score 250 points in a single game. Two thumbs up, one slow clap.', icon: LucideNewspaper, cat: 'Score', stat: 'highscore', target: 250 },
  { id: 'score_500', title: 'Sold Out Show', desc: 'Score 500 points in a single game. Standing room only.', icon: LucideTicketCheck, cat: 'Score', stat: 'highscore', target: 500 },
  { id: 'score_1000', title: 'Thousand-Point Thriller', desc: 'Score 1,000 points in a single game. Edge-of-the-seat stuff.', icon: LucideTrophy, cat: 'Score', stat: 'highscore', target: 1000 },
  { id: 'score_1500', title: 'Summer Blockbuster', desc: 'Score 1,500 points in a single game. Explosions not included.', icon: LucideCloudSun, cat: 'Score', stat: 'highscore', target: 1500 },
  { id: 'score_2000', title: "Palme d'Or Material", desc: 'Score 2,000 points in a single game. Cannes is calling.', icon: LucideLeaf, cat: 'Score', stat: 'highscore', target: 2000 },
  { id: 'score_3000', title: 'Oscar Buzz', desc: 'Score 3,000 points in a single game. Start rehearsing your speech.', icon: LucideMic, cat: 'Score', stat: 'highscore', target: 3000 },
  { id: 'score_5000', title: 'Best Picture', desc: 'Score 5,000 points in a single game. And the winner is... you.', icon: LucideImage, cat: 'Score', stat: 'highscore', target: 5000 },
  { id: 'score_7500', title: 'Hall of Fame', desc: 'Score 7,500 points in a single game. Your handprints are in the cement.', icon: LucideFingerprint, cat: 'Score', stat: 'highscore', target: 7500 },
  { id: 'score_10000', title: "It's Over Ten Thousand!", desc: 'Score 10,000 points in a single game. The scouter did not explode, but it wanted to.', icon: LucideChartNoAxesColumnIncreasing, cat: 'Score', stat: 'highscore', target: 10000 },
  { id: 'score_15000', title: 'Cinematic Universe', desc: 'Score 15,000 points in a single game. Expect a spin-off and two sequels.', icon: LucideOrbit, cat: 'Score', stat: 'highscore', target: 15000 },

  // ---- loyalty (account age and comebacks, checked when a game starts) -------------------
  { id: 'age_7', title: 'One-Week Wonder', desc: 'Have an account for a week. Still here? Impressive.', icon: LucideCalendar, cat: 'Loyalty' },
  { id: 'age_30', title: 'Monthly Subscriber', desc: 'Have an account for 30 days. No refunds, no regrets.', icon: LucideCalendarDays, cat: 'Loyalty' },
  { id: 'age_90', title: 'Full Season', desc: 'Have an account for 90 days. A whole season with zero filler episodes.', icon: LucideDroplets, cat: 'Loyalty' },
  { id: 'age_180', title: 'Half-Year Hero', desc: 'Have an account for 180 days. Time flies when you are guessing letters.', icon: LucideHourglass, cat: 'Loyalty' },
  { id: 'age_365', title: "Anniversary Edition", desc: 'Have an account for a year. The director\'s cut is available on request.', icon: LucideCake, cat: 'Loyalty' },
  { id: 'gap_7', title: 'The Prodigal Player', desc: 'Come back to a game after a week away. We kept your seat warm.', icon: LucideDoorOpen, cat: 'Loyalty' },
  { id: 'gap_30', title: 'Back From the Dead', desc: 'Return after a month away. Zombie movie marathon, anyone?', icon: LucideGhost, cat: 'Loyalty' },

  // ---- collector (meta: how many achievements you hold) ------------------------------------
  { id: 'meta_25', title: 'Trophy Shelf', desc: 'Unlock 25 achievements. The shelf is getting crowded.', icon: LucideGalleryVerticalEnd, cat: 'Collector', stat: 'count', target: 25 },
  { id: 'meta_50', title: 'Overachiever', desc: 'Unlock 50 achievements. Halfway there, and no sign of slowing.', icon: LucideRibbon, cat: 'Collector', stat: 'count', target: 50 },
  { id: 'meta_all', title: 'Completionist', desc: 'Unlock every other achievement. Go outside. Please. We insist.', icon: LucideGem, cat: 'Collector', stat: 'count', target: 94 },

  // ---- skill: flawless and clutch rounds ---------------------------------------------------
  { id: 'spotless', title: 'Spotless Mind', desc: 'Win a round without a single wrong guess. Eternal sunshine, zero misses.', icon: LucideEraser, cat: 'Skill' },
  { id: 'hot_hands', title: 'Hot Hands', desc: 'Win a long flawless round (8+ correct guesses, no misses). Nothing but net.', icon: LucideBasketball, cat: 'Skill' },
  { id: 'flawless_r5', title: 'Cool Under Pressure', desc: 'Win a flawless round in round 5 or later. Not a drop of sweat.', icon: LucideSnowflake, cat: 'Skill' },
  { id: 'flawless_r10', title: 'Ice in the Veins', desc: 'Win a flawless round in round 10 or later. Shaken, not stirred.', icon: LucideMartini, cat: 'Skill' },
  { id: 'flawless_r20', title: 'Untouchable', desc: 'Win a flawless round in round 20 or later. Do you even blink?', icon: LucideShieldCheck, cat: 'Skill' },
  { id: 'smooth', title: 'Smooth Operator', desc: 'Win a flawless round in 10 seconds or less. Sade would approve.', icon: LucideMusic, cat: 'Skill' },
  { id: 'one_guess', title: 'Mind Reader', desc: 'Win a round with just one guess after the free letter. Psychic hotline: you.', icon: LucideBrain, cat: 'Skill' },
  { id: 'clutch', title: 'By a Thread', desc: 'Win a round with only 1 life left. Hangman, closest shave.', icon: LucideScissors, cat: 'Skill' },
  { id: 'clutch_r5', title: 'Nerves of Steel', desc: 'Win with 1 life left in round 5 or later. Your pulse is a drum solo.', icon: LucideHeartPulse, cat: 'Skill' },
  { id: 'clutch_r10', title: 'Cardiac Cinema', desc: 'Win with 1 life left in round 10 or later. Defibrillator on standby.', icon: LucideActivity, cat: 'Skill' },
  { id: 'buzzer', title: 'Buzzer Beater', desc: 'Win a round with 3 seconds or less on the clock. Cue the crowd.', icon: LucideTimer, cat: 'Skill' },
  { id: 'photo_finish', title: 'Photo Finish', desc: 'Win a round with 1 second left. Review the tape!', icon: LucideAperture, cat: 'Skill' },

  // ---- speed -------------------------------------------------------------------------------
  { id: 'speed_10', title: 'Speed Reader', desc: 'Win a round in 10 seconds or less. Skimming the script.', icon: LucideRabbit, cat: 'Speed' },
  { id: 'speed_5', title: 'Fastest Fingers in the West', desc: 'Win a round in 5 seconds or less. Draw!', icon: LucideWind, cat: 'Speed' },

  // ---- jackpots: points earned in a single round ------------------------------------------------
  { id: 'jackpot_100', title: 'Jackpot', desc: 'Earn 100+ points in a single round. Cha-ching.', icon: LucideCoins, cat: 'Jackpots' },
  { id: 'jackpot_200', title: 'Mega Jackpot', desc: 'Earn 200+ points in a single round. Somebody call the bank.', icon: LucideBadgeDollarSign, cat: 'Jackpots' },
  { id: 'jackpot_400', title: 'Box Office Smash', desc: 'Earn 400+ points in a single round. Studios are fighting over you.', icon: LucidePiggyBank, cat: 'Jackpots' },

  // ---- titles: what was in the movie name ---------------------------------------------------------
  { id: 'letter_z', title: "Zed's Not Dead", desc: 'Win a round on a title containing a Z. Zzzzzz-ing right along.', icon: LucideMoon, cat: 'Titles' },
  { id: 'letter_x', title: 'X Marks the Spot', desc: 'Win a round on a title containing an X. Treasure map not included.', icon: LucideMapPin, cat: 'Titles' },
  { id: 'letter_q', title: 'Quiet on Set', desc: 'Win a round on a title containing a Q. Nobody say a word.', icon: LucideQuote, cat: 'Titles' },
  { id: 'letter_j', title: 'Jinx!', desc: 'Win a round on a title containing a J. Jaws would be proud.', icon: LucideFish, cat: 'Titles' },
  { id: 'title_digit', title: 'Number Cruncher', desc: 'Win a round on a title containing a digit. 2 Fast 2 Furious for you.', icon: LucideCalculator, cat: 'Titles' },
  { id: 'title_long', title: 'Breathe In', desc: 'Win a round on a title of 25+ characters. Was that even a title?', icon: LucideRuler, cat: 'Titles' },
  { id: 'title_tiny', title: 'Short and Sweet', desc: 'Win a round on a title of 3 letters or fewer. Up, up and away.', icon: LucideMinimize2, cat: 'Titles' },
  { id: 'many_guesses', title: 'The Scenic Route', desc: 'Win a round using 14+ guesses. You took the long way. Again.', icon: LucideRoute, cat: 'Titles' },
  { id: 'alphabetical', title: 'A, B, C... Seriously?', desc: 'Win a round guessing letters in alphabetical order. Sesame Street called.', icon: LucideArrowDownAZ, cat: 'Titles' },
  { id: 'vowel_movement', title: 'Vowel Movement', desc: 'Guess all five vowels in your first six letters, then win. Buy a vowel!', icon: LucideVolume2, cat: 'Titles' },

  // ---- heartbreak: memorable losses -----------------------------------------------------------------
  { id: 'dead_arrival', title: 'Dead on Arrival', desc: 'Lose in round 1. Even trailers last longer.', icon: LucideCircleOff, cat: 'Heartbreak' },
  { id: 'so_close', title: 'So Close, Yet So Far', desc: 'Lose a round with only one letter left to find. Ouch.', icon: LucideFrown, cat: 'Heartbreak' },
  { id: 'zero_six', title: 'Zero for Six', desc: 'Lose a round without a single correct guess. Were you blindfolded?', icon: LucideEyeOff, cat: 'Heartbreak' },
  { id: 'sleepwalker', title: 'Asleep at the Movies', desc: 'Let the timer run out without making a single guess. Wake up!', icon: LucideBedDouble, cat: 'Heartbreak' },
  { id: 'overthinker', title: 'Overthinker', desc: 'Run out of time with 5+ lives still left. So many options, so little action.', icon: LucideBrainCircuit, cat: 'Heartbreak' },
  { id: 'heartbreak', title: 'Heartbreak Kid', desc: 'Lose a round with 300+ points on the board. Sad violin music.', icon: LucideHeartCrack, cat: 'Heartbreak' },
  { id: 'fall_r10', title: 'Fall From Grace', desc: 'Lose in round 10 or later. It is a long way down.', icon: LucideTrendingDown, cat: 'Heartbreak' },
  { id: 'fall_r25', title: 'The Bigger They Are', desc: 'Lose in round 25 or later. The harder they fall.', icon: LucideMountainSnow, cat: 'Heartbreak' },
  { id: 'out_of_time', title: 'Out of Time', desc: 'Run out of the clock in round 5 or later. Time is a thief.', icon: LucideAlarmClockOff, cat: 'Heartbreak' },
];

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export const achievementById = (id: string): AchievementDef | undefined => BY_ID.get(id);

export interface AchievementCounters {
  gamesPlayed: number;
  roundsWon: number;
  bestStreak: number;
  highscore: number;
  /** How many achievements the player holds. */
  unlocked: number;
}

/** Progress towards a locked counter-based achievement, or null when there is nothing to measure. */
export function achievementProgress(
  def: AchievementDef,
  c: AchievementCounters,
): { value: number; target: number; ratio: number } | null {
  if (!def.stat || !def.target) return null;
  const target = def.target;
  const value = def.stat === 'count' ? c.unlocked : c[def.stat];
  return { value: Math.min(value, target), target, ratio: Math.min(1, value / target) };
}
