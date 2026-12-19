# Releasing the Android app

Releases are built locally (no EAS) from the **prod** variant (`in.hangmanonline.app`) and uploaded to Google Play
with `npm run release`. Store listing, Data safety and other Play Console answers are in
[PLAY_STORE_LISTING.md](PLAY_STORE_LISTING.md).

## How signing works

The app uses **Play App Signing**: Google holds the key that signs what users install (the *app signing key*), and
you sign each upload with your own **upload key**. If the upload key is lost or leaked, Play support can reset it,
but that takes days, so keep it backed up.

- `mobile/upload.keystore`: the upload key (PKCS12, alias `upload`).
- `mobile/keystore.properties`: its password and location, read by Gradle at build time:

  ```properties
  storeFile=upload.keystore        # relative to mobile/, or an absolute path
  storePassword=...
  keyAlias=upload
  keyPassword=...                  # same as storePassword for PKCS12
  ```

Both are gitignored. `android/` is generated, so the signing config is injected by the config plugin
[`plugins/with-release-signing.js`](../plugins/with-release-signing.js). Without `keystore.properties`, release
builds are signed with the debug key: fine for testing on a device (`npm run android:prod`), rejected by Play.

## One-time setup

1. **Create the upload key.** `npm run release` offers to create it on the first run (it asks for a password and
   prints the certificate fingerprints). Or by hand, from `mobile/`:

   ```bash
   keytool -genkeypair -storetype PKCS12 -keystore upload.keystore -alias upload \
     -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Hangman Online, O=Hangman Online"
   ```

   then write `keystore.properties` as above. **Back up both files and the password** (password manager or
   encrypted storage).

2. **Create the app in Play Console** (name *Hangman Online*, app, free) and answer the App content forms
   ([PLAY_STORE_LISTING.md](PLAY_STORE_LISTING.md)).

3. **Upload the first AAB by hand.** Play's API can't create an app; the first upload ties the package name to it.
   Run `npm run release`, build, answer "n" to uploading, then in Play Console → Test and release → Testing →
   Internal testing → Create new release, upload `mobile/dist/release/<version>/app-release.aab`. Accept Play App
   Signing when asked.

4. **Register the signing fingerprints in Firebase** (project `hangmanblitz` → Project settings → the
   `in.hangmanonline.app` Android app → Add fingerprint). Google sign-in only works from builds whose certificate
   is registered:
   - the **app signing key** SHA-1 and SHA-256: Play Console → Test and release → App integrity → App signing.
     Every install from Play is signed with this one.
   - the **upload key** SHA-1 and SHA-256 (`keytool -list -v -keystore upload.keystore -alias upload`), for builds
     you sideload yourself.

   The app only uses the web client id, so `google-services.json` doesn't need re-downloading afterwards.

   Add the same two **SHA-256** fingerprints to `Frontend/public/.well-known/assetlinks.json` (served by the site).
   Android checks it to open duel invite links (`https://hangmanonline.in/duel/CODE`) straight in the app; until
   a build's certificate is listed there, those links open in the browser instead.

5. **Let the script upload** (optional, saves the manual upload each time):
   1. Google Cloud console, any project you own → APIs & Services → enable **Google Play Android Developer API**.
   2. IAM & Admin → Service accounts → create one (no roles needed) → Keys → Add key → JSON. Save it as
      `mobile/play-service-account.json` (gitignored).
   3. Play Console → Users and permissions → Invite new users → the service account's email → App permissions →
      *Hangman Online* → **Release to testing tracks** (add *Release to production* only if you want the script
      to publish production too).

## Every release

```bash
cd mobile
# optional: what's new, max 500 characters (gitignored)
echo "Bug fixes and smoother animations." > release-notes.txt
npm run release
```

The script asks before each step:

1. **Version.** Shows `version.json` and offers a patch/minor/major bump. `versionCode` always goes up by one; Play
   rejects a code it has seen before. Commit `version.json` after a release.
2. **Build.** `APP_VARIANT=prod expo prebuild --clean` → `./gradlew bundleRelease` (R8 on) → checks the AAB is
   signed with the upload key, not the debug key → copies the AAB and R8 `mapping.txt` to
   `dist/release/<versionName>-<versionCode>/` → regenerates the **dev** `android/` project so `npm run android`
   keeps building Hangman Dev.
3. **Upload.** To the track you pick (default `internal`), with the release notes and the mapping file (readable
   crash stack traces in Play Console). While the app has never been published, Play only accepts draft
   releases; the script then saves a draft for you to roll out in Play Console.

4. **Update priority.** Asked at upload, default `0`. It tells the installed app how to prompt (Google Play in-app
   updates, `src/hooks/use-app-update.ts`): `0-3` is **optional** (downloads in the background, then offers a
   restart, never mid-round); `4-5` is **mandatory** (Play's full-screen flow blocks the app until installed;
   the script asks to confirm). It applies per release and only to the track you upload to, so an `internal`
   test release never reaches production users. Play locks it once the release is rolled out. Standalone:
   `node scripts/play-upload.mjs <aab> [notes] [track] [priority]`. The prompt only works for builds installed
   from Play (not sideloaded APKs, not the dev variant); test it by uploading a higher versionCode to `internal`.

Bump without releasing: `npm run bump -- patch`.

## Testing a release build

```bash
npm run android:prod     # prod variant, release build (R8, debug-signed unless keystore.properties exists)
npm run prebuild         # afterwards: back to the dev project before `npm run android`
```

R8 is on for release builds. After adding a native dependency, check a release build: sign in, play a full game,
open every tab.

## Permissions

The prod variant removes permissions that libraries merge in but the app doesn't use (storage, overlay, biometric,
dev-client networking, launcher badges): `BLOCKED_PERMISSIONS` in [`app.config.ts`](../app.config.ts). What's left
(internet, network state, vibrate, wake lock, notifications, boot completed for the reminder, audio settings, and
Google Play services internals) needs no Play declaration form.

## Getting to production

New personal developer accounts must run a **closed test with at least 12 testers for 14 days in a row** before
they can apply for production access (check Play Console → Dashboard for what applies to your account).

1. Internal testing: up to 100 testers by email, available within minutes. Smoke-test sign-in and a game.
2. Closed testing: add a testers list or Google Group, promote the build, keep 12+ testers opted in for 14 days.
3. Apply for production access from the Dashboard, then promote the build to Production (staged rollout is fine).
