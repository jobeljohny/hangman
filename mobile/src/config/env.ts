import Constants from 'expo-constants';

interface Extra {
  variant: 'dev' | 'prod';
  apiUrl: string;
  googleWebClientId: string;
}

// Set in app.config.ts (`extra`), baked into the build.
const extra = Constants.expoConfig?.extra as Extra | undefined;

export const ENV = {
  variant: extra?.variant ?? 'dev',
  /** Absolute, ends with `/api/`. */
  apiUrl: extra?.apiUrl ?? 'http://10.0.2.2:8787/api/',
  /** Web OAuth client id from google-services*.json (the Google ID token's audience). */
  googleWebClientId: extra?.googleWebClientId ?? '',
} as const;

export const IS_DEV_VARIANT = ENV.variant === 'dev';
