import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface LegalSection {
  readonly id: string;
  readonly title: string;
  /** Plain paragraphs. Contact placeholders like {email} are not interpolated: pass final text. */
  readonly paragraphs?: readonly string[];
  readonly items?: readonly string[];
  /** Paragraphs shown after the bullet list. */
  readonly after?: readonly string[];
  /** Optional call-to-action button shown at the end of the section. */
  readonly cta?: { readonly label: string; readonly route: string };
}

/** Shared shell for long-form legal documents (privacy policy, terms of service). */
@Component({
  selector: 'app-legal-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page legal">
      <h1 class="page-title">{{ title() }}</h1>
      <p class="meta">Last updated: {{ updated() }}</p>
      <p class="intro">{{ intro() }}</p>

      <ng-content />

      <nav class="toc" aria-label="Contents">
        @for (s of sections(); track s.id) {
          <a class="toc-link" [routerLink]="[]" [fragment]="s.id">
            <span class="num">{{ $index + 1 }}</span>
            <span class="label">{{ s.title }}</span>
          </a>
        }
      </nav>

      @for (s of sections(); track s.id) {
        <section [id]="s.id" class="section">
          <h2>{{ $index + 1 }}. {{ s.title }}</h2>
          @for (p of s.paragraphs ?? []; track $index) {
            <p>{{ p }}</p>
          }
          @if (s.items?.length) {
            <ul>
              @for (i of s.items; track $index) {
                <li>{{ i }}</li>
              }
            </ul>
          }
          @for (p of s.after ?? []; track $index) {
            <p>{{ p }}</p>
          }
          @if (s.cta; as cta) {
            <a class="btn btn--secondary btn--sm cta" [routerLink]="cta.route">{{ cta.label }}</a>
          }
        </section>
      }

      <p class="other">
        <a routerLink="/">Home</a> ·
        <a [routerLink]="otherRoute()">{{ otherLabel() }}</a>
      </p>
    </div>
  `,
  styles: `
    @use 'breakpoints' as bp;

    .legal {
      max-width: 760px;
    }

    .meta {
      margin: calc(var(--space-3) * -1) 0 var(--space-4);
      font-size: 0.9rem;
      color: var(--text-muted);
    }

    .intro {
      margin-bottom: var(--space-5);
      font-size: 1.05rem;
      color: var(--text-muted);
    }

    // Contents: compact chips, no underlines.
    .toc {
      display: grid;
      gap: var(--space-2);
      margin-bottom: var(--space-6);

      @include bp.up(md) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    .toc-link {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: var(--surface);
      color: var(--text-muted);
      font-size: 0.92rem;
      text-decoration: none;
      transition:
        border-color var(--duration),
        color var(--duration),
        transform var(--duration) var(--ease-out);

      .num {
        display: inline-grid;
        flex: none;
        place-items: center;
        width: 1.5rem;
        height: 1.5rem;
        border-radius: 8px;
        background: var(--accent-soft);
        color: var(--accent);
        font-size: 0.72rem;
        font-weight: 700;
      }

      &:hover,
      &:focus-visible {
        border-color: var(--accent);
        color: var(--text);
        transform: translateY(-1px);
      }
    }

    .section {
      margin-bottom: var(--space-5);
      scroll-margin-top: calc(var(--header-height) + var(--space-3));

      h2 {
        margin-bottom: var(--space-3);
        font-size: 1.6rem;
      }

      p,
      li {
        color: var(--text-muted);
        overflow-wrap: anywhere;
      }

      p + p,
      ul + p {
        margin-top: var(--space-3);
      }

      ul {
        margin: var(--space-2) 0 0;
        padding-left: 1.25rem;
      }

      li {
        padding: 2px 0;
      }
    }

    .cta {
      margin-top: var(--space-3);
    }

    .other {
      margin-top: var(--space-6);
      color: var(--text-muted);
    }
  `,
})
export class LegalPageComponent {
  readonly title = input.required<string>();
  readonly updated = input.required<string>();
  readonly intro = input.required<string>();
  readonly sections = input.required<readonly LegalSection[]>();
  readonly otherRoute = input.required<string>();
  readonly otherLabel = input.required<string>();
}
