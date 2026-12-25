import { env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  _resetMovieCacheForTesting,
  _setMoviePickRandomForTesting,
  duelPoolForRound,
  pickRandomMovie,
  poolForRound,
} from '../src/game-logic';
import { RENUMBER_PICK_NO_SQL } from './catalogue';

/**
 * Replaces the catalogue with movies at exactly these ids, numbered like an import does.
 * `fameRanks` maps an id to its fame_rank; the rest have none.
 */
async function setCatalogue(
  active: number[],
  inactive: number[] = [],
  { renumber = true, fameRanks = {} as Record<number, number> } = {},
): Promise<void> {
  const insert = env.DB.prepare('INSERT INTO movies (id, title, is_active, fame_rank) VALUES (?, ?, ?, ?)');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM movies'),
    ...active.map((id) => insert.bind(id, `movie ${id}`, 1, fameRanks[id] ?? null)),
    ...inactive.map((id) => insert.bind(id, `movie ${id}`, 0, fameRanks[id] ?? null)),
    ...(renumber ? [env.DB.prepare(RENUMBER_PICK_NO_SQL)] : []),
  ]);
}

/** Random source that returns the given indexes in turn and records each n it was asked for. */
function scriptedRandom(next: (n: number, call: number) => number) {
  const calls: number[] = [];
  _setMoviePickRandomForTesting((n) => next(n, calls.push(n) - 1));
  return calls;
}

/** env.DB, counting the queries pickRandomMovie runs. */
function countingDb() {
  const count = { max: 0, byPickNo: 0, slowPath: 0 };
  const db = new Proxy(env.DB, {
    get(target, prop) {
      if (prop === 'prepare') {
        return (sql: string) => {
          if (sql.includes('MAX(pick_no)')) count.max++;
          else if (sql.includes('pick_no = ?')) count.byPickNo++;
          else if (sql.startsWith('SELECT id FROM movies WHERE is_active = 1')) count.slowPath++;
          return target.prepare(sql);
        };
      }
      const v = Reflect.get(target, prop);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
  return { db, count };
}

beforeEach(() => _resetMovieCacheForTesting());
afterEach(() => _setMoviePickRandomForTesting(null));

describe('pickRandomMovie', () => {
  it('gives every active movie exactly one equal slot, however sparse the ids', async () => {
    // 4000 follows a large gap; 5000 and 7000 are inactive.
    await setCatalogue([3, 4000, 4001, 9000], [5000, 7000]);

    const picked: number[] = [];
    for (let k = 0; k < 4; k++) {
      const calls = scriptedRandom(() => k);
      picked.push((await pickRandomMovie(env.DB, [], null)).id);
      expect(calls).toEqual([4]); // draws from N = 4 active movies, not from the highest id
    }
    // Each of the 4 equally likely draws maps to a different active movie: uniform, no gap bias.
    expect(picked).toEqual([3, 4000, 4001, 9000]);
  });

  it('skips excluded movies and never returns inactive ones', async () => {
    await setCatalogue([3, 4000, 4001, 9000], [5000, 7000]);
    scriptedRandom((_n, call) => call % 4); // slots 1, 2, 3, 4, 1, ...
    const picked: number[] = [];
    for (let i = 0; i < 3; i++) picked.push((await pickRandomMovie(env.DB, [4001], null)).id);
    expect(picked).toEqual([3, 4000, 9000]); // slot 3 (4001) was excluded, so it drew again
  });

  it('costs one indexed read per pick, plus one for N every 10 minutes', async () => {
    await setCatalogue([1, 2, 3, 4, 5]);
    const { db, count } = countingDb();
    for (let i = 0; i < 5; i++) await pickRandomMovie(db, [], null);
    expect(count).toEqual({ max: 1, byPickNo: 5, slowPath: 0 });
  });

  it('refreshes a stale N after an import shrinks the catalogue', async () => {
    await setCatalogue([10, 20, 30]);
    const { db, count } = countingDb();
    await pickRandomMovie(db, [], null); // caches N = 3

    // What an import does: delete one movie, retire another, renumber the rest.
    await env.DB.batch([
      env.DB.prepare('DELETE FROM movies WHERE id = 10'),
      env.DB.prepare('UPDATE movies SET is_active = 0, pick_no = NULL WHERE id = 20'),
      env.DB.prepare(RENUMBER_PICK_NO_SQL),
    ]);

    // Always draw the last slot: 3 with the stale N (now empty), then 1 after the refresh.
    const calls = scriptedRandom((n) => n - 1);
    expect((await pickRandomMovie(db, [], null)).id).toBe(30);
    expect(calls).toEqual([3, 1]);
    expect(count.max).toBe(2);
  });

  it('never returns a movie retired mid-import, before renumbering', async () => {
    await setCatalogue([10, 20, 30]);
    await env.DB.prepare('UPDATE movies SET is_active = 0 WHERE id = 20').run(); // still has pick_no 2
    for (let i = 0; i < 20; i++) expect([10, 30]).toContain((await pickRandomMovie(env.DB, [], null)).id);
  });

  it('throws NO_MOVIES when no movie is active, and does not cache N = 0', async () => {
    await setCatalogue([], [1, 2]);
    await expect(pickRandomMovie(env.DB, [], null)).rejects.toThrow('NO_MOVIES');

    await env.DB.batch([
      env.DB.prepare('UPDATE movies SET is_active = 1 WHERE id = 2'),
      env.DB.prepare(RENUMBER_PICK_NO_SQL),
    ]);
    expect((await pickRandomMovie(env.DB, [], null)).id).toBe(2);
  });

  it('still returns an active movie when every movie is excluded', async () => {
    await setCatalogue([5, 6, 7], [8]);
    for (let i = 0; i < 10; i++) expect([5, 6, 7]).toContain((await pickRandomMovie(env.DB, [5, 6, 7, 8], null)).id);
  });

  it('finds the one allowed movie among more exclusions than D1 could bind (>100)', async () => {
    const all = Array.from({ length: 150 }, (_, i) => i + 1);
    await setCatalogue(all);
    const excluded = all.filter((id) => id !== 77);
    for (let i = 0; i < 5; i++) expect((await pickRandomMovie(env.DB, excluded, null)).id).toBe(77);
  });

  it('still works if a loader forgot to fill pick_no', async () => {
    await setCatalogue([10, 20], [], { renumber: false });
    for (let i = 0; i < 5; i++) expect([10, 20]).toContain((await pickRandomMovie(env.DB, [], null)).id);
  });
});

describe('opening rounds', () => {
  it('draw from the top 400 in rounds 1-4, the top 1,600 in rounds 5-10, then everything', () => {
    expect([1, 4, 5, 10, 11, 30].map(poolForRound)).toEqual([400, 400, 1600, 1600, null, null]);
  });

  it('ease duels in the same way, squeezed into short duels', () => {
    const steps = (rounds: number) => Array.from({ length: rounds }, (_, i) => duelPoolForRound(i + 1, rounds));
    expect(steps(3)).toEqual([400, 1600, null]);
    expect(steps(5)).toEqual([400, 400, 1600, null, null]);
    // 10+ rounds: exactly like a solo run.
    expect(steps(10)).toEqual([400, 400, 400, 400, 1600, 1600, 1600, 1600, 1600, 1600]);
    expect(steps(15)).toEqual(Array.from({ length: 15 }, (_, i) => poolForRound(i + 1)));
  });

  it('numbers pick_no best known first, then unranked movies in id order', async () => {
    await setCatalogue([10, 20, 30, 40, 50], [60], { fameRanks: { 40: 1, 20: 7, 60: 2 } });
    const { results } = await env.DB.prepare(
      'SELECT id FROM movies WHERE is_active = 1 ORDER BY pick_no',
    ).all<{ id: number }>();
    expect(results.map((r) => r.id)).toEqual([40, 20, 10, 30, 50]);
  });

  it('pick among the best-known movies only', async () => {
    const ids = Array.from({ length: 10 }, (_, i) => i + 1);
    // Fame runs against id order: movie 10 is the best known.
    await setCatalogue(ids, [], { fameRanks: Object.fromEntries(ids.map((id) => [id, 11 - id])) });
    const calls = scriptedRandom((n) => n - 1); // always the last slot of the range
    expect((await pickRandomMovie(env.DB, [], 3)).id).toBe(8); // third best known
    expect((await pickRandomMovie(env.DB, [], null)).id).toBe(1);
    expect(calls).toEqual([3, 10]);
  });

  it('use the whole catalogue when it is smaller than the pool', async () => {
    await setCatalogue([1, 2, 3]);
    const calls = scriptedRandom(() => 0);
    await pickRandomMovie(env.DB, [], 400);
    expect(calls).toEqual([3]);
  });

  it('stay within the pool on the slow path', async () => {
    await setCatalogue([1, 2, 3, 4, 5, 6]);
    scriptedRandom(() => 0); // the fast path keeps drawing slot 1, which is excluded
    const { db, count } = countingDb();
    for (let i = 0; i < 5; i++) expect((await pickRandomMovie(db, [1], 3)).id).not.toBeGreaterThan(3);
    expect(count.slowPath).toBe(5);
  });

  it('widen to the whole catalogue once everything in the pool is excluded', async () => {
    await setCatalogue([1, 2, 3, 4, 5]);
    for (let i = 0; i < 10; i++) expect([4, 5]).toContain((await pickRandomMovie(env.DB, [1, 2, 3], 3)).id);
  });
});
