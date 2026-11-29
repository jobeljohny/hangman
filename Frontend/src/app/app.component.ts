import { Component, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { AuthDialogService } from './services/auth-dialog.service';
import { AuthService } from './services/auth.service';
import { ThemeService } from './services/theme.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
})
export class AppComponent implements OnDestroy {
  title = 'hangman';
  private sub: Subscription;

  constructor(private theme: ThemeService, auth: AuthService, dialogs: AuthDialogService) {
    // Any signed-in account without a username (e.g. first Google sign-in) must pick one.
    this.sub = auth.needsUsername$.subscribe((needed) => (needed ? dialogs.openOnboarding() : dialogs.closeOnboarding()));
  }
  get isDarkMode() {
    return this.theme.isDarkMode;
  }
  darkMode() {
    this.theme.toggleMode();
  }
  ngOnDestroy() {
    this.sub.unsubscribe();
  }
}
