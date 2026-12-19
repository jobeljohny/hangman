import { LucideDynamicIcon } from '@lucide/angular';
import { Lock, X } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, afterNextRender, computed, input, output } from '@angular/core';
import { TIERS } from '../tiers';

const ICONS = iconSet({ Lock, X });

@Component({
  selector: 'app-tiers-list',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tiers">
      <header>
        @if (closable()) {
          <button type="button" class="close" aria-label="Close" (click)="closed.emit()"><svg [lucideIcon]="icons.X"></svg></button>
        }
        <h2>Titles</h2>
        <p class="sub">
          {{ reachedCount() }} of {{ tiers.length }} unlocked &middot; earned by total rounds won
        </p>
        <div class="overall" aria-hidden="true">
          <span [style.width.%]="(100 * reachedCount()) / tiers.length"></span>
        </div>
      </header>

      <ol>
        @for (t of tiers; track t.name) {
          <li [class.reached]="roundsWon() >= t.min" [class.current]="t === current()" [attr.data-current]="t === current()">
            <span class="badge">
              @if (roundsWon() >= t.min) {
                <svg [lucideIcon]="t.icon"></svg>
              } @else {
                <svg [lucideIcon]="icons.Lock"></svg>
              }
            </span>
            <span class="text">
              <span class="name">
                {{ t.name }}
                @if (t === current()) {<em>You are here</em>}
              </span>
              <span class="joke">{{ t.joke }}</span>
            </span>
            <span class="req">{{ t.min.toLocaleString() }}<small>wins</small></span>
          </li>
        }
      </ol>
    </div>
  `,
  styles: `
    .tiers {
      display: flex;
      flex-direction: column;
      width: 100%;
    }
    header {
      position: relative;
      padding: var(--space-5) var(--space-5) var(--space-4);
      text-align: center;
      background: linear-gradient(180deg, var(--accent-soft), transparent);
    }
    h2 {
      font-size: 2.2rem;
    }
    .sub {
      margin: var(--space-1) 0 var(--space-3);
      color: var(--text-muted);
      font-size: 0.82rem;
    }
    .close {
      position: absolute;
      top: var(--space-3);
      right: var(--space-3);
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;
    }
    .close:hover {
      background: var(--surface-sunken);
      color: var(--text);
    }
    .close svg {
      width: 18px;
      height: 18px;
    }
    .overall {
      height: 6px;
      border-radius: 99px;
      background: var(--surface-sunken);
      overflow: hidden;
    }
    .overall span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--accent);
    }
    ol {
      position: relative;
      margin: 0;
      padding: var(--space-2) var(--space-5) var(--space-5);
      list-style: none;
      max-height: var(--tiers-max-height, 55vh);
      overflow-x: hidden;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
    li {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      opacity: 0.6;
    }
    li.reached {
      opacity: 1;
      background: var(--surface-sunken);
    }
    li.current {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .badge {
      display: grid;
      flex-shrink: 0;
      place-items: center;
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: var(--surface-sunken);
      color: var(--text-muted);
    }
    li.reached .badge {
      background: var(--accent);
      color: var(--on-accent);
    }
    .badge svg {
      width: 22px;
      height: 22px;
    }
    .text {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
    }
    .name {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-weight: 700;
    }
    .name em {
      padding: 1px var(--space-2);
      border-radius: var(--radius-pill);
      background: var(--accent);
      color: var(--on-accent);
      font-size: 0.62rem;
      font-style: normal;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    @media (max-width: 767px) {
      .name em {
        padding: 0 6px;
        font-size: 0.5rem;
        letter-spacing: 0.04em;
      }
    }
    .joke {
      font-size: 0.8rem;
      color: var(--text-muted);
    }
    .req {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-family: var(--font-display);
      font-size: 1.15rem;
      line-height: 1.1;
      margin-right: var(--space-2);
    }
    .req small {
      font-family: inherit;
      font-size: 0.6rem;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--text-muted);
    }
  `,
})
export class TiersListComponent {
  protected readonly icons = ICONS;
  readonly roundsWon = input.required<number>();
  /** Shows a close button (dialog usage). */
  readonly closable = input(false);
  readonly closed = output<void>();

  protected readonly tiers = TIERS;
  protected readonly current = computed(() => [...TIERS].reverse().find((t) => this.roundsWon() >= t.min));
  protected readonly reachedCount = computed(() => TIERS.filter((t) => this.roundsWon() >= t.min).length);

  constructor() {
    afterNextRender(() =>
      document.querySelector('app-tiers-list [data-current="true"]')?.scrollIntoView({ block: 'center' }),
    );
  }
}
