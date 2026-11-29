import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { AuthDialogService } from './features/auth/auth-dialog.service';
import { HeaderComponent } from './layout/header/header.component';
import { ToastContainerComponent } from './shared/toast-container/toast-container.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeaderComponent, RouterOutlet, ToastContainerComponent],
  template: `
    <app-header />
    <main>
      <router-outlet />
    </main>
    <app-toast-container />
  `,
})
export class AppComponent {
  constructor() {
    const auth = inject(AuthService);
    const dialogs = inject(AuthDialogService);
    // Any signed-in account without a username (e.g. first Google sign-in) must pick one.
    effect(() => (auth.needsUsername() ? dialogs.openOnboarding() : dialogs.closeOnboarding()));
  }
}
