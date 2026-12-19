/// <reference types="node" />  // app.config.ts runs in Node (expo CLI), not in the app.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Two variants install side by side:
 *   dev  (APP_VARIANT unset or "dev") → in.hangmanonline.app.dev, talks to a local `wrangler dev`
 *   prod (APP_VARIANT=prod)           → in.hangmanonline.app, talks to https://hangmanonline.in
 * `android/` is generated from this file (`expo prebuild`); never edit it by hand.
 */
const VARIANT = process.env.APP_VARIANT === 'prod' ? 'prod' : 'dev';
const IS_PROD = VARIANT === 'prod';

/**
 * Must end with `/api/`. 10.0.2.2 is the host machine as seen from the Android emulator.
 * On a physical device, set EXPO_PUBLIC_API_URL to your machine's LAN address (or to prod).
 */
const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? (IS_PROD ? 'https://hangmanonline.in/api/' : 'http://10.0.2.2:8787/api/');

/**
 * Firebase Android app config, one per package id (both registered in project `hangmanblitz`).
 * Not secret; committed. Download from Firebase console → Project settings → Your apps.
 */
const GOOGLE_SERVICES_FILE = IS_PROD ? './google-services.json' : './google-services.dev.json';

/**
 * The project's *web* OAuth client id (client_type 3 in google-services.json). Google issues the
 * sign-in ID token for this audience, which is what Firebase Auth verifies.
 */
function googleWebClientId(): string | undefined {
  const path = join(__dirname, GOOGLE_SERVICES_FILE);
  if (!existsSync(path)) return undefined;
  const json = JSON.parse(readFileSync(path, 'utf8')) as {
    client: { oauth_client?: { client_id: string; client_type: number }[] }[];
  };
  return json.client.flatMap((c) => c.oauth_client ?? []).find((o) => o.client_type === 3)?.client_id;
}

const GOOGLE_WEB_CLIENT_ID = googleWebClientId();
if (!GOOGLE_WEB_CLIENT_ID) {
  // Fail the build/start early instead of shipping an app whose sign-in can't work.
  throw new Error(
    `[app.config] ${GOOGLE_SERVICES_FILE} is missing or has no web OAuth client. ` +
      `Download it for ${IS_PROD ? 'in.hangmanonline.app' : 'in.hangmanonline.app.dev'} from the Firebase console.`,
  );
}

/** Release version: bumped by scripts/bump-version.mjs (versionCode must rise with every Play upload). */
const VERSION = JSON.parse(readFileSync(join(__dirname, 'version.json'), 'utf8')) as {
  versionName: string;
  versionCode: number;
};

/**
 * Permissions that libraries merge into the manifest but the app never uses: Expo's template defaults
 * (storage, overlay), biometric/fingerprint from the Google sign-in stack, dev-client networking, and
 * launcher badge permissions from expo-notifications' badge support. Removed from prod so the Play
 * listing shows only what the app needs; dev keeps them (the dev client uses some).
 */
const BLOCKED_PERMISSIONS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
  'android.permission.ACCESS_LOCAL_NETWORK',
  'android.permission.CHANGE_WIFI_MULTICAST_STATE',
  'android.permission.READ_APP_BADGE',
  'com.sec.android.provider.badge.permission.READ',
  'com.sec.android.provider.badge.permission.WRITE',
  'com.htc.launcher.permission.READ_SETTINGS',
  'com.htc.launcher.permission.UPDATE_SHORTCUT',
  'com.sonyericsson.home.permission.BROADCAST_BADGE',
  'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
  'com.anddoes.launcher.permission.UPDATE_COUNT',
  'com.majeur.launcher.permission.UPDATE_BADGE',
  'com.huawei.android.launcher.permission.CHANGE_BADGE',
  'com.huawei.android.launcher.permission.READ_SETTINGS',
  'com.huawei.android.launcher.permission.WRITE_SETTINGS',
  'com.oppo.launcher.permission.READ_SETTINGS',
  'com.oppo.launcher.permission.WRITE_SETTINGS',
  'me.everything.badger.permission.BADGE_COUNT_READ',
  'me.everything.badger.permission.BADGE_COUNT_WRITE',
];

const BG_DARK = '#0d0d10';

const font = (weight: string) => `node_modules/@expo-google-fonts/inter/${weight}/Inter_${weight}.ttf`;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: IS_PROD ? 'Hangman Online' : 'Hangman Dev',
  slug: 'hangman-online',
  version: VERSION.versionName,
  orientation: 'portrait',
  scheme: IS_PROD ? 'hangmanonline' : 'hangmanonline-dev',
  userInterfaceStyle: 'automatic',
  icon: './assets/images/icon.png',
  backgroundColor: BG_DARK,
  android: {
    package: IS_PROD ? 'in.hangmanonline.app' : 'in.hangmanonline.app.dev',
    versionCode: VERSION.versionCode,
    googleServicesFile: GOOGLE_SERVICES_FILE,
    // All icon images are rendered from the logo geometry by scripts/generate-icons.mjs.
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      // Android 13+ "themed icons": the launcher tints this white mark to the wallpaper palette.
      monochromeImage: './assets/images/monochrome-icon.png',
      backgroundColor: BG_DARK,
    },
    // Off: with it on (android:enableOnBackInvokedCallback), system back on Android 13 never reached JS
    // navigation and closed the app from any screen (How to play, the game's leave prompt). Android 17
    // was fine. Revisit when React Native/Expo handle API 33; test back on an Android 13 device first.
    predictiveBackGestureEnabled: false,
    ...(IS_PROD && {
      blockedPermissions: BLOCKED_PERMISSIONS,
      // Android App Links: duel invites (https://hangmanonline.in/duel/CODE) open the app when installed,
      // verified by Frontend/public/.well-known/assetlinks.json (lists the signing certificates). Expo Router
      // maps the path to src/app/duel/[code].tsx. Prod only: the dev variant uses its own scheme
      // (hangmanonline-dev://duel/CODE) and shouldn't claim the production domain.
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [{ scheme: 'https', host: 'hangmanonline.in', pathPrefix: '/duel/' }],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    }),
  },
  ios: {
    bundleIdentifier: IS_PROD ? 'in.hangmanonline.app' : 'in.hangmanonline.app.dev',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: BG_DARK,
        image: './assets/images/splash-icon.png',
        imageWidth: 120,
      },
    ],
    [
      // Fonts are embedded natively at build time: no runtime loading, no flash of fallback text.
      // On Android, Inter is one family, so `fontWeight` picks the face.
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'Inter',
              fontDefinitions: [
                { path: font('400Regular'), weight: 400 },
                { path: font('500Medium'), weight: 500 },
                { path: font('600SemiBold'), weight: 600 },
                { path: font('700Bold'), weight: 700 },
              ],
            },
            {
              fontFamily: 'Bebas Neue',
              fontDefinitions: [
                {
                  path: 'node_modules/@expo-google-fonts/bebas-neue/400Regular/BebasNeue_400Regular.ttf',
                  weight: 400,
                },
              ],
            },
          ],
        },
      },
    ],
    'expo-sqlite',
    [
      // Local notifications only (the opt-in daily reminder). Icon: white mark on transparent,
      // generated by scripts/generate-icons.mjs.
      'expo-notifications',
      { icon: './assets/images/notification-icon.png', color: '#f29216' },
    ],
    // Native dialogs/time picker in the app's accent (PALETTES.light/dark.accent in @hangman/shared).
    ['./plugins/with-android-accent', { light: '#d46f00', dark: '#f29216' }],
    '@react-native-firebase/app',
    '@react-native-firebase/auth',
    // Release builds signed with the upload key from mobile/keystore.properties (docs/RELEASE.md).
    './plugins/with-release-signing',
    [
      'expo-build-properties',
      {
        android: {
          // React Native Firebase 27 uses Firebase BoM 35, whose libraries carry Kotlin 2.4 metadata; RN 0.88
          // defaults to Kotlin 2.2, which can't read it. Must be a version Expo publishes its Kotlin compiler plugins
          // for (io.github.expo:expo-modules-v2-compiler-plugin, pika-compiler). Revisit (likely remove) on the next Expo SDK upgrade.
          kotlinVersion: '2.4.20',
          // R8 + resource shrinking for release builds (smaller download). Library keep rules ship as
          // consumer ProGuard files; verify a release build (sign-in, a full game) after adding native deps.
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    variant: VARIANT,
    apiUrl: API_URL,
    googleWebClientId: GOOGLE_WEB_CLIENT_ID,
  },
});
