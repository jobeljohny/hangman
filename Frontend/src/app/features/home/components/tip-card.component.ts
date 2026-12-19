import { LucideDynamicIcon } from '@lucide/angular';
import { Lightbulb } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, effect, inject, signal, viewChild, ElementRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { TIPS } from '@hangman/shared';

const ICONS = iconSet({ Lightbulb });

/** Rotates through gameplay tips. */
@Component({
  selector: 'app-tip-card',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rule" aria-hidden="true">
      <svg [lucideIcon]="icons.Lightbulb"></svg>
    </div>
    <p #tipEl class="tip" aria-live="off">{{ tip() }}</p>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-3);
      width: 100%;
      max-width: 560px;
      min-height: 6rem;
      text-align: center;
    }
    .rule {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      width: 100%;
      color: var(--accent);

      &::before,
      &::after {
        content: '';
        flex: 1;
        height: 1px;
        background: linear-gradient(to right, transparent, var(--text-faint));
      }
      &::after {
        transform: scaleX(-1);
      }
    }
    svg {
      width: 18px;
      height: 18px;
      filter: drop-shadow(0 0 8px var(--accent));
    }
    .tip {
      text-wrap: balance;
      font-size: 0.8rem;
      font-style: italic;
      line-height: 1.4;

      @media (min-width: 768px) {
        font-size: 1rem;
        line-height: 1.5;
      }
      color: var(--text-muted);
    }
  `,
})
export class TipCardComponent {
  protected readonly icons = ICONS;
  // Prerendered HTML always shows the first tip; the browser jumps to a random one after hydration.
  private readonly index = signal(0);
  protected readonly tip = computed(() => TIPS[this.index()]);

  private readonly tipEl = viewChild.required<ElementRef<HTMLElement>>('tipEl');

  constructor() {
    // Replay the fade-in on each tip change (re-creating the node via @for triggers NG0956).
    effect(() => {
      this.tip();
      this.tipEl().nativeElement.animate?.(
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 600, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    });
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.index.set(Math.floor(Math.random() * TIPS.length));
      interval(7000)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe(() => this.index.update((i) => (i + 1) % TIPS.length));
    });
  }
}
