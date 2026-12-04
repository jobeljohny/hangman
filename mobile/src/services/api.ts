import { createApiClient } from '@hangman/shared';

import { ENV } from '@/config/env';
import { currentIdToken } from '@/services/firebase-auth';

/**
 * The app's single API client (typed endpoints from @hangman/shared). Signed-in requests carry the
 * Firebase ID token, exactly like the web app's token interceptor; guests send none.
 */
export const api = createApiClient({ baseUrl: ENV.apiUrl, getToken: currentIdToken });
