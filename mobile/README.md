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

## Checks

```bash
npm run typecheck
npm run lint
npm run doctor         # expo-doctor: dependency/config sanity
```

## Layout

```
src/app/            routes (Expo Router): (tabs)/ = Play, Leaderboard, Stats, Settings; game.tsx = full-screen modal
src/components/     UI building blocks (AppText, Screen, Button, ...)
src/theme/          useAppTheme(): palettes from @hangman/shared, fonts
src/stores/         zustand stores (settings, persisted with expo-sqlite kv-store)
src/services/       API client (@hangman/shared createApiClient)
src/config/env.ts   variant + API URL (from app.config.ts `extra`)
app.config.ts       variants, package ids, fonts, splash/icon; android/ is generated from it (gitignored)
```
