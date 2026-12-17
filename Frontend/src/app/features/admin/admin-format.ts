import { Pipe, PipeTransform } from '@angular/core';
import type { AdminPlayer } from '@hangman/shared';

const UNITS: [limitMs: number, unitMs: number, suffix: string][] = [
  [60_000, 1_000, 's'],
  [3_600_000, 60_000, 'm'],
  [86_400_000, 3_600_000, 'h'],
  [30 * 86_400_000, 86_400_000, 'd'],
  [365 * 86_400_000, 30 * 86_400_000, 'mo'],
  [Infinity, 365 * 86_400_000, 'y'],
];

/** Compact relative time: "just now", "5m ago", "3d ago". */
export function timeAgo(ms: number | null | undefined, now: number): string {
  if (!ms) return 'never';
  const diff = Math.max(0, now - ms);
  if (diff < 30_000) return 'just now';
  const [, unit, suffix] = UNITS.find(([limit]) => diff < limit)!;
  return `${Math.floor(diff / unit)}${suffix} ago`;
}

/** `{{ ms | timeAgo: now() }}`: pure, so pass a ticking `now` to keep it fresh. */
@Pipe({ name: 'timeAgo' })
export class TimeAgoPipe implements PipeTransform {
  transform(ms: number | null | undefined, now: number): string {
    return timeAgo(ms, now);
  }
}

/** A round lasts 60s; give the request a little slack before calling it abandoned. */
const LIVE_WINDOW_MS = 75_000;
const BETWEEN_ROUNDS_WINDOW_MS = 10 * 60_000;

export type RunTone = 'live' | 'won' | 'lost' | 'idle';

/** One-line description of a player's latest saved run. */
export function describeRun(p: AdminPlayer, now: number): { label: string; tone: RunTone } | null {
  const run = p.run;
  if (!run) return null;
  const age = now - (p.lastPlayedAt ?? 0);
  switch (run.status) {
    case 'active':
      return age < LIVE_WINDOW_MS
        ? { label: `Playing round ${run.round}`, tone: 'live' }
        : { label: `Left mid-round ${run.round}`, tone: 'idle' };
    case 'round_won':
      return age < BETWEEN_ROUNDS_WINDOW_MS
        ? { label: `Between rounds, won R${run.round}`, tone: 'live' }
        : { label: `Left after winning R${run.round}`, tone: 'won' };
    case 'lost':
      return { label: `Lost in R${run.round} · ${run.score} pts`, tone: 'lost' };
  }
}

/** Share as a whole-number percentage, 0 when the base is 0. */
export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((100 * part) / whole) : 0);
