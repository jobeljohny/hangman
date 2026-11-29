import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Brand mark: a gallows. Inline SVG so it follows the theme colours. */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.with-text]': 'showText()' },
  template: `
    <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
      <path d="M6 36h22M12 36V5h18v6" />
      <circle cx="30" cy="16" r="4" />
    </svg>
    @if (showText()) {
      <span class="word">HANGMAN</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      color: var(--accent);
    }
    svg {
      width: 30px;
      height: 30px;
    }
    .word {
      font-family: var(--font-display);
      font-size: 1.7rem;
      letter-spacing: 0.1em;
      color: var(--text);
      line-height: 1;
    }
  `,
})
export class LogoComponent {
  readonly showText = input(true);
}
