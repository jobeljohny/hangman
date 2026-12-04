import { NativeModule, requireNativeModule } from 'expo';

import type { GoogleCredentialResult } from './GoogleCredential.types';

declare class GoogleCredentialModule extends NativeModule {
  /** Shows Google's account picker. `serverClientId` = the Firebase project's web OAuth client id. */
  signInAsync(serverClientId: string): Promise<GoogleCredentialResult>;
  /** Forgets the selected account so the next sign-in shows the picker. */
  signOutAsync(): Promise<void>;
}

export default requireNativeModule<GoogleCredentialModule>('GoogleCredential');
