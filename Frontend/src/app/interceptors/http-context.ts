import { HttpContext, HttpContextToken } from '@angular/common/http';

/** Background requests that must not toggle the global spinner (gameplay, live checks). */
export const SKIP_SPINNER = new HttpContextToken<boolean>(() => false);
/** Send without the Firebase ID token even when signed in. */
export const SKIP_AUTH = new HttpContextToken<boolean>(() => false);

export const quiet = (ctx = new HttpContext()) => ctx.set(SKIP_SPINNER, true);
