export interface GoogleCredentialResult {
  /** Google ID token; exchange it for a Firebase session. */
  idToken: string;
  email: string;
  displayName: string | null;
}

/** `code` of the errors thrown by `signInAsync`. */
export type GoogleCredentialErrorCode = 'CANCELED' | 'NO_CREDENTIAL' | 'NO_ACTIVITY' | 'FAILED';
