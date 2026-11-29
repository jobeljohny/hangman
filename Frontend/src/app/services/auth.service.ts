import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { GoogleAuthProvider, User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { BehaviorSubject, Observable, combineLatest, filter, firstValueFrom, map, take } from 'rxjs';
import { Profile } from '../Models/profile.model';
import { ApiService } from './api.service';
import { FirebaseService } from './firebase.service';
import { ToasterService } from './toaster.service';
import { UserStoreService } from './user-store.service';

export class UsernameTakenError extends Error {}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly userSubject = new BehaviorSubject<User | null>(null);
  private readonly profileSubject = new BehaviorSubject<Profile | null>(null);
  private readonly readySubject = new BehaviorSubject<boolean>(false);
  private readonly needsUsernameSubject = new BehaviorSubject<boolean>(false);

  /** Firebase user (may not have a profile yet). */
  readonly user$ = this.userSubject.asObservable();
  /** D1 profile; null for guests and users who haven't chosen a username. */
  readonly profile$ = this.profileSubject.asObservable();
  /** Emits once the initial session restore + profile lookup has finished. */
  readonly authReady$: Observable<true> = this.readySubject.pipe(
    filter((ready): ready is true => ready),
    take(1),
  );
  /** True while a signed-in user still has to pick a username. */
  readonly needsUsername$ = this.needsUsernameSubject.asObservable();
  /**
   * Emits once a game may start: either a guest (not signed in) or a signed-in
   * user with a username. Signed-in users without a username must finish onboarding first.
   */
  readonly readyToPlay$: Observable<true> = combineLatest([this.readySubject, this.userSubject, this.profileSubject]).pipe(
    filter(([ready, user, profile]) => ready && (!user || !!profile)),
    map((): true => true),
    take(1),
  );

  constructor(
    private firebase: FirebaseService,
    private api: ApiService,
    private zone: NgZone,
    private router: Router,
    private toaster: ToasterService,
    private userStore: UserStoreService,
  ) {
    onAuthStateChanged(this.firebase.auth, (user) => this.zone.run(() => this.onAuthChange(user)));
  }

  // ---- synchronous accessors (used by templates and guards) ---------------
  get currentUser(): User | null {
    return this.userSubject.value;
  }
  get profile(): Profile | null {
    return this.profileSubject.value;
  }
  /** Signed in AND has a completed profile: the only state in which games are saved. */
  get isLoggedIn(): boolean {
    return !!this.currentUser && !!this.profile;
  }
  get isSignedIn(): boolean {
    return !!this.currentUser;
  }
  get needsUsername(): boolean {
    return this.isSignedIn && !this.profile;
  }
  get username(): string {
    return this.profile?.username ?? '';
  }
  get role(): string {
    return this.profile?.role ?? '';
  }

  /** Splits the Google display name for pre-filling the onboarding form. */
  get suggestedNames(): { firstName: string; lastName: string } {
    const parts = (this.currentUser?.displayName ?? '').trim().split(/\s+/).filter(Boolean);
    return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') };
  }

  // ---- auth actions -------------------------------------------------------
  /** Google is the only sign-in method. First sign-in creates the Firebase account. */
  async loginWithGoogle() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(this.firebase.auth, provider);
  }

  async completeProfile(username: string, firstName: string, lastName: string) {
    try {
      const profile = await firstValueFrom(this.api.createProfile({ username, firstName, lastName }));
      this.setProfile(profile);
      this.toaster.profileSaved(profile.username);
      return profile;
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 409 && err.error?.error === 'PROFILE_EXISTS') {
        await this.loadProfile(this.currentUser!);
        return this.profile!;
      }
      if (err instanceof HttpErrorResponse && err.status === 409) throw new UsernameTakenError('TAKEN');
      throw err;
    }
  }

  async logout() {
    await signOut(this.firebase.auth);
    this.toaster.signedOut();
    const url = this.router.url;
    if (url.startsWith('/stats') || url.startsWith('/admin')) this.router.navigate(['/']);
  }

  async getIdToken(): Promise<string | null> {
    return this.firebase.getIdToken();
  }

  // ---- internals ----------------------------------------------------------
  private async onAuthChange(user: User | null) {
    this.userSubject.next(user);
    if (!user) {
      this.setProfile(null);
      this.needsUsernameSubject.next(false);
      this.readySubject.next(true);
      return;
    }
    await this.loadProfile(user);
    this.readySubject.next(true);
  }

  private async loadProfile(user: User) {
    try {
      const profile = await firstValueFrom(this.api.getMe());
      if (this.currentUser?.uid !== user.uid) return; // signed out / switched meanwhile
      this.setProfile(profile);
    } catch (err) {
      if (this.currentUser?.uid !== user.uid || this.profile) return; // stale response
      if (err instanceof HttpErrorResponse && err.status === 404) {
        // First sign-in: prompt for a username immediately.
        this.setProfile(null);
        this.needsUsernameSubject.next(true);
      } else {
        this.toaster.gameError();
      }
    }
  }

  private setProfile(profile: Profile | null) {
    this.profileSubject.next(profile);
    if (profile) this.needsUsernameSubject.next(false);
    this.userStore.setUserName(profile?.username ?? '');
    this.userStore.setRole(profile?.role ?? '');
  }
}
