import Constants from 'expo-constants';

interface Extra {
  variant: 'dev' | 'prod';
  apiUrl: string;
}

// Set in app.config.ts (`extra`), baked into the build.
const extra = Constants.expoConfig?.extra as Extra | undefined;

export const ENV = {
  variant: extra?.variant ?? 'dev',
  /** Absolute, ends with `/api/`. */
  apiUrl: extra?.apiUrl ?? 'http://10.0.2.2:8787/api/',
} as const;

export const IS_DEV_VARIANT = ENV.variant === 'dev';
