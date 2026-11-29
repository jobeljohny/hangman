import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  readonly isDarkMode = signal(true);

  toggleMode() {
    this.setDark(!this.isDarkMode());
    localStorage.setItem('isDarkMode', String(this.isDarkMode()));
  }

  setMode(darkmode: string) {
    this.setDark(darkmode === 'true');
  }

  private setDark(dark: boolean) {
    this.isDarkMode.set(dark);
    document.body.className = dark ? 'dark' : 'light';
  }
}
