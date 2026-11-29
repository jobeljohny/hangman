import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthDialogService } from '../../features/auth/auth-dialog.service';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';

/** Requires a signed-in Firebase user with a completed profile. Waits for session restore on reload. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const dialogs = inject(AuthDialogService);
  const notify = inject(NotificationService);
  const router = inject(Router);
  return auth.authReady$.pipe(
    map(() => {
      if (auth.isLoggedIn()) return true;
      if (auth.isSignedIn()) {
        notify.chooseUsernameFirst();
        dialogs.openOnboarding();
      } else {
        notify.signInToViewStats();
        dialogs.openLogin();
      }
      // In-app click: stay on the current page with the dialog open. Direct load: go home.
      return router.navigated ? false : router.createUrlTree(['/']);
    }),
  );
};
