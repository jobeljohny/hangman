import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './components/header/header.component';
import { AuthDialogService } from './services/auth-dialog.service';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeaderComponent, RouterOutlet],
})
export class AppComponent {
  constructor() {
    const auth = inject(AuthService);
    const dialogs = inject(AuthDialogService);
    // Any signed-in account without a username (e.g. first Google sign-in) must pick one.
    effect(() => (auth.needsUsername() ? dialogs.openOnboarding() : dialogs.closeOnboarding()));
  }
}
