#!/usr/bin/env node
/**
 * Applies worker/seed-sql/batch_*.sql to D1 in order.
 *   node scripts/apply-seed.mjs --local | --remote
 * Safe to re-run: every batch uses INSERT OR IGNORE.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = join(dirname(fileURLToPath(import.meta.url)), '..', 'worker');
const mode = process.argv.includes('--remote') ? '--remote' : '--local';
const files = readdirSync(join(WORKER, 'seed-sql'))
  .filter((f) => /^batch_\d+\.sql$/.test(f))
  .sort();
if (!files.length) {
  console.error('No seed files found. Run: node scripts/seed-movies.mjs [--existing-only]');
  process.exit(1);
}
for (const [i, f] of files.entries()) {
  console.log(`[${i + 1}/${files.length}] ${f}`);
  const res = spawnSync('npx', ['wrangler', 'd1', 'execute', 'hangman-db', mode, '--yes', `--file=seed-sql/${f}`], {
    cwd: WORKER,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}
console.log(`Seeded ${files.length} batches (${mode}).`);
