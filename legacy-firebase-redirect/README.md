# Legacy Firebase Hosting redirect

The game used to live at `hangmanblitz.web.app` / `hangmanblitz.firebaseapp.com`. It is now served by the
Cloudflare Worker at https://hangmanonline.in, and this config 301-redirects every old URL there.

The redirect regex skips every path starting with `/__/` (Firebase's reserved namespace: `/__/auth/*`,
`/__/firebase/init.json`, ...), so Google sign-in, which uses `hangmanblitz.firebaseapp.com` as its
`authDomain`, keeps working. **Do not run `firebase hosting:disable`.**

`/` has its own rule because the regex needs at least one character after the slash.

```bash
cd legacy-firebase-redirect
npx firebase-tools login
npx firebase-tools deploy --only hosting
```
