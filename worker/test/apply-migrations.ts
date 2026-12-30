import { applyD1Migrations, env } from 'cloudflare:test';
import { REFRESH_CATALOGUE_STATS_SQL, RENUMBER_PICK_NO_SQL } from './catalogue';

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

// Small deterministic catalogue for tests. 'frozen' has no clue, to cover movies without one.
export const TEST_MOVIES: { title: string; year: number | null; genres: string | null }[] = [
  { title: 'jaws', year: 1975, genres: 'Horror, Thriller' },
  { title: 'heat', year: 1995, genres: 'Crime, Drama' },
  { title: 'alien', year: 1979, genres: 'Horror, Science Fiction' },
  { title: 'rocky', year: 1976, genres: 'Drama' },
  { title: 'se7en', year: 1995, genres: 'Crime, Mystery' },
  { title: 'big fish', year: 2003, genres: 'Adventure, Fantasy' },
  { title: 'up in the air', year: 2009, genres: 'Drama, Romance' },
  { title: 'frozen', year: null, genres: null },
];
export const TEST_TITLES = TEST_MOVIES.map((m) => m.title);
await env.DB.batch([
  ...TEST_MOVIES.map((m) =>
    env.DB.prepare('INSERT OR IGNORE INTO movies (title, year, genres) VALUES (?, ?, ?)').bind(m.title, m.year, m.genres),
  ),
  env.DB.prepare(RENUMBER_PICK_NO_SQL),
  env.DB.prepare(REFRESH_CATALOGUE_STATS_SQL),
]);
