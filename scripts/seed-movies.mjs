#!/usr/bin/env node
/**
 * Builds D1 seed SQL for the `movies` table. Zero dependencies, Node 20+.
 *
 *   node scripts/seed-movies.mjs                   # legacy titles + Wikidata (default 10,000 Wikidata titles)
 *   node scripts/seed-movies.mjs --existing-only   # legacy titles only (offline)
 *   node scripts/seed-movies.mjs --target 8000     # stop after 8,000 unique Wikidata titles
 *
 * Output: worker/seed-sql/batch_001.sql ... (500 rows per file)
 *
 * Sources
 *  - Legacy list: Frontend/src/app/Classes/movies.ts if present; it is also
 *    snapshotted to scripts/data/legacy-movies.txt so the seed still works after
 *    movies.ts is deleted. That snapshot and worker/seed-sql/ are gitignored on
 *    purpose: the answer list must not be published in the repo. Keep a private
 *    backup of scripts/data/legacy-movies.txt.
 *  - Wikidata (CC0): films (wdt:P31 wd:Q11424) with an English label and
 *    >= 10 sitelinks, most-linked first (fetched in 10 partitions, ~2 minutes).
 *
 * Wikimedia asks automated clients to identify themselves. Set SEED_USER_AGENT
 * to something like "HangmanSeeder/1.0 (you@example.com)".
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEGACY_TS = join(ROOT, 'Frontend/src/app/Classes/movies.ts');
const LEGACY_SNAPSHOT = join(ROOT, 'scripts/data/legacy-movies.txt');
const OUT_DIR = join(ROOT, 'worker/seed-sql');
const ENDPOINT = 'https://query.wikidata.org/sparql';
const ROWS_PER_FILE = 500;
const DELAY_MS = 2000;
const USER_AGENT = process.env.SEED_USER_AGENT || 'HangmanMovieSeeder/1.0 (open-source hangman game; node fetch)';

const args = process.argv.slice(2);
const existingOnly = args.includes('--existing-only');
const targetIdx = args.indexOf('--target');
const target = targetIdx >= 0 ? Number(args[targetIdx + 1]) : 10_000;
if (!Number.isInteger(target) || target <= 0) {
  console.error('--target must be a positive integer');
  process.exit(1);
}

/** Normalises to the alphabet the game supports: a-z, 0-9 and single spaces. */
export function normalizeTitle(raw) {
  return raw
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip diacritics
    .replace(/&/g, ' and ')
    .replace(/['’‘`´]/g, '') // remove apostrophes
    .replace(/[^A-Za-z0-9\s]/g, ' ') // other punctuation -> space
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Hangman-friendly: 4-36 chars, keypad alphabet only, not all digits, >= 3 distinct letters. */
export function isPlayable(title) {
  if (title.length < 4 || title.length > 36) return false;
  if (!/^[a-z0-9 ]+$/.test(title)) return false; // e.g. non-Latin scripts that normalised away
  if (/^[0-9 ]+$/.test(title)) return false;
  return new Set(title.replace(/ /g, '')).size >= 3;
}

function difficultyFor(sitelinks) {
  if (sitelinks >= 45) return 1;
  if (sitelinks >= 20) return 2;
  return 3;
}

function readLegacyTitles() {
  let raw;
  if (existsSync(LEGACY_TS)) {
    const src = readFileSync(LEGACY_TS, 'utf8');
    raw = [...src.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\(.)/g, '$1'));
    console.log(`Read ${raw.length} entries from ${LEGACY_TS}`);
  } else if (existsSync(LEGACY_SNAPSHOT)) {
    raw = readFileSync(LEGACY_SNAPSHOT, 'utf8').split('\n');
    console.log(`Read ${raw.length} entries from ${LEGACY_SNAPSHOT}`);
  } else {
    console.warn('No legacy movie list found; continuing with Wikidata only.');
    return [];
  }
  const unique = [...new Set(raw.map(normalizeTitle).filter(isPlayable))];
  mkdirSync(dirname(LEGACY_SNAPSHOT), { recursive: true });
  writeFileSync(LEGACY_SNAPSHOT, unique.join('\n') + '\n');
  console.log(`Legacy: ${unique.length} unique playable titles (snapshot: scripts/data/legacy-movies.txt)`);
  return unique;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The obvious query (ORDER BY DESC(?sitelinks) LIMIT 2000 OFFSET n) re-scans and
 * re-sorts all ~300k films on every page and regularly exceeds WDQS's 60s limit.
 * Instead the film set is split into 10 partitions by the last digit of the
 * Q-id (~10s each), and ranking by sitelinks happens locally.
 */
async function fetchPartition(digit) {
  const query = `
    SELECT ?film ?label ?sitelinks WHERE {
      hint:Query hint:optimizer "None" .
      ?film wdt:P31 wd:Q11424 .
      FILTER(STRENDS(STR(?film), "${digit}"))
      ?film wikibase:sitelinks ?sitelinks .
      FILTER(?sitelinks >= 10)
      ?film rdfs:label ?label .
      FILTER(LANG(?label) = "en")
    }`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(`${ENDPOINT}?query=${encodeURIComponent(query)}`, {
      headers: { Accept: 'application/sparql-results+json', 'User-Agent': USER_AGENT },
    });
    let problem = `HTTP ${res.status}`;
    if (res.ok) {
      try {
        const json = await res.json();
        return json.results.bindings.map((b) => ({ label: b.label.value, sitelinks: Number(b.sitelinks.value) }));
      } catch {
        problem = 'truncated response (server-side timeout)';
      }
    }
    const wait = res.status === 429 ? Number(res.headers.get('retry-after') || 30) * 1000 : 5000 * attempt;
    console.warn(`  Wikidata ${problem}; retrying in ${wait / 1000}s (attempt ${attempt}/4)`);
    await sleep(wait);
  }
  throw new Error('Wikidata query failed repeatedly');
}

async function fetchWikidataTitles(exclude) {
  const rows = [];
  for (let digit = 0; digit <= 9; digit++) {
    if (digit > 0) await sleep(DELAY_MS);
    const part = await fetchPartition(digit);
    rows.push(...part);
    console.log(`Wikidata partition ${digit + 1}/10: ${part.length} films (${rows.length} total)`);
  }
  rows.sort((a, b) => b.sitelinks - a.sitelinks); // most recognisable first
  const found = new Map(); // title -> difficulty
  for (const { label, sitelinks } of rows) {
    if (found.size >= target) break;
    const title = normalizeTitle(label);
    if (!isPlayable(title) || exclude.has(title) || found.has(title)) continue;
    found.set(title, difficultyFor(sitelinks));
  }
  return found;
}

function sqlString(s) {
  return `'${s.replace(/'/g, "''")}'`;
}

function writeBatches(rows) {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const f of readdirSync(OUT_DIR)) if (/^batch_\d+\.sql$/.test(f)) rmSync(join(OUT_DIR, f));
  let n = 0;
  for (let i = 0; i < rows.length; i += ROWS_PER_FILE) {
    n++;
    const values = rows
      .slice(i, i + ROWS_PER_FILE)
      .map(([title, difficulty]) => `(${sqlString(title)}, ${difficulty}, 1)`)
      .join(',\n  ');
    const file = join(OUT_DIR, `batch_${String(n).padStart(3, '0')}.sql`);
    writeFileSync(file, `INSERT OR IGNORE INTO movies (title, difficulty, is_active) VALUES\n  ${values};\n`);
  }
  return n;
}

async function main() {
  const legacy = readLegacyTitles();
  const rows = legacy.map((t) => [t, 1]); // curated list => difficulty 1
  if (!existingOnly) {
    const wikidata = await fetchWikidataTitles(new Set(legacy));
    rows.push(...wikidata);
    console.log(`Wikidata contributed ${wikidata.size} titles.`);
  }
  const files = writeBatches(rows);
  console.log(`\nWrote ${rows.length} movies into ${files} files in worker/seed-sql/`);
  console.log('Apply with:  cd worker && npm run db:seed:local   (or db:seed:remote)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
