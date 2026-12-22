# Hangman Online — Android app

Expo (SDK 58) + Expo Router app for Android. It talks to the same Worker API as the web app and shares
types, rules and content through [`../shared`](../shared).

## Prerequisites

Android Studio (SDK + an emulator), JDK 17, Node 22.13+ / 24 / 26.

## Develop

```bash
cd mobile
npm install
npm run android        # first time / after native changes: prebuild + Gradle build + install the dev client
npm start              # afterwards: just start Metro and open the installed "Hangman Dev" app
```

The dev variant (`in.hangmanonline.app.dev`, "Hangman Dev") calls `http://10.0.2.2:8787/api/`, i.e. a local
`wrangler dev` (see the root README). To use another API without running the Worker:

```bash
EXPO_PUBLIC_API_URL=https://hangmanonline.in/api/ npm start
```

Rebuild the native app (`npm run android`) after adding a package with native code, or after changing
`app.config.ts`. JS-only changes hot-reload.

## Sign-in (Firebase + Google)

- Each variant has its own Firebase Android app in project `hangmanblitz`: `google-services.dev.json` (dev) and
  `google-services.json` (prod), both committed. `app.config.ts` refuses to run without the variant's file.
- The Google account picker is Android's Credential Manager, wrapped by the local module
  [`modules/google-credential`](modules/google-credential). Its ID token is exchanged for a Firebase session, so a
  player gets the same account (uid) as on the web.
- Sign-in only works from builds whose signing certificate SHA-1/SHA-256 is registered on that Firebase Android app
  (debug key for dev; upload + Play app-signing keys for prod). On an emulator, add a Google account in Android
  Settings first.
- Signing in on the dev variant with the default API creates the profile in your **local** D1 (`wrangler dev`).
  With `EXPO_PUBLIC_API_URL` pointing at production, it is a real production account.

## Game

The rules live on the Worker; the client logic (request ordering, guest token chaining, retries, timeouts) is
`GameSession` in `@hangman/shared`, unit-tested there. The round clock is a wall-clock deadline, so it stays right
while the app is in the background: on return, an expired round is reported as timed out.

## Checks

```bash
npm run typecheck
npm run lint
npm run doctor         # expo-doctor: dependency/config sanity
```

## Release

```bash
npm run release        # interactive: upload key (first run) → version bump → signed AAB → Google Play upload
npm run android:prod   # try a prod release build on a device (debug-signed without keystore.properties)
```

Version lives in `version.json`. Setup (upload key, Firebase fingerprints, Play service account) and the release flow
are in [docs/RELEASE.md](docs/RELEASE.md); Play Console answers (listing, Data safety, content rating) in
[docs/PLAY_STORE_LISTING.md](docs/PLAY_STORE_LISTING.md).

## Layout

```
src/app/            routes (Expo Router): (tabs)/ = Play, Leaderboard, Stats, Settings; game.tsx = full-screen modal;
                    titles.tsx, instructions.tsx, username.tsx
src/components/     UI building blocks (AppText, Screen, Button, ...)
src/theme/          useAppTheme(): palettes from @hangman/shared, fonts
src/stores/         zustand stores: settings (persisted with expo-sqlite kv-store), auth (session + profile)
src/services/       API client (@hangman/shared createApiClient), Firebase auth, React Query client, toasts
src/hooks/          screen hooks (e.g. debounced username availability)
src/features/leaderboard/, src/features/stats/  leaderboard podium/rows, stats cards, achievements grid + sheet
src/features/game/  game UI (HUD, word, gallows, keypad, result sheet), useGameSession (wraps the shared
                    GameSession), sound + haptics
assets/sounds/      game sound effects (hand-made 16-bit WAVs, same files as Frontend/public/sounds/)
assets/images/, assets/store/  all icons are rendered from the logo geometry by scripts/generate-icons.mjs
src/features/home/  title screen (demo board, player summary, tips)
plugins/            local config plugins (Android accent colour for native dialogs, release signing)
modules/            local Expo modules with native code (google-credential: Credential Manager sign-in)
src/config/env.ts   variant + API URL (from app.config.ts `extra`)
app.config.ts       variants, package ids, fonts, splash/icon, prod permission trims; android/ is generated from it
scripts/            asset generators (icons, sounds) and the release pipeline (release, bump-version, play-upload)
docs/               release guide and Play Console answers
```
