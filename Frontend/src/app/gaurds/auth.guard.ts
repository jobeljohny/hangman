import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthDialogService } from '../services/auth-dialog.service';
import { AuthService } from '../services/auth.service';
import { ToasterService } from '../services/toaster.service';

/** Requires a signed-in Firebase user with a completed profile. Waits for session restore on reload. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const dialogs = inject(AuthDialogService);
  const toaster = inject(ToasterService);
  const router = inject(Router);
  return auth.authReady$.pipe(
    map(() => {
      if (auth.isLoggedIn()) return true;
      if (auth.isSignedIn()) {
        toaster.chooseUsernameFirst();
        dialogs.openOnboarding();
      } else {
        toaster.signInToViewStats();
        dialogs.openLogin();
      }
      // In-app click: stay on the current page with the dialog open. Direct load: go home.
      return router.navigated ? false : router.createUrlTree(['/']);
    }),
  );
};
