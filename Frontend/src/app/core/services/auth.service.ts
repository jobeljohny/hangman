import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import type { User } from 'firebase/auth';
import { Observable, filter, firstValueFrom, take } from 'rxjs';
import { Profile } from '../models/profile.model';
import { ApiService } from './api.service';
import { FirebaseService } from './firebase.service';
import { NotificationService } from './notification.service';

export class UsernameTakenError extends Error {}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private firebase = inject(FirebaseService);
  private api = inject(ApiService);
  private router = inject(Router);
  private notify = inject(NotificationService);

  private readonly _user = signal<User | null>(null);
  private readonly _profile = signal<Profile | null>(null);
  private readonly _ready = signal(false);
  private readonly _needsUsername = signal(false);

  /** Firebase user (may not have a profile yet). */
  readonly user = this._user.asReadonly();
  /** D1 profile; null for guests and users who haven't chosen a username. */
  readonly profile = this._profile.asReadonly();
  /** True while a signed-in user still has to pick a username. */
  readonly needsUsername = this._needsUsername.asReadonly();

  /** Signed in AND has a completed profile: the only state in which games are saved. */
  readonly isLoggedIn = computed(() => !!this._user() && !!this._profile());
  /** Signed in with Firebase (profile may still be pending). */
  readonly isSignedIn = computed(() => !!this._user());
  readonly username = computed(() => this._profile()?.username ?? '');
  readonly role = computed(() => this._profile()?.role ?? '');
  /** Splits the Google display name for pre-filling the onboarding form. */
  readonly suggestedNames = computed(() => {
    const parts = (this._user()?.displayName ?? '').trim().split(/\s+/).filter(Boolean);
    return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') };
  });

  /**
   * A game may start: either a guest (not signed in) or a signed-in user with a
   * username. Signed-in users without a username must finish onboarding first.
   */
  private readonly readyToPlay = computed(() => this._ready() && (!this._user() || !!this._profile()));

  /** Emits once the initial session restore + profile lookup has finished. */
  readonly authReady$: Observable<true> = toObservable(this._ready).pipe(
    filter((ready): ready is true => ready),
    take(1),
  );
  readonly readyToPlay$: Observable<true> = toObservable(this.readyToPlay).pipe(
    filter((ready): ready is true => ready),
    take(1),
  );

  constructor() {
    // Prerendering has no session to restore: render the signed-out shell and let the browser take over.
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    void this.firebase.onAuthStateChanged((user) => void this.onAuthChange(user));
  }

  // ---- auth actions -------------------------------------------------------
  /** Google is the only sign-in method. First sign-in creates the Firebase account. */
  async loginWithGoogle() {
    await this.firebase.signInWithGoogle();
  }

  async completeProfile(username: string, firstName: string, lastName: string) {
    try {
      const profile = await firstValueFrom(this.api.createProfile({ username, firstName, lastName }));
      this.setProfile(profile);
      this.notify.profileSaved(profile.username);
      return profile;
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 409 && err.error?.error === 'PROFILE_EXISTS') {
        await this.loadProfile(this._user()!);
        return this._profile()!;
      }
      if (err instanceof HttpErrorResponse && err.status === 409) throw new UsernameTakenError('TAKEN');
      throw err;
    }
  }

  /**
   * Permanently deletes the account: re-authenticates (Firebase requires a recent login), erases the
   * profile and stats on the server, then removes the Firebase identity.
   */
  async deleteAccount() {
    await this.firebase.reauthenticate();
    await firstValueFrom(this.api.deleteMe());
    await this.firebase.deleteCurrentUser();
    this.setProfile(null);
    this.notify.accountDeleted();
    const url = this.router.url;
    if (url.startsWith('/stats') || url.startsWith('/admin')) this.router.navigate(['/']);
  }

  async logout() {
    await this.firebase.signOut();
    this.notify.signedOut();
    const url = this.router.url;
    if (url.startsWith('/stats') || url.startsWith('/admin')) this.router.navigate(['/']);
  }

  // ---- internals ----------------------------------------------------------
  private async onAuthChange(user: User | null) {
    this._user.set(user);
    if (!user) {
      this.setProfile(null);
      this._needsUsername.set(false);
      this._ready.set(true);
      return;
    }
    await this.loadProfile(user);
    this._ready.set(true);
  }

  private async loadProfile(user: User) {
    try {
      const profile = await firstValueFrom(this.api.getMe());
      if (this._user()?.uid !== user.uid) return; // signed out / switched meanwhile
      this.setProfile(profile);
    } catch (err) {
      if (this._user()?.uid !== user.uid || this._profile()) return; // stale response
      if (err instanceof HttpErrorResponse && err.status === 404) {
        // First sign-in: prompt for a username immediately.
        this.setProfile(null);
        this._needsUsername.set(true);
      } else {
        this.notify.gameError();
      }
    }
  }

  private setProfile(profile: Profile | null) {
    this._profile.set(profile);
    if (profile) this._needsUsername.set(false);
  }
}
