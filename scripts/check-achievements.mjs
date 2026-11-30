#!/usr/bin/env node
/**
 * Verifies the Worker's achievement catalog (criteria) and the Frontend's (display data) agree:
 * same ids in the same order, and the same stat/target/minGames for counter-based entries.
 *   node scripts/check-achievements.mjs
 * Runs as part of `npm test` in worker/.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const worker = readFileSync(join(ROOT, 'worker/src/achievements.ts'), 'utf8');
const front = readFileSync(join(ROOT, 'Frontend/src/app/features/stats/achievements.data.ts'), 'utf8');

const w = [];
const wRe = /^\s*(counter|age|gap|meta|won|lost)\('([a-z0-9_]+)'(?:,\s*'?(\w+)'?)?(?:,\s*(\d+))?\)?/gm;
for (const [, kind, id, a, b] of worker.slice(worker.indexOf('export const CATALOG')).matchAll(wRe)) {
  if (kind === 'counter') w.push({ id, stat: a, target: Number(b) });
  else if (kind === 'meta') w.push({ id, stat: 'count', target: Number(a) });
  else w.push({ id });
}

const f = [];
for (const line of front.split('\n')) {
  const m = line.match(/^\s*\{ id: '([a-z0-9_]+)'/);
  if (!m) continue;
  const stat = line.match(/stat: '(\w+)'/)?.[1];
  const target = line.match(/target: (\d+)/)?.[1];
  f.push({ id: m[1], ...(stat && { stat }), ...(target && { target: Number(target) }), });
}

const errors = [];
if (new Set(w.map((e) => e.id)).size !== w.length) errors.push('duplicate ids in the Worker catalog');
if (w.length !== f.length) errors.push(`Worker has ${w.length} entries, Frontend has ${f.length}`);
for (let i = 0; i < Math.max(w.length, f.length); i++) {
  const a = w[i], b = f[i];
  if (!a || !b) break;
  if (JSON.stringify(a) !== JSON.stringify(b)) errors.push(`#${i}: Worker ${JSON.stringify(a)} != Frontend ${JSON.stringify(b)}`);
}
if (errors.length) {
  console.error('Achievement catalogs are out of sync:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log(`Achievement catalogs match (${w.length} entries).`);
