// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.

export const environment = {
  production: false,
  /** Cloudflare Worker API (`cd worker && npm run dev`). Must end with a slash. */
  API_URL: 'http://localhost:8787/api/',
  /** Firebase console -> Project settings -> Your apps -> Web app config. These values are public. */
  firebase: {
    apiKey: "AIzaSyDrsQSYZsP9cPgMrHAXge4mQ38TO5xYQGc",
    authDomain: "hangmanblitz.firebaseapp.com",
    projectId: "hangmanblitz",
    appId: "1:1075261768227:web:d5a1ff33b97926d4b1e796",
  },
};
