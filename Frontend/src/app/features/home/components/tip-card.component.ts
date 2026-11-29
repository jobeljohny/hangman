import { LucideLightbulb } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { TIPS } from '../tips.data';

/** Rotates through gameplay tips. */
@Component({
  selector: 'app-tip-card',
  imports: [LucideLightbulb],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg lucideLightbulb></svg>
    @for (tip of [tip()]; track tip) {
      <p class="tip" aria-live="off">{{ tip }}</p>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      max-width: 640px;
      min-height: 4.5rem;
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
      color: var(--text-muted);
      font-size: 0.92rem;
    }
    svg {
      flex-shrink: 0;
      width: 22px;
      height: 22px;
      color: var(--accent);
    }
    .tip {
      animation: fade-in 0.6s var(--ease-out);
    }
    @keyframes fade-in {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
    }
  `,
})
export class TipCardComponent {
  // Prerendered HTML always shows the first tip; the browser jumps to a random one after hydration.
  private readonly index = signal(0);
  protected readonly tip = computed(() => TIPS[this.index()]);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.index.set(Math.floor(Math.random() * TIPS.length));
      interval(7000)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe(() => this.index.update((i) => (i + 1) % TIPS.length));
    });
  }
}
