import { HttpContextToken } from '@angular/common/http';

/** Send without the Firebase ID token even when signed in. */
export const SKIP_AUTH = new HttpContextToken<boolean>(() => false);
