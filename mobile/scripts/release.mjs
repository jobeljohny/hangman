/**
 * npm run release: interactive Android release pipeline (prod variant).
 *
 *   1. Upload key   create mobile/upload.keystore + keystore.properties on first run
 *   2. Version      show version.json, optionally bump it
 *   3. Build        APP_VARIANT=prod prebuild → ./gradlew bundleRelease → verify the upload-key
 *                   signature → copy the AAB and R8 mapping to dist/release/<version>/ → regenerate
 *                   the dev android/ project so `npm run android` keeps working
 *   4. Notes        mobile/release-notes.txt (gitignored) if present
 *   5. Upload       to a Play testing track (scripts/play-upload.mjs)
 *
 * Every step asks first, so it also works for "just build" or "just upload the last build".
 * See docs/RELEASE.md.
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { stdin as input, stdout as output } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import { BUMP_TYPES, bumpVersion, readVersion } from './bump-version.mjs';
import { MAX_PRIORITY, TRACKS, uploadToPlay } from './play-upload.mjs';

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID = join(MOBILE, 'android');
const KEYSTORE_PROPS = join(MOBILE, 'keystore.properties');
const KEYSTORE = join(MOBILE, 'upload.keystore');
const KEY_ALIAS = 'upload';
const NOTES = join(MOBILE, 'release-notes.txt');
const BUILT_AAB = join(ANDROID, 'app/build/outputs/bundle/release/app-release.aab');
const BUILT_MAPPING = join(ANDROID, 'app/build/outputs/mapping/release/mapping.txt');
const PROD_API_URL = 'https://hangmanonline.in/api/';
/** Play's limit for "What's new" text per language. */
const NOTES_MAX = 500;

const releaseDir = ({ versionName, versionCode }) => join(MOBILE, 'dist/release', `${versionName}-${versionCode}`);

// readline echoes through this stream, so muting it hides typed characters (passwords).
let muted = false;
const echo = new Writable({
  write(chunk, encoding, done) {
    if (!muted) output.write(chunk, encoding);
    done();
  },
});
const rl = createInterface({ input, output: echo, terminal: Boolean(input.isTTY) });

const log = (msg) => console.log(`[release] ${msg}`);
const ask = async (q) => (await rl.question(q)).trim();
const confirm = async (q) => /^y(es)?$/i.test(await ask(`${q} (y/n) `));
async function askHidden(q) {
  output.write(q);
  muted = true;
  try {
    return await rl.question('');
  } finally {
    muted = false;
    output.write('\n');
  }
}

function run(cmd, args, { cwd = MOBILE, env } = {}) {
  log(`$ ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
}

const rel = (p) => relative(MOBILE, p);

// --- 1. Upload key ------------------------------------------------------------------------------

async function ensureUploadKey() {
  if (existsSync(KEYSTORE_PROPS)) return true;
  log('No keystore.properties: release builds would be signed with the debug key, which Play rejects.');
  if (!(await confirm('Create an upload key now?'))) return false;
  if (existsSync(KEYSTORE)) throw new Error(`${rel(KEYSTORE)} already exists; write keystore.properties for it by hand (docs/RELEASE.md).`);

  let password = '';
  for (;;) {
    password = await askHidden('Keystore password (min 8 characters): ');
    if (password.length < 8) {
      log('Too short.');
      continue;
    }
    if ((await askHidden('Repeat it: ')) === password) break;
    log("Passwords don't match.");
  }

  // PKCS12 keystores use one password for the store and the key. Passed through the environment so
  // it never shows up in the process list.
  run(
    'keytool',
    [
      '-genkeypair', '-storetype', 'PKCS12', '-keystore', KEYSTORE, '-alias', KEY_ALIAS,
      '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
      '-dname', 'CN=Hangman Online, O=Hangman Online',
      '-storepass:env', 'HANGMAN_KS_PASS',
    ],
    { env: { HANGMAN_KS_PASS: password } },
  );
  writeFileSync(
    KEYSTORE_PROPS,
    `# Upload key for Play (docs/RELEASE.md). Never commit; back up with the keystore.\n` +
      `storeFile=${rel(KEYSTORE)}\nstorePassword=${password}\nkeyAlias=${KEY_ALIAS}\nkeyPassword=${password}\n`,
    { mode: 0o600 },
  );
  chmodSync(KEYSTORE, 0o600);
  log(`Created ${rel(KEYSTORE)} and ${rel(KEYSTORE_PROPS)}.`);
  log('BACK BOTH UP NOW (password manager). Then add the SHA-1/SHA-256 below to the prod Firebase app:');
  run('keytool', ['-list', '-v', '-keystore', KEYSTORE, '-alias', KEY_ALIAS, '-storepass:env', 'HANGMAN_KS_PASS'], {
    env: { HANGMAN_KS_PASS: password },
  });
  return true;
}

// --- 3. Build -----------------------------------------------------------------------------------

/** Signer certificate of an AAB, as printed by keytool. */
function signerOf(aab) {
  return execFileSync('keytool', ['-printcert', '-jarfile', aab], { encoding: 'utf8' });
}

/**
 * The JS-side app config (`extra`: variant, API URL, Google client id) is serialized into the bundle
 * by Gradle at build time, from the environment Gradle runs in, so check what actually shipped.
 */
function checkEmbeddedConfig(aab) {
  const config = JSON.parse(execFileSync('unzip', ['-p', aab, 'base/assets/app.config'], { encoding: 'utf8' }));
  const { variant, apiUrl } = config.extra ?? {};
  if (variant !== 'prod' || apiUrl !== PROD_API_URL) {
    throw new Error(`the AAB embeds variant "${variant}" with API ${apiUrl}; expected prod with ${PROD_API_URL}`);
  }
  log(`Embedded config: ${config.name}, ${apiUrl}.`);
}

function build(version) {
  // Both steps read app.config.ts: prebuild for the native project, Gradle for the embedded JS config.
  // Pin the API URL too: .env.local (dev) sets EXPO_PUBLIC_API_URL and would otherwise leak into the build.
  const prod = { APP_VARIANT: 'prod', EXPO_PUBLIC_API_URL: PROD_API_URL };
  // Any failure here must still put the dev project back, or `npm run android` would build prod.
  try {
    run('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], { env: prod });
    run('./gradlew', ['bundleRelease'], { cwd: ANDROID, env: prod });

    checkEmbeddedConfig(BUILT_AAB);
    const signer = signerOf(BUILT_AAB);
    if (/CN=Android Debug/.test(signer)) throw new Error('the AAB is signed with the debug key; check keystore.properties');
    const sha1 = signer.match(/SHA1:\s*(\S+)/)?.[1];
    log(`Signed by the upload key (SHA-1 ${sha1}).`);

    const dir = releaseDir(version);
    mkdirSync(dir, { recursive: true });
    copyFileSync(BUILT_AAB, join(dir, 'app-release.aab'));
    if (existsSync(BUILT_MAPPING)) copyFileSync(BUILT_MAPPING, join(dir, 'mapping.txt'));
    log(`Saved to ${rel(dir)}/`);
  } finally {
    log('Regenerating the dev android/ project...');
    run('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], { env: { APP_VARIANT: 'dev' } });
  }
}

// --- 4. Release notes ---------------------------------------------------------------------------

async function releaseNotes() {
  if (!existsSync(NOTES)) {
    log(`No ${rel(NOTES)}; uploading without "What's new" text.`);
    return null;
  }
  const notes = readFileSync(NOTES, 'utf8').trim();
  if (!notes) return null;
  if (notes.length > NOTES_MAX) throw new Error(`${rel(NOTES)} is ${notes.length} characters; Play allows ${NOTES_MAX}.`);
  console.log(`\n${notes}\n`);
  return (await confirm(`Use ${rel(NOTES)} (above) as the release notes?`)) ? notes : null;
}

// --- main ---------------------------------------------------------------------------------------

async function main() {
  log('Hangman Online Android release (in.hangmanonline.app)');

  if (!(await ensureUploadKey())) {
    log('Stopping: an upload key is required for a Play build.');
    return;
  }

  let version = readVersion();
  log(`Version ${version.versionName} (code ${version.versionCode})`);
  if (await confirm('Bump the version?')) {
    let type = (await ask(`Which part? (${BUMP_TYPES.join(', ')}) `)).toLowerCase();
    while (!BUMP_TYPES.includes(type)) type = (await ask(`One of ${BUMP_TYPES.join(', ')}: `)).toLowerCase();
    version = bumpVersion(type);
  }

  const aab = join(releaseDir(version), 'app-release.aab');
  const label = `${version.versionName} (${version.versionCode})`;
  if (await confirm(existsSync(aab) ? `${rel(aab)} exists. Rebuild ${label}?` : `Build ${label}?`)) build(version);
  if (!existsSync(aab)) {
    log(`No build of ${label} to upload.`);
    return;
  }

  checkEmbeddedConfig(aab);
  if (!(await confirm('Upload it to Google Play?'))) {
    log(`Done. AAB: ${rel(aab)}`);
    return;
  }
  const notes = await releaseNotes();
  let track = (await ask(`Track? (${TRACKS.join(', ')}) [internal] `)).toLowerCase() || 'internal';
  while (!TRACKS.includes(track)) track = (await ask(`One of ${TRACKS.join(', ')}: `)).toLowerCase();

  // Optional by default: a blocking update has to be asked for explicitly.
  let priority = Number((await ask(`Update priority? 0-3 optional, 4-5 MANDATORY (blocks the app until updated) [0] `)) || 0);
  while (!Number.isInteger(priority) || priority < 0 || priority > MAX_PRIORITY) {
    priority = Number(await ask(`An integer 0-${MAX_PRIORITY}: `));
  }
  if (priority >= 4 && !(await confirm(`Priority ${priority} forces every user on "${track}" to update. Sure?`))) {
    log('Cancelled.');
    return;
  }

  const { status } = await uploadToPlay({
    aabPath: aab,
    mappingPath: join(releaseDir(version), 'mapping.txt'),
    releaseNotes: notes,
    track,
    priority,
  });
  log(`Released ${version.versionName} (${version.versionCode}) to "${track}"${status === 'draft' ? ' as a draft' : ''}.`);
}

main()
  .catch((err) => {
    console.error(`[release] ${err?.message ?? err}`);
    process.exitCode = 1;
  })
  .finally(() => rl.close());
