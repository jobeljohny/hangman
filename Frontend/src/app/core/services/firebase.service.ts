import { Injectable } from '@angular/core';
import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { environment } from '../../../environments/environment';

/**
 * Owns the Firebase app/auth singletons. Deliberately has no Angular deps so the
 * HTTP interceptor can use it without a circular HttpClient <-> AuthService dependency.
 */
@Injectable({ providedIn: 'root' })
export class FirebaseService {
  readonly app: FirebaseApp = initializeApp(environment.firebase);
  readonly auth: Auth = getAuth(this.app);

  /** Resolves with a fresh ID token once Firebase has restored any persisted session. */
  async getIdToken(): Promise<string | null> {
    await this.auth.authStateReady();
    return this.auth.currentUser ? this.auth.currentUser.getIdToken() : null;
  }
}
