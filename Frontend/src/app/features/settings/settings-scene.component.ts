import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Title-screen art for Settings: the home page's gallows and swinging stick figure. */
@Component({
  selector: 'app-settings-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 200 230" fill="none" stroke-linecap="round" stroke-width="6">
      <path class="frame" d="M20 215h110M50 215V20h100v28" />
      <g class="swing">
        <circle cx="150" cy="72" r="24" />
        <path d="M150 96v62M150 112l-30 24M150 112l30 24M150 158l-26 40M150 158l26 40" />
        <path d="M141 68l6 6m0-6l-6 6M153 68l6 6m0-6l-6 6" stroke-width="3" />
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }
    .frame {
      stroke: var(--text-faint);
    }
    .swing {
      stroke: var(--accent);
      transform-box: view-box;
      transform-origin: 150px 48px;
      animation: swing 4.2s ease-in-out infinite alternate;
    }
    @keyframes swing {
      from {
        transform: rotate(-4deg);
      }
      to {
        transform: rotate(4deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .swing {
        animation: none;
      }
    }
  `,
})
export class SettingsSceneComponent {}
