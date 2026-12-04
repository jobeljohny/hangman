import { createApiClient } from '@hangman/shared';

import { ENV } from '@/config/env';

/**
 * The app's single API client (typed endpoints from @hangman/shared).
 * P2 adds `getToken` (Firebase ID token) so signed-in requests are authenticated.
 */
export const api = createApiClient({ baseUrl: ENV.apiUrl });
