import { LucideKeyboard } from '@lucide/angular';
import { Component, output } from '@angular/core';

@Component({
    selector: 'app-keyboard-toggle',
    imports: [LucideKeyboard],
    template: `
    <div class="keyboard-toggle" (click)="toggleKeyboard()">
      <svg lucideKeyboard></svg>
    </div>
  `,
    styles: [
        `
      @use '../../Styles/palette' as *;
      .keyboard-toggle {
        position: absolute;
        border: 2px solid $theme-foreground;
        width: 55px;
        height: 55px;
        border-radius: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        bottom: 16px;
        left: 16px;
        svg {
          width: 30px;
          height: 30px;
          color: $theme-foreground;
        }
        &:hover {
          cursor: pointer;
          filter: invert(0.9);
        }
      }
    `,
        `
      @media only screen and (max-width: 576px) {
        .keyboard-toggle {
          display: none;
        }
      }
    `,
    ],
})
export class KeyboardToggleComponent {
  readonly toggle = output<boolean>();
  private readonly localStorageKey = 'keyboardToggleState';
  private isKeyboardVisible = localStorage.getItem(this.localStorageKey) === 'true';

  toggleKeyboard() {
    this.isKeyboardVisible = !this.isKeyboardVisible;
    localStorage.setItem(this.localStorageKey, String(this.isKeyboardVisible));
    this.toggle.emit(this.isKeyboardVisible);
  }
}
