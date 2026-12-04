import type { IconName } from './icons';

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

/** Counters a counter-based achievement unlocks on. `count` = how many achievements the player holds. */
export type ProgressStat = 'gamesPlayed' | 'roundsWon' | 'bestStreak' | 'highscore' | 'count';

export interface AchievementDef {
  /** Permanent: stored in `user_achievements`. */
  readonly id: string;
  readonly title: string;
  readonly desc: string;
  readonly icon: IconName;
  readonly cat: AchievementCategory;
  /**
   * Counter-based achievements: the Worker unlocks them when `stat >= target`, and clients show
   * progress towards locked ones. Achievements without a stat are unlocked by an event rule in
   * worker/src/achievements.ts.
   */
  readonly stat?: ProgressStat;
  readonly target?: number;
}

/**
 * The achievement catalog: single source for the Worker (unlock criteria) and the apps (display).
 *
 * APPEND ONLY. An entry's index is its bit in `statistics.achievements` and its id is stored in
 * `user_achievements`: never reorder, insert in the middle, rename or delete entries
 * (worker/test/achievements.test.ts pins the order).
 * Adding one = append a line here (+ an event rule in worker/src/achievements.ts if it has no
 * stat/target). No migration needed.
 */
// prettier-ignore
export const ACHIEVEMENTS = [
  // ---- rounds won ----------------------------------------------------------------
  { id: 'rounds_1', title: 'Opening Credits', desc: 'Win your first round. Roll the film!', icon: 'Play', cat: 'Rounds', stat: 'roundsWon', target: 1 },
  { id: 'rounds_5', title: 'Getting the Hang of It', desc: 'Win 5 rounds. Pun absolutely intended.', icon: 'Hand', cat: 'Rounds', stat: 'roundsWon', target: 5 },
  { id: 'rounds_10', title: 'Double Digits', desc: 'Win 10 rounds. Your parents would be vaguely impressed.', icon: 'BadgeCheck', cat: 'Rounds', stat: 'roundsWon', target: 10 },
  { id: 'rounds_25', title: 'Popcorn Prodigy', desc: 'Win 25 rounds. Butter levels: rising.', icon: 'Popcorn', cat: 'Rounds', stat: 'roundsWon', target: 25 },
  { id: 'rounds_50', title: 'Fifty Shades of Correct', desc: 'Win 50 rounds. Every shade was the right one.', icon: 'Layers', cat: 'Rounds', stat: 'roundsWon', target: 50 },
  { id: 'rounds_100', title: 'Century Club', desc: 'Win 100 rounds. Hollywood called. It was a wrong number.', icon: 'Medal', cat: 'Rounds', stat: 'roundsWon', target: 100 },
  { id: 'rounds_250', title: 'The Plot Thickens', desc: 'Win 250 rounds. So does your résumé.', icon: 'Scroll', cat: 'Rounds', stat: 'roundsWon', target: 250 },
  { id: 'rounds_500', title: 'Keyboard Warrior', desc: 'Win 500 rounds. Your keyboard is filing for overtime.', icon: 'Keyboard', cat: 'Rounds', stat: 'roundsWon', target: 500 },
  { id: 'rounds_1000', title: 'Four Digits Deep', desc: 'Win 1,000 rounds. At this point it is a lifestyle.', icon: 'Rocket', cat: 'Rounds', stat: 'roundsWon', target: 1000 },
  { id: 'rounds_2500', title: 'The Reel Deal', desc: 'Win 2,500 rounds. No pun left unturned.', icon: 'Film', cat: 'Rounds', stat: 'roundsWon', target: 2500 },
  { id: 'rounds_5000', title: 'Local Legend', desc: 'Win 5,000 rounds. The cinema named a seat after you.', icon: 'Landmark', cat: 'Rounds', stat: 'roundsWon', target: 5000 },
  { id: 'rounds_10000', title: 'Ten Thousand Takes', desc: 'Win 10,000 rounds. Even Kubrick would call that excessive.', icon: 'Camera', cat: 'Rounds', stat: 'roundsWon', target: 10000 },
  { id: 'rounds_25000', title: 'Touch Grass (Optional)', desc: 'Win 25,000 rounds. We are not judging. Okay, a little.', icon: 'Sprout', cat: 'Rounds', stat: 'roundsWon', target: 25000 },

  // ---- games played --------------------------------------------------------------
  { id: 'games_1', title: 'Ticket Stub', desc: 'Start your first game. Welcome to the show.', icon: 'Ticket', cat: 'Games', stat: 'gamesPlayed', target: 1 },
  { id: 'games_5', title: 'Return Customer', desc: 'Play 5 games. The usher recognises you.', icon: 'Repeat', cat: 'Games', stat: 'gamesPlayed', target: 5 },
  { id: 'games_10', title: 'Season Pass', desc: 'Play 10 games. Commitment issues? Not here.', icon: 'CalendarCheck', cat: 'Games', stat: 'gamesPlayed', target: 10 },
  { id: 'games_25', title: 'Regular Seat', desc: 'Play 25 games. They stopped checking your ticket.', icon: 'Sofa', cat: 'Games', stat: 'gamesPlayed', target: 25 },
  { id: 'games_50', title: 'Film Club President', desc: 'Play 50 games. Meetings are on Thursdays. Obviously.', icon: 'Users', cat: 'Games', stat: 'gamesPlayed', target: 50 },
  { id: 'games_100', title: 'Hundred Game Club', desc: 'Play 100 games. Sleep is a rumour.', icon: 'MoonStar', cat: 'Games', stat: 'gamesPlayed', target: 100 },
  { id: 'games_250', title: 'Midnight Marathon', desc: 'Play 250 games. The sun came up. Again.', icon: 'Sunrise', cat: 'Games', stat: 'gamesPlayed', target: 250 },
  { id: 'games_500', title: 'Hangman Enthusiast', desc: 'Play 500 games. The word "hobby" no longer covers it.', icon: 'Skull', cat: 'Games', stat: 'gamesPlayed', target: 500 },
  { id: 'games_1000', title: 'One Thousand and One Nights', desc: 'Play 1,000 games. Scheherazade wants her number back.', icon: 'Library', cat: 'Games', stat: 'gamesPlayed', target: 1000 },
  { id: 'games_2500', title: 'Lifer', desc: 'Play 2,500 games. This is your life now.', icon: 'Anchor', cat: 'Games', stat: 'gamesPlayed', target: 2500 },
  { id: 'games_5000', title: 'Part of the Furniture', desc: 'Play 5,000 games. The couch has your shape.', icon: 'Lamp', cat: 'Games', stat: 'gamesPlayed', target: 5000 },

  // ---- best streak (rounds won in a row in one game) -------------------------------
  { id: 'streak_2', title: 'Back to Back', desc: 'Win 2 rounds in a row. A two-peat!', icon: 'ChevronsRight', cat: 'Streaks', stat: 'bestStreak', target: 2 },
  { id: 'streak_3', title: 'Hat Trick', desc: 'Win 3 rounds in a row. Please throw the hat responsibly.', icon: 'GraduationCap', cat: 'Streaks', stat: 'bestStreak', target: 3 },
  { id: 'streak_5', title: 'High Five', desc: 'Win 5 rounds in a row. Nobody left hanging.', icon: 'ThumbsUp', cat: 'Streaks', stat: 'bestStreak', target: 5 },
  { id: 'streak_7', title: 'Lucky Seven', desc: 'Win 7 rounds in a row. Cue the slot machine noises.', icon: 'Dices', cat: 'Streaks', stat: 'bestStreak', target: 7 },
  { id: 'streak_10', title: 'Perfect Ten', desc: 'Win 10 rounds in a row. The judges hold up their cards. All tens.', icon: 'Star', cat: 'Streaks', stat: 'bestStreak', target: 10 },
  { id: 'streak_12', title: 'The Dirty Dozen', desc: 'Win 12 rounds in a row. Twelve titles, zero mercy.', icon: 'Bomb', cat: 'Streaks', stat: 'bestStreak', target: 12 },
  { id: 'streak_15', title: 'On Fire', desc: 'Win 15 rounds in a row. Somebody call the fire department.', icon: 'Flame', cat: 'Streaks', stat: 'bestStreak', target: 15 },
  { id: 'streak_20', title: 'Unstoppable', desc: 'Win 20 rounds in a row. The movie titles are running scared.', icon: 'Zap', cat: 'Streaks', stat: 'bestStreak', target: 20 },
  { id: 'streak_25', title: 'Silver Anniversary', desc: 'Win 25 rounds in a row. Twenty-five years of being right.', icon: 'Award', cat: 'Streaks', stat: 'bestStreak', target: 25 },
  { id: 'streak_30', title: 'Plot Armor', desc: 'Win 30 rounds in a row. The writers clearly need you alive.', icon: 'Shield', cat: 'Streaks', stat: 'bestStreak', target: 30 },
  { id: 'streak_40', title: 'Beyond Reasonable Doubt', desc: 'Win 40 rounds in a row. We checked. It was not luck.', icon: 'Gavel', cat: 'Streaks', stat: 'bestStreak', target: 40 },
  { id: 'streak_50', title: 'Fifty and Fabulous', desc: 'Win 50 rounds in a row. Go ahead, take a victory lap.', icon: 'Crown', cat: 'Streaks', stat: 'bestStreak', target: 50 },
  { id: 'streak_100', title: 'The Chosen One', desc: 'Win 100 rounds in a row. The prophecy was true.', icon: 'Sparkles', cat: 'Streaks', stat: 'bestStreak', target: 100 },

  // ---- highscore -------------------------------------------------------------------
  { id: 'score_50', title: 'Opening Weekend', desc: 'Score 50 points in a single game. Not bad for a debut.', icon: 'TrendingUp', cat: 'Score', stat: 'highscore', target: 50 },
  { id: 'score_100', title: 'Sleeper Hit', desc: 'Score 100 points in a single game. Nobody saw it coming.', icon: 'Target', cat: 'Score', stat: 'highscore', target: 100 },
  { id: 'score_250', title: "Critics' Choice", desc: 'Score 250 points in a single game. Two thumbs up, one slow clap.', icon: 'Newspaper', cat: 'Score', stat: 'highscore', target: 250 },
  { id: 'score_500', title: 'Sold Out Show', desc: 'Score 500 points in a single game. Standing room only.', icon: 'TicketCheck', cat: 'Score', stat: 'highscore', target: 500 },
  { id: 'score_1000', title: 'Thousand-Point Thriller', desc: 'Score 1,000 points in a single game. Edge-of-the-seat stuff.', icon: 'Trophy', cat: 'Score', stat: 'highscore', target: 1000 },
  { id: 'score_1500', title: 'Summer Blockbuster', desc: 'Score 1,500 points in a single game. Explosions not included.', icon: 'CloudSun', cat: 'Score', stat: 'highscore', target: 1500 },
  { id: 'score_2000', title: "Palme d'Or Material", desc: 'Score 2,000 points in a single game. Cannes is calling.', icon: 'Leaf', cat: 'Score', stat: 'highscore', target: 2000 },
  { id: 'score_3000', title: 'Oscar Buzz', desc: 'Score 3,000 points in a single game. Start rehearsing your speech.', icon: 'Mic', cat: 'Score', stat: 'highscore', target: 3000 },
  { id: 'score_5000', title: 'Best Picture', desc: 'Score 5,000 points in a single game. And the winner is... you.', icon: 'Image', cat: 'Score', stat: 'highscore', target: 5000 },
  { id: 'score_7500', title: 'Hall of Fame', desc: 'Score 7,500 points in a single game. Your handprints are in the cement.', icon: 'Fingerprint', cat: 'Score', stat: 'highscore', target: 7500 },
  { id: 'score_10000', title: "It's Over Ten Thousand!", desc: 'Score 10,000 points in a single game. The scouter did not explode, but it wanted to.', icon: 'ChartNoAxesColumnIncreasing', cat: 'Score', stat: 'highscore', target: 10000 },
  { id: 'score_15000', title: 'Cinematic Universe', desc: 'Score 15,000 points in a single game. Expect a spin-off and two sequels.', icon: 'Orbit', cat: 'Score', stat: 'highscore', target: 15000 },

  // ---- loyalty (account age and comebacks, checked when a game starts) -------------------
  { id: 'age_7', title: 'One-Week Wonder', desc: 'Have an account for a week. Still here? Impressive.', icon: 'Calendar', cat: 'Loyalty' },
  { id: 'age_30', title: 'Monthly Subscriber', desc: 'Have an account for 30 days. No refunds, no regrets.', icon: 'CalendarDays', cat: 'Loyalty' },
  { id: 'age_90', title: 'Full Season', desc: 'Have an account for 90 days. A whole season with zero filler episodes.', icon: 'Droplets', cat: 'Loyalty' },
  { id: 'age_180', title: 'Half-Year Hero', desc: 'Have an account for 180 days. Time flies when you are guessing letters.', icon: 'Hourglass', cat: 'Loyalty' },
  { id: 'age_365', title: "Anniversary Edition", desc: 'Have an account for a year. The director\'s cut is available on request.', icon: 'Cake', cat: 'Loyalty' },
  { id: 'gap_7', title: 'The Prodigal Player', desc: 'Come back to a game after a week away. We kept your seat warm.', icon: 'DoorOpen', cat: 'Loyalty' },
  { id: 'gap_30', title: 'Back From the Dead', desc: 'Return after a month away. Zombie movie marathon, anyone?', icon: 'Ghost', cat: 'Loyalty' },

  // ---- collector (meta: how many achievements you hold) ------------------------------------
  { id: 'meta_25', title: 'Trophy Shelf', desc: 'Unlock 25 achievements. The shelf is getting crowded.', icon: 'GalleryVerticalEnd', cat: 'Collector', stat: 'count', target: 25 },
  { id: 'meta_50', title: 'Overachiever', desc: 'Unlock 50 achievements. Halfway there, and no sign of slowing.', icon: 'Ribbon', cat: 'Collector', stat: 'count', target: 50 },
  { id: 'meta_all', title: 'Completionist', desc: 'Unlock every other achievement. Go outside. Please. We insist.', icon: 'Gem', cat: 'Collector', stat: 'count', target: 94 },

  // ---- skill: flawless and clutch rounds ---------------------------------------------------
  { id: 'spotless', title: 'Spotless Mind', desc: 'Win a round without a single wrong guess. Eternal sunshine, zero misses.', icon: 'Eraser', cat: 'Skill' },
  { id: 'hot_hands', title: 'Hot Hands', desc: 'Win a long flawless round (8+ correct guesses, no misses). Nothing but net.', icon: 'Basketball', cat: 'Skill' },
  { id: 'flawless_r5', title: 'Cool Under Pressure', desc: 'Win a flawless round in round 5 or later. Not a drop of sweat.', icon: 'Snowflake', cat: 'Skill' },
  { id: 'flawless_r10', title: 'Ice in the Veins', desc: 'Win a flawless round in round 10 or later. Shaken, not stirred.', icon: 'Martini', cat: 'Skill' },
  { id: 'flawless_r20', title: 'Untouchable', desc: 'Win a flawless round in round 20 or later. Do you even blink?', icon: 'ShieldCheck', cat: 'Skill' },
  { id: 'smooth', title: 'Smooth Operator', desc: 'Win a flawless round in 10 seconds or less. Sade would approve.', icon: 'Music', cat: 'Skill' },
  { id: 'one_guess', title: 'Mind Reader', desc: 'Win a round with just one guess after the free letter. Psychic hotline: you.', icon: 'Brain', cat: 'Skill' },
  { id: 'clutch', title: 'By a Thread', desc: 'Win a round with only 1 life left. Hangman, closest shave.', icon: 'Scissors', cat: 'Skill' },
  { id: 'clutch_r5', title: 'Nerves of Steel', desc: 'Win with 1 life left in round 5 or later. Your pulse is a drum solo.', icon: 'HeartPulse', cat: 'Skill' },
  { id: 'clutch_r10', title: 'Cardiac Cinema', desc: 'Win with 1 life left in round 10 or later. Defibrillator on standby.', icon: 'Activity', cat: 'Skill' },
  { id: 'buzzer', title: 'Buzzer Beater', desc: 'Win a round with 3 seconds or less on the clock. Cue the crowd.', icon: 'Timer', cat: 'Skill' },
  { id: 'photo_finish', title: 'Photo Finish', desc: 'Win a round with 1 second left. Review the tape!', icon: 'Aperture', cat: 'Skill' },

  // ---- speed -------------------------------------------------------------------------------
  { id: 'speed_10', title: 'Speed Reader', desc: 'Win a round in 10 seconds or less. Skimming the script.', icon: 'Rabbit', cat: 'Speed' },
  { id: 'speed_5', title: 'Fastest Fingers in the West', desc: 'Win a round in 5 seconds or less. Draw!', icon: 'Wind', cat: 'Speed' },

  // ---- jackpots: points earned in a single round ------------------------------------------------
  { id: 'jackpot_100', title: 'Jackpot', desc: 'Earn 100+ points in a single round. Cha-ching.', icon: 'Coins', cat: 'Jackpots' },
  { id: 'jackpot_200', title: 'Mega Jackpot', desc: 'Earn 200+ points in a single round. Somebody call the bank.', icon: 'BadgeDollarSign', cat: 'Jackpots' },
  { id: 'jackpot_400', title: 'Box Office Smash', desc: 'Earn 400+ points in a single round. Studios are fighting over you.', icon: 'PiggyBank', cat: 'Jackpots' },

  // ---- titles: what was in the movie name ---------------------------------------------------------
  { id: 'letter_z', title: "Zed's Not Dead", desc: 'Win a round on a title containing a Z. Zzzzzz-ing right along.', icon: 'Moon', cat: 'Titles' },
  { id: 'letter_x', title: 'X Marks the Spot', desc: 'Win a round on a title containing an X. Treasure map not included.', icon: 'MapPin', cat: 'Titles' },
  { id: 'letter_q', title: 'Quiet on Set', desc: 'Win a round on a title containing a Q. Nobody say a word.', icon: 'Quote', cat: 'Titles' },
  { id: 'letter_j', title: 'Jinx!', desc: 'Win a round on a title containing a J. Jaws would be proud.', icon: 'Fish', cat: 'Titles' },
  { id: 'title_digit', title: 'Number Cruncher', desc: 'Win a round on a title containing a digit. 2 Fast 2 Furious for you.', icon: 'Calculator', cat: 'Titles' },
  { id: 'title_long', title: 'Breathe In', desc: 'Win a round on a title of 25+ characters. Was that even a title?', icon: 'Ruler', cat: 'Titles' },
  { id: 'title_tiny', title: 'Short and Sweet', desc: 'Win a round on a title of 3 letters or fewer. Up, up and away.', icon: 'Minimize2', cat: 'Titles' },
  { id: 'many_guesses', title: 'The Scenic Route', desc: 'Win a round using 14+ guesses. You took the long way. Again.', icon: 'Route', cat: 'Titles' },
  { id: 'alphabetical', title: 'A, B, C... Seriously?', desc: 'Win a round guessing letters in alphabetical order. Sesame Street called.', icon: 'ArrowDownAZ', cat: 'Titles' },
  { id: 'vowel_movement', title: 'Vowel Movement', desc: 'Guess all five vowels in your first six letters, then win. Buy a vowel!', icon: 'Volume2', cat: 'Titles' },

  // ---- heartbreak: memorable losses -----------------------------------------------------------------
  { id: 'dead_arrival', title: 'Dead on Arrival', desc: 'Lose in round 1. Even trailers last longer.', icon: 'CircleOff', cat: 'Heartbreak' },
  { id: 'so_close', title: 'So Close, Yet So Far', desc: 'Lose a round with only one letter left to find. Ouch.', icon: 'Frown', cat: 'Heartbreak' },
  { id: 'zero_six', title: 'Zero for Six', desc: 'Lose a round without a single correct guess. Were you blindfolded?', icon: 'EyeOff', cat: 'Heartbreak' },
  { id: 'sleepwalker', title: 'Asleep at the Movies', desc: 'Let the timer run out without making a single guess. Wake up!', icon: 'BedDouble', cat: 'Heartbreak' },
  { id: 'overthinker', title: 'Overthinker', desc: 'Run out of time with 5+ lives still left. So many options, so little action.', icon: 'BrainCircuit', cat: 'Heartbreak' },
  { id: 'heartbreak', title: 'Heartbreak Kid', desc: 'Lose a round with 300+ points on the board. Sad violin music.', icon: 'HeartCrack', cat: 'Heartbreak' },
  { id: 'fall_r10', title: 'Fall From Grace', desc: 'Lose in round 10 or later. It is a long way down.', icon: 'TrendingDown', cat: 'Heartbreak' },
  { id: 'fall_r25', title: 'The Bigger They Are', desc: 'Lose in round 25 or later. The harder they fall.', icon: 'MountainSnow', cat: 'Heartbreak' },
  { id: 'out_of_time', title: 'Out of Time', desc: 'Run out of the clock in round 5 or later. Time is a thief.', icon: 'AlarmClockOff', cat: 'Heartbreak' },
] as const satisfies readonly AchievementDef[];

type CatalogEntry = (typeof ACHIEVEMENTS)[number];
export type AchievementId = CatalogEntry['id'];
/** Entries unlocked by reaching `target` on `stat`. */
export type CounterAchievement = Extract<CatalogEntry, { stat: ProgressStat }>;
/** Entries unlocked by an event rule (a won/lost round, a game start) rather than a counter. */
export type EventAchievementId = Exclude<AchievementId, CounterAchievement['id']>;

// Built on first use: module-level work would keep the whole catalog in every bundle that imports
// anything from @hangman/shared.
let byId: ReadonlyMap<string, AchievementDef> | undefined;
export const achievementById = (id: string): AchievementDef | undefined =>
  (byId ??= new Map<string, AchievementDef>(ACHIEVEMENTS.map((a) => [a.id, a]))).get(id);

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
  def: Pick<AchievementDef, 'stat' | 'target'>,
  c: AchievementCounters,
): { value: number; target: number; ratio: number } | null {
  if (!def.stat || !def.target) return null;
  const target = def.target;
  const value = def.stat === 'count' ? c.unlocked : c[def.stat];
  return { value: Math.min(value, target), target, ratio: Math.min(1, value / target) };
}
