import type { DialogRef } from '@angular/cdk/dialog';
import { Injectable, Injector, inject } from '@angular/core';

const DIALOG_OPTIONS = {
  panelClass: 'app-dialog-panel',
  backdropClass: 'app-dialog-backdrop',
} as const;

type Kind = 'login' | 'onboarding';

/**
 * Opens the auth dialogs. Kept separate from AuthService to avoid service <-> component import cycles.
 * The dialogs (and the CDK dialog + forms code they need) are lazy-loaded on first open.
 */
@Injectable({ providedIn: 'root' })
export class AuthDialogService {
  private readonly injector = inject(Injector);

  private readonly refs: Partial<Record<Kind, DialogRef<boolean>>> = {};
  /** Dialogs asked for whose code is still loading; closing before it arrives cancels the open. */
  private readonly pending = new Set<Kind>();

  openLogin() {
    this.open('login');
  }

  closeLogin() {
    this.close('login');
  }

  /** Cannot be dismissed: the user must save a username or sign out. */
  openOnboarding() {
    this.closeLogin();
    this.open('onboarding');
  }

  closeOnboarding() {
    this.close('onboarding');
  }

  private open(kind: Kind) {
    if (this.refs[kind] || this.pending.has(kind)) return;
    this.pending.add(kind);
    import('./auth-dialogs.lazy').then(({ Dialog, LoginDialogComponent, UsernameDialogComponent }) => {
      if (!this.pending.delete(kind)) return; // closed while loading
      const dialog = this.injector.get(Dialog);
      const ref =
        kind === 'login'
          ? dialog.open<boolean>(LoginDialogComponent, DIALOG_OPTIONS)
          : dialog.open<boolean>(UsernameDialogComponent, { ...DIALOG_OPTIONS, disableClose: true });
      this.refs[kind] = ref;
      ref.closed.subscribe(() => delete this.refs[kind]);
    });
  }

  private close(kind: Kind) {
    this.pending.delete(kind);
    this.refs[kind]?.close();
  }
}
