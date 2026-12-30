#!/usr/bin/env node
/**
 * Loads movies into D1.
 *   node scripts/apply-seed.mjs --local | --remote                 # worker/seed-sql/batch_*.sql, in order
 *   node scripts/apply-seed.mjs --local --file=seed-sample/sample.sql   # one file (path relative to worker/)
 * The expected file format is described in the README ("Movie catalogue"). Every file should be an
 * upsert, so re-running is safe. Afterwards it renumbers pick_no (1..N over the active movies, best known
 * first by fame_rank), which the Worker needs to pick movies; see worker/migrations/0007_movie_pick_no.sql
 * and 0008_movie_fame_rank.sql. Then it refreshes the admin dashboard's catalogue summary
 * (worker/migrations/0010_catalogue_stats.sql).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = join(dirname(fileURLToPath(import.meta.url)), '..', 'worker');
const mode = process.argv.includes('--remote') ? '--remote' : '--local';
const fileArg = process.argv.find((a) => a.startsWith('--file='))?.slice('--file='.length);

let files;
if (fileArg) {
  if (!existsSync(join(WORKER, fileArg))) {
    console.error(`File not found: worker/${fileArg}`);
    process.exit(1);
  }
  files = [fileArg];
} else {
  const dir = join(WORKER, 'seed-sql');
  files = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => /^batch_\d+\.sql$/.test(f))
        .sort()
        .map((f) => `seed-sql/${f}`)
    : [];
  if (!files.length) {
    console.error('No worker/seed-sql/batch_*.sql files found. See "Movie catalogue" in the README.');
    process.exit(1);
  }
}

const RENUMBER_PICK_NO_SQL =
  'UPDATE movies SET pick_no = r.n ' +
  'FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY fame_rank IS NULL, fame_rank, id) AS n ' +
  'FROM movies WHERE is_active = 1) AS r ' +
  'WHERE movies.id = r.id';

const REFRESH_CATALOGUE_STATS_SQL =
  'INSERT OR REPLACE INTO catalogue_stats (id, total, active, missing_year, missing_genres, counted_at) ' +
  'SELECT 1, COUNT(*), COALESCE(SUM(is_active), 0), ' +
  'COALESCE(SUM(is_active AND year IS NULL), 0), COALESCE(SUM(is_active AND genres IS NULL), 0), ' +
  "CAST(unixepoch('subsec') * 1000 AS INTEGER) FROM movies";

function d1Execute(arg) {
  const res = spawnSync('npx', ['wrangler', 'd1', 'execute', 'hangman-db', mode, '--yes', arg], {
    cwd: WORKER,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

for (const [i, f] of files.entries()) {
  console.log(`[${i + 1}/${files.length}] ${f}`);
  d1Execute(`--file=${f}`);
}
console.log('Renumbering pick_no...');
d1Execute(`--command=${RENUMBER_PICK_NO_SQL}`);
console.log('Refreshing the catalogue summary...');
d1Execute(`--command=${REFRESH_CATALOGUE_STATS_SQL}`);
console.log(`Applied ${files.length} file(s) (${mode}).`);
