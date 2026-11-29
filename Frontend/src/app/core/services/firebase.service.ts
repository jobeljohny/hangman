import { Injectable } from '@angular/core';
import type { Auth, User } from 'firebase/auth';
import { environment } from '../../../environments/environment';

type AuthSdk = typeof import('firebase/auth');

interface Loaded {
  readonly auth: Auth;
  readonly sdk: AuthSdk;
}

/**
 * Owns the Firebase app/auth singletons. Deliberately has no Angular deps so the
 * HTTP interceptor can use it without a circular HttpClient <-> AuthService dependency.
 *
 * The SDK is loaded lazily (its own chunk) so it never blocks first paint or hydration.
 */
@Injectable({ providedIn: 'root' })
export class FirebaseService {
  private loading?: Promise<Loaded>;
  /** Set once the SDK has loaded, so user-gesture actions (popups) can run synchronously. */
  private loaded?: Loaded;

  private load(): Promise<Loaded> {
    return (this.loading ??= Promise.all([import('firebase/app'), import('firebase/auth')]).then(([app, sdk]) => {
      this.loaded = { auth: sdk.getAuth(app.initializeApp(environment.firebase)), sdk };
      return this.loaded;
    }));
  }

  /** Resolves with a fresh ID token once Firebase has restored any persisted session. */
  async getIdToken(): Promise<string | null> {
    const { auth } = await this.load();
    await auth.authStateReady();
    return auth.currentUser ? auth.currentUser.getIdToken() : null;
  }

  async onAuthStateChanged(callback: (user: User | null) => void): Promise<void> {
    const { auth, sdk } = await this.load();
    sdk.onAuthStateChanged(auth, callback);
  }

  async signInWithGoogle(): Promise<void> {
    // Call signInWithPopup synchronously when possible: Safari blocks popups opened after an await.
    const { auth, sdk } = this.loaded ?? (await this.load());
    const provider = new sdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await sdk.signInWithPopup(auth, provider);
  }

  async signOut(): Promise<void> {
    const { auth, sdk } = await this.load();
    await sdk.signOut(auth);
  }
}
