import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Brand mark: a grey gallows with the orange figure hanging from it, plus the two-tone wordmark.
 * Inline SVG so it follows the theme colours. Paths match mobile/src/components/logo.tsx and the icons
 * rendered by mobile/scripts/generate-icons.mjs.
 */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.with-text]': 'showText()' },
  template: `
    <svg viewBox="4 0 56 64" fill="none" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path class="frame" d="M9.9 60.2H41.1M18.4 60.2V3.8H46.6V12" />
      <g class="figure">
        <circle cx="46.6" cy="18.8" r="6.9" />
        <path d="M46.3 25.7L45.1 44.7M37.2 36.7L45.8 30.9L53.9 37.6M37.3 54.6L45.1 44.7L51.9 55.5" />
      </g>
    </svg>
    @if (showText()) {
      <span class="word">HANG<span class="accent">MAN</span></span>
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
      height: 34px;
    }
    .frame {
      stroke: var(--text-faint);
    }
    .figure {
      stroke: currentColor;
      filter: drop-shadow(0 0 2px color-mix(in srgb, currentColor 50%, transparent));
    }
    .word {
      font-family: var(--font-display);
      font-size: 1.7rem;
      letter-spacing: 0.1em;
      color: var(--text);
      line-height: 1;
    }
    .accent {
      color: var(--accent);
    }
  `,
})
export class LogoComponent {
  readonly showText = input(true);
}
