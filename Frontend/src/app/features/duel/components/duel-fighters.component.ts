import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { DUEL_FIGHTERS_ART, DUEL_FIGHTERS_MOTION, DUEL_FIGHTERS_RIVAL_TRANSFORM } from '@hangman/shared';

const ART = DUEL_FIGHTERS_ART;
const MOTION = DUEL_FIGHTERS_MOTION;

/**
 * Two stick figures crossing swords (decorative). Geometry and timing come from `@hangman/shared`,
 * so the app's version (mobile `DuelFighters`) is the same picture with the same rhythm.
 */
@Component({
  selector: 'app-duel-fighters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + art.width + ' ' + art.height"
      fill="none"
      stroke-linecap="round"
      stroke-linejoin="round"
      [attr.stroke-width]="art.strokeWidth">
      <path class="ground" [attr.d]="art.ground" />
      <g class="you"><ng-container *ngTemplateOutlet="figure; context: { $implicit: 'you' }" /></g>
      <g [attr.transform]="rivalTransform">
        <g class="rival"><ng-container *ngTemplateOutlet="figure; context: { $implicit: 'rival' }" /></g>
      </g>
      <path #spark class="spark" [attr.d]="art.spark" [attr.stroke-width]="art.sparkStrokeWidth" opacity="0" />
    </svg>

    <ng-template #figure let-who>
      <svg:circle [attr.cx]="art.head.cx" [attr.cy]="art.head.cy" [attr.r]="art.head.r" />
      <svg:path [attr.d]="art.body" />
      <svg:g class="arm" [attr.data-who]="who" [style.transform-origin]="shoulder">
        <svg:path [attr.d]="art.arm" />
        <svg:path [attr.d]="art.sword" [attr.stroke-width]="art.swordStrokeWidth" />
      </svg:g>
    </ng-template>
  `,
  imports: [NgTemplateOutlet],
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
    .ground {
      stroke: var(--text-faint);
    }
    .you {
      stroke: var(--accent);
    }
    .rival {
      stroke: var(--text-faint);
    }
    .arm {
      transform-box: view-box;
    }
    .spark {
      stroke: var(--accent-strong);
      transform-box: view-box;
    }
  `,
})
export class DuelFightersComponent {
  protected readonly art = ART;
  protected readonly rivalTransform = DUEL_FIGHTERS_RIVAL_TRANSFORM;
  protected readonly shoulder = `${ART.shoulder.x}px ${ART.shoulder.y}px`;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly spark = viewChild.required<ElementRef<SVGPathElement>>('spark');

  constructor() {
    // Browser only (no animation during prerender), and not for reduced-motion users.
    afterNextRender(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const bezier = (b: readonly number[]) => `cubic-bezier(${b.join(', ')})`;
      const timing = { duration: MOTION.cycleMs, iterations: Infinity, easing: bezier(MOTION.clashEasing) };
      const clash = MOTION.clash.map(([offset, deg]) => ({ offset, transform: `rotate(${deg}deg)` }));
      for (const arm of this.host.nativeElement.querySelectorAll<SVGGElement>('.arm')) {
        // The rival trades blows half a cycle later.
        arm.animate(clash, { ...timing, delay: arm.dataset['who'] === 'rival' ? -MOTION.cycleMs / 2 : 0 });
      }
      const { x, y } = ART.sparkCenter;
      this.spark().nativeElement.animate(
        MOTION.spark.map(([offset, opacity, scale]) => ({
          offset,
          opacity,
          transform: `translate(${x}px, ${y}px) scale(${scale}) translate(${-x}px, ${-y}px)`,
        })),
        { ...timing, easing: bezier(MOTION.sparkEasing) },
      );
    });
  }
}
