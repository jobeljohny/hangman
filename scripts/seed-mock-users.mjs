#!/usr/bin/env node
/**
 * Inserts mock users + statistics into the LOCAL D1 database only (there is no --remote option).
 *   node scripts/seed-mock-users.mjs [count=100]
 * Mock rows use uid "mock_NNN"; re-running replaces them (and cascades their stats) without
 * touching real users. Remove them with: node scripts/seed-mock-users.mjs 0
 * Deterministic: the same count always produces the same data.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = join(dirname(fileURLToPath(import.meta.url)), '..', 'worker');
const count = Number(process.argv[2] ?? 100);
if (!Number.isInteger(count) || count < 0) {
  console.error('count must be a non-negative integer');
  process.exit(1);
}

// mulberry32: small seeded PRNG so output is reproducible.
let seed = 20260101;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

const FIRST = ['Aarav','Priya','Liam','Olivia','Noah','Emma','Sofia','Mateo','Yuki','Hiro','Chen','Mei','Fatima','Omar','Zara','Ivan','Anya','Lucas','Chloe','Ethan','Maya','Arjun','Kavya','Rohan','Ananya','Diego','Lucia','Hans','Greta','Kofi','Amara','Jack','Ruby','Leo','Nina','Sam','Tara','Ravi','Isla','Felix'];
const LAST = ['Sharma','Patel','Smith','Johnson','Garcia','Martinez','Tanaka','Sato','Wang','Li','Khan','Ali','Petrov','Ivanova','Silva','Costa','Mueller','Schmidt','Nguyen','Kim','Park','Brown','Wilson','Taylor','Nair','Menon','Rossi','Dubois','Okafor','Mensah','Lopez','Reddy','Singh','Anderson','Clarke'];
const HANDLE_A = ['movie','cine','reel','popcorn','film','trailer','plot','scene','blockbuster','noir','indie','matinee','director','oscar','sequel'];
const HANDLE_B = ['buff','nerd','guru','fan','wizard','ninja','master','hunter','king','queen','ace','pro','geek','lover','addict'];

const NOW = Date.now();
const DAY = 86_400_000;
const esc = (s) => (s == null ? 'NULL' : `'${String(s).replaceAll("'", "''")}'`);

const used = new Set(['godfather']);
const username = (first, last) => {
  for (;;) {
    const f = first.toLowerCase(), l = last.toLowerCase();
    const style = int(0, 4);
    const base = [
      `${f}${l}`, `${f}_${l}`, `${pick(HANDLE_A)}${pick(HANDLE_B)}`, `${f}${int(1, 99)}`, `${f[0]}${l}${int(1, 999)}`,
    ][style];
    if (!used.has(base) && base.length <= 20) { used.add(base); return base; }
  }
};

const rows = [];
for (let i = 1; i <= count; i++) {
  const uid = `mock_${String(i).padStart(3, '0')}`;
  // ~10% of users have no name set (e.g. signed in without a profile name).
  const named = rand() > 0.1;
  const first = pick(FIRST), last = pick(LAST);
  const name = username(first, last);
  const createdAt = NOW - int(1, 240) * DAY - int(0, DAY);

  // Activity is heavy-tailed: many casual players, a few very active ones. ~8% registered but never played.
  const casual = rand();
  const gamesPlayed = rand() < 0.08 ? 0 : Math.max(1, Math.round(Math.pow(casual, 2.2) * 150) + int(0, 6));
  let roundsWon = 0, bestStreak = 0, currentStreak = 0, highscore = 0;
  if (gamesPlayed > 0) {
    const skill = 0.15 + rand() * 0.55; // per-user chance of winning a round
    roundsWon = Math.round(gamesPlayed * (0.4 + skill * 2.2) * (0.7 + rand() * 0.6));
    bestStreak = Math.min(roundsWon, Math.max(roundsWon ? 1 : 0, Math.round(Math.log2(roundsWon + 1) * (0.8 + skill * 2.5))));
    currentStreak = rand() < 0.35 ? int(0, bestStreak) : 0;
    highscore = Math.round(bestStreak * int(24, 36) + int(0, 20));
  }
  const updatedAt = gamesPlayed ? Math.min(NOW - int(0, 30) * DAY - int(0, DAY), NOW) : createdAt;
  rows.push({ uid, name, first: named ? first : null, last: named ? last : null, createdAt: Math.min(createdAt, updatedAt), gamesPlayed, roundsWon, bestStreak, currentStreak, highscore, updatedAt });
}

const sql = [`DELETE FROM users WHERE uid LIKE 'mock\\_%' ESCAPE '\\';`];
for (const r of rows) {
  sql.push(
    `INSERT INTO users (uid, username, first_name, last_name, role, recent_movie_ids, created_at) VALUES (${esc(r.uid)}, ${esc(r.name)}, ${esc(r.first)}, ${esc(r.last)}, 'user', '[]', ${r.createdAt});`,
    `INSERT INTO statistics (uid, highscore, games_played, rounds_won, current_streak, best_streak, updated_at) VALUES (${esc(r.uid)}, ${r.highscore}, ${r.gamesPlayed}, ${r.roundsWon}, ${r.currentStreak}, ${r.bestStreak}, ${r.updatedAt});`,
  );
}

const file = join(mkdtempSync(join(tmpdir(), 'mock-users-')), 'mock-users.sql');
writeFileSync(file, sql.join('\n') + '\n');
const res = spawnSync('npx', ['wrangler', 'd1', 'execute', 'hangman-db', '--local', '--yes', `--file=${file}`], { cwd: WORKER, stdio: ['ignore', 'ignore', 'inherit'] });
if (res.status !== 0) process.exit(res.status ?? 1);
console.log(`Local DB: ${count} mock users (uid mock_*) in place.`);
