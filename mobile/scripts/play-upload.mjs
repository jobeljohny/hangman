/**
 * Uploads a signed AAB to a Google Play testing track through the Android Publisher API.
 *
 * Auth: a service-account JSON key at mobile/play-service-account.json (gitignored). In Play Console →
 * Users and permissions, the account needs "Release to testing tracks" for the app (403 otherwise).
 *
 * While the app has never been published, Play only accepts *draft* releases; the upload then falls
 * back to a draft and you roll it out from the Play Console. The very first AAB must be uploaded
 * by hand in the Play Console (that upload ties the package name to the app).
 *
 * The R8 mapping file, when given, is attached so Play's crash reports show readable stack traces.
 *
 * Update priority (0-5, default 0) is stored on the release and read by the app's in-app update check:
 * 0-3 = optional (background download + restart prompt), 4-5 = mandatory (blocking full-screen update).
 * Play locks it once the release is rolled out. It only reaches users of the track you upload to.
 *
 * Usage (standalone): node scripts/play-upload.mjs <aab> [release-notes.txt] [track] [priority]
 */
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE_NAME = 'in.hangmanonline.app';
export const SERVICE_KEY = join(dirname(fileURLToPath(import.meta.url)), '..', 'play-service-account.json');
export const TRACKS = ['internal', 'alpha', 'beta', 'production'];
export const MAX_PRIORITY = 5;

const log = (msg) => console.log(`[play-upload] ${msg}`);

/**
 * @param {{ aabPath: string, mappingPath?: string | null, releaseNotes?: string | null, track?: string, priority?: number }} options
 * @returns {Promise<{ versionCode: number, track: string, status: string }>}
 */
export async function uploadToPlay({ aabPath, mappingPath = null, releaseNotes = null, track = 'internal', priority = 0 }) {
  if (!existsSync(aabPath)) throw new Error(`AAB not found: ${aabPath}`);
  if (!existsSync(SERVICE_KEY)) throw new Error(`service account key not found: ${SERVICE_KEY} (see docs/RELEASE.md)`);
  if (!TRACKS.includes(track)) throw new Error(`unknown track "${track}"`);
  if (!Number.isInteger(priority) || priority < 0 || priority > MAX_PRIORITY) {
    throw new Error(`update priority must be an integer 0-${MAX_PRIORITY}, got "${priority}"`);
  }

  // Loaded lazily so the rest of the release script works without the dependency installed.
  const { androidpublisher, auth } = await import('@googleapis/androidpublisher');
  const api = androidpublisher({
    version: 'v3',
    auth: new auth.GoogleAuth({ keyFile: SERVICE_KEY, scopes: ['https://www.googleapis.com/auth/androidpublisher'] }),
  });
  const packageName = PACKAGE_NAME;

  try {
    log(`opening edit for ${packageName}...`);
    const editId = (await api.edits.insert({ packageName })).data.id;

    log(`uploading ${aabPath}...`);
    const bundle = await api.edits.bundles.upload({
      packageName,
      editId,
      media: { mimeType: 'application/octet-stream', body: createReadStream(aabPath) },
    });
    const versionCode = bundle.data.versionCode;
    log(`uploaded bundle, versionCode ${versionCode}`);

    if (mappingPath && existsSync(mappingPath)) {
      log('attaching the R8 mapping file...');
      await api.edits.deobfuscationfiles.upload({
        packageName,
        editId,
        apkVersionCode: versionCode,
        deobfuscationFileType: 'proguard',
        media: { mimeType: 'application/octet-stream', body: createReadStream(mappingPath) },
      });
    }

    const commitWith = async (status) => {
      const release = { versionCodes: [String(versionCode)], status, inAppUpdatePriority: priority };
      if (releaseNotes) release.releaseNotes = [{ language: 'en-US', text: releaseNotes }];
      await api.edits.tracks.update({ packageName, editId, track, requestBody: { track, releases: [release] } });
      await api.edits.commit({ packageName, editId });
    };

    let status = 'completed';
    try {
      log(`releasing to "${track}" (update priority ${priority}: ${priority >= 4 ? 'MANDATORY' : 'optional'})...`);
      await commitWith(status);
    } catch (err) {
      if (!/draft app/i.test(errorMessage(err))) throw err;
      status = 'draft';
      log('the app is not published yet, so Play only accepts drafts: saving the release as a draft...');
      await commitWith(status);
    }

    log(
      status === 'draft'
        ? `done: versionCode ${versionCode} saved as a draft on "${track}". Roll it out in the Play Console.`
        : `done: versionCode ${versionCode} rolled out to "${track}".`,
    );
    return { versionCode, track, status };
  } catch (err) {
    const code = err?.code ?? err?.response?.status;
    const detail = errorMessage(err);
    if (code === 403) {
      throw new Error(`403: the service account can't release ${packageName}. Grant it "Release to testing tracks" in Play Console. (${detail})`);
    }
    if (code === 409 || /version code .* already been used/i.test(detail)) {
      throw new Error(`versionCode already used on Play: bump the version and rebuild. (${detail})`);
    }
    if (code === 404 && /package/i.test(detail)) {
      throw new Error(`Play doesn't know ${packageName} yet: upload the first AAB by hand in the Play Console. (${detail})`);
    }
    throw new Error(`upload failed${code ? ` (${code})` : ''}: ${detail}`);
  }
}

function errorMessage(err) {
  return err?.response?.data?.error?.message ?? err?.message ?? String(err);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [aabPath, notesPath, track, priorityArg] = process.argv.slice(2);
  if (!aabPath) {
    console.error('Usage: node scripts/play-upload.mjs <aab> [release-notes.txt] [track] [priority]');
    process.exit(1);
  }
  const releaseNotes = notesPath && existsSync(notesPath) ? readFileSync(notesPath, 'utf8').trim() || null : null;
  uploadToPlay({ aabPath: resolve(aabPath), releaseNotes, track, priority: priorityArg === undefined ? 0 : Number(priorityArg) }).catch((err) => {
    console.error(`[play-upload] ${err.message}`);
    process.exit(1);
  });
}
