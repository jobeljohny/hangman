#!/usr/bin/env node
/**
 * Loads movies into D1.
 *   node scripts/apply-seed.mjs --local | --remote                 # worker/seed-sql/batch_*.sql, in order
 *   node scripts/apply-seed.mjs --local --file=seed-sample/sample.sql   # one file (path relative to worker/)
 * The expected file format is described in the README ("Movie catalogue"). Every file should be an
 * upsert, so re-running is safe.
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

for (const [i, f] of files.entries()) {
  console.log(`[${i + 1}/${files.length}] ${f}`);
  const res = spawnSync('npx', ['wrangler', 'd1', 'execute', 'hangman-db', mode, '--yes', `--file=${f}`], {
    cwd: WORKER,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}
console.log(`Applied ${files.length} file(s) (${mode}).`);
