import type { DuelResult, DuelStanding } from '../api/duel';

/**
 * Points for a solved duel round. Every round is worth the same, so only lives and time left count:
 *   10 base + 1.5 per life left + 1 per 6 s left. Max 29 (6 lives, 60 s). A failed round scores 0.
 * Time weighs as much as lives (both max +9/+10), unlike solo scoring, where lives dominate.
 */
export function duelRoundScore(lives: number, timeLeft: number): number {
  return Math.round(10 + 1.5 * lives + timeLeft / 6);
}

export interface DuelScoreEntry {
  uid: string;
  score: number;
  left: boolean;
}

/**
 * Orders players for the standings: players still in the duel before those who left, then by score
 * (highest first). Ties keep the input order (join order). Ranks use competition ranking (1, 1, 3),
 * and players who left are ranked after everyone still playing.
 * `prevRanks` (from the previous standings) is copied into `prevRank` for the ▲/▼ animation.
 */
export function rankStandings(
  entries: readonly DuelScoreEntry[],
  prevRanks?: ReadonlyMap<string, number>,
): DuelStanding[] {
  const sorted = entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Number(a.e.left) - Number(b.e.left) || b.e.score - a.e.score || a.i - b.i)
    .map(({ e }) => e);

  const out: DuelStanding[] = [];
  sorted.forEach((e, i) => {
    const before = out[i - 1];
    const tied = before !== undefined && before.left === e.left && before.score === e.score;
    out.push({
      uid: e.uid,
      score: e.score,
      rank: tied ? before.rank : i + 1,
      prevRank: prevRanks?.get(e.uid) ?? null,
      left: e.left,
    });
  });
  return out;
}

/** Ranks by uid, to pass as `prevRanks` for the next standings. */
export function ranksOf(standings: readonly DuelStanding[]): Map<string, number> {
  return new Map(standings.map((s) => [s.uid, s.rank]));
}

/** Places gained since the previous standings (positive = moved up), or 0 when unknown. */
export function rankChange(s: Pick<DuelStanding, 'rank' | 'prevRank'>): number {
  return s.prevRank === null ? 0 : s.prevRank - s.rank;
}

/**
 * Final result. Only players who are still in the duel can win. One player at the top wins. Several
 * tied at the top is a shared first place, which doesn't count as a duel won for anyone.
 */
export function duelResult(standings: readonly DuelStanding[]): DuelResult {
  const top = standings.filter((s) => !s.left && s.rank === 1);
  return {
    standings: [...standings],
    winnerUid: top.length === 1 ? top[0]!.uid : null,
    shared: top.length > 1,
  };
}
