/**
 * Bumps mobile/version.json, the app's version source (read by app.config.ts).
 *   versionName: semver bump per the argument
 *   versionCode: always +1 (Play orders releases by it and rejects a reused one)
 *
 * Usage: npm run bump -- patch|minor|major
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'version.json');
export const BUMP_TYPES = ['patch', 'minor', 'major'];

/** @returns {{ versionName: string, versionCode: number }} */
export function readVersion() {
  return JSON.parse(readFileSync(VERSION_FILE, 'utf8'));
}

/** @param {'patch' | 'minor' | 'major'} type */
export function bumpVersion(type) {
  if (!BUMP_TYPES.includes(type)) throw new Error(`expected one of ${BUMP_TYPES.join(' | ')}, got: ${type ?? '(none)'}`);
  const old = readVersion();
  const parts = old.versionName.split('.').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) {
    throw new Error(`versionName "${old.versionName}" is not major.minor.patch`);
  }
  let [major, minor, patch] = parts;
  if (type === 'major') [major, minor, patch] = [major + 1, 0, 0];
  else if (type === 'minor') [minor, patch] = [minor + 1, 0];
  else patch += 1;

  const next = { versionName: `${major}.${minor}.${patch}`, versionCode: old.versionCode + 1 };
  writeFileSync(VERSION_FILE, `${JSON.stringify(next, null, 2)}\n`);
  console.log(
    `[bump-version] ${old.versionName} (${old.versionCode}) -> ${next.versionName} (${next.versionCode})`,
  );
  return next;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    bumpVersion(process.argv[2]);
  } catch (err) {
    console.error(`[bump-version] ${err.message}`);
    process.exit(1);
  }
}
