import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SITE } from '../../core/config/site.config';

/**
 * "Get it on Google Play" store badge linking to the Android app. Follows the standard badge look
 * (black in both themes, grey hairline, Play logo + two-line label). The logo lives in
 * public/google-play.svg so it keeps Google's brand colours. Projected content becomes a quiet
 * caption beside the badge; it sits centred on phones and left-aligned from the md breakpoint.
 */
@Component({
  selector: 'app-play-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="badge" [href]="url" target="_blank" rel="noopener noreferrer" aria-label="Get it on Google Play">
      <img src="/google-play.svg" alt="" width="24" height="27" decoding="async" />
      <span class="label" aria-hidden="true">
        <small>Get it on</small>
        <strong>Google Play</strong>
      </span>
    </a>
    <p class="caption"><ng-content /></p>
  `,
  styles: `
    @use 'breakpoints' as bp;

    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-3);
      margin-top: var(--space-2);

      @include bp.up(md) {
        justify-content: flex-start;
      }
    }
    .caption {
      font-size: 0.8rem;
      line-height: 1.35;
      color: var(--text-faint);
      text-align: left;

      &:empty {
        display: none;
      }
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      height: 52px;
      padding: 0 20px 0 14px;
      border: 1px solid rgb(38, 38, 38);
      border-radius: 10px;
      background: #000;
      color: #fff;
      text-decoration: none;
      box-shadow: 0 10px 24px -16px rgba(0, 0, 0, 0.7);
      transition:
        transform var(--duration) var(--ease-out),
        border-color var(--duration),
        box-shadow var(--duration);
    }
    .badge:hover,
    .badge:focus-visible {
      transform: translateY(-2px);
      border-color: rgb(69, 69, 69);
      box-shadow: 0 14px 28px -14px rgba(0, 0, 0, 0.8);
    }
    .badge:active {
      transform: translateY(0) scale(0.98);
    }
    img {
      flex: none;
      width: 24px;
      height: auto;
    }
    .label {
      display: flex;
      flex-direction: column;
      font-family: var(--font-body);
      line-height: 1;
      text-align: left;
    }
    small {
      font-size: 0.62rem;
      font-weight: 500;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.85;
    }
    strong {
      margin-top: 3px;
      font-size: 1rem;
      font-weight: 500;
      letter-spacing: -0.01em;
    }
  `,
})
export class PlayBadgeComponent {
  protected readonly url = SITE.playStoreUrl;
}
