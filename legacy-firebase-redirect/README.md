# Legacy Firebase Hosting redirect

The game used to live at `hangmanblitz.web.app` / `hangmanblitz.firebaseapp.com`. It is now served by the
Cloudflare Worker at https://hangmanonline.in, and this config 301-redirects every old URL there.

Firebase Auth's reserved `/__/auth/*` paths are not affected by redirects, so Google sign-in (which uses
`hangmanblitz.firebaseapp.com` as its `authDomain`) keeps working. **Do not run `firebase hosting:disable`.**

```bash
cd legacy-firebase-redirect
npx firebase-tools login
npx firebase-tools deploy --only hosting
```
