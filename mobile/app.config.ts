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

const BG_DARK = '#0d0d10';

const font = (weight: string) => `node_modules/@expo-google-fonts/inter/${weight}/Inter_${weight}.ttf`;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: IS_PROD ? 'Hangman Online' : 'Hangman Dev',
  slug: 'hangman-online',
  version: '0.1.0',
  orientation: 'portrait',
  scheme: IS_PROD ? 'hangmanonline' : 'hangmanonline-dev',
  userInterfaceStyle: 'automatic',
  icon: './assets/images/icon.png',
  backgroundColor: BG_DARK,
  android: {
    package: IS_PROD ? 'in.hangmanonline.app' : 'in.hangmanonline.app.dev',
    versionCode: 1,
    googleServicesFile: GOOGLE_SERVICES_FILE,
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: BG_DARK,
    },
    predictiveBackGestureEnabled: false,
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
        imageWidth: 160,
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
    '@react-native-firebase/app',
    '@react-native-firebase/auth',
    [
      'expo-build-properties',
      {
        android: {
          // React Native Firebase 27 uses Firebase BoM 35, whose libraries carry Kotlin 2.4 metadata; RN 0.88
          // defaults to Kotlin 2.2, which can't read it. Must be a version Expo publishes its Kotlin compiler plugins
          // for (io.github.expo:expo-modules-v2-compiler-plugin, pika-compiler). Revisit (likely remove) on the next Expo SDK upgrade.
          kotlinVersion: '2.4.20',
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
