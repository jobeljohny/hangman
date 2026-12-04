import * as StoreReview from 'expo-store-review';

import { useSettings } from '@/stores/settings';

const MIN_RUNS = 5;
const MIN_ROUNDS_WON = 2;
const MIN_DAYS_BETWEEN = 90;
const DAY_MS = 86_400_000;

/**
 * Call when a run ends and the player moves on. Asks for a Play Store rating only at a good moment:
 * an engaged player (5+ finished runs) right after a decent run, at most every 90 days. Google Play
 * also enforces its own quota, so the dialog may still not appear (and never does in dev builds).
 */
export async function onRunFinished(roundsWon: number) {
  const { review, setReview } = useSettings.getState();
  const runsFinished = review.runsFinished + 1;
  const now = Date.now();
  const due =
    runsFinished >= MIN_RUNS &&
    roundsWon >= MIN_ROUNDS_WON &&
    (review.lastAskedAt === null || now - review.lastAskedAt >= MIN_DAYS_BETWEEN * DAY_MS);

  if (!due) {
    setReview({ ...review, runsFinished });
    return;
  }
  setReview({ runsFinished, lastAskedAt: now });
  try {
    if ((await StoreReview.isAvailableAsync()) && (await StoreReview.hasAction())) await StoreReview.requestReview();
  } catch {
    // Not installed from Play, or Play Services unavailable: nothing to do.
  }
}
