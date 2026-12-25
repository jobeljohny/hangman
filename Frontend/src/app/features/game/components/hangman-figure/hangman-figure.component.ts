import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { GALLOWS_ART, gallowsPartsShown, gallowsSwinging } from '@hangman/shared';
import { SettingsService } from '../../../../core/services/settings.service';

const ART = GALLOWS_ART;
/** Back to still when a new round resets a swinging figure. */
const SETTLE_MS = 300;

/**
 * One swing as keyframes: out from still to one side, across to the other, back to still. Sine
 * easing on each leg, so it moves like a pendulum (fastest through the middle).
 */
function swingKeyframes(deg: number): Keyframe[] {
  return [
    { offset: 0, transform: 'rotate(0deg)', easing: 'cubic-bezier(0.61, 1, 0.88, 1)' },
    { offset: 0.25, transform: `rotate(${deg}deg)`, easing: 'cubic-bezier(0.37, 0, 0.63, 1)' },
    { offset: 0.75, transform: `rotate(${-deg}deg)`, easing: 'cubic-bezier(0.12, 0, 0.39, 0)' },
    { offset: 1, transform: 'rotate(0deg)' },
  ];
}

/**
 * The gallows. Each wrong guess draws in the next body part like a pen stroke. On the last life the
 * figure starts swinging on the rope, and keeps swinging once the round is lost, when it and the
 * rope turn red and it gets X eyes. The mobile app draws the same art.
 */
@Component({
  selector: 'app-hangman-figure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'ariaLabel()', '[class.dead]': 'dead()' },
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + art.width + ' ' + art.height"
      fill="none"
      stroke-linecap="round"
      stroke-linejoin="round">
      <g #hanging class="hanging" [style.transform-origin]="art.pivot.x + 'px ' + art.pivot.y + 'px'">
        <path class="rope" [attr.d]="art.rope.d" [attr.stroke-width]="art.rope.strokeWidth" />
        <g class="body" [attr.stroke-width]="art.bodyStrokeWidth">
          @for (part of art.parts; track $index) {
            <path class="part" [class.on]="shown() > $index" [attr.d]="part.d" pathLength="1" />
          }
          <path class="eyes" [attr.d]="art.eyes.d" [attr.stroke-width]="art.eyes.strokeWidth" />
        </g>
      </g>
      <!-- Over the rope, so the rope seems to come out from under the beam. -->
      <path class="frame" [attr.d]="art.frame.d" [attr.stroke-width]="art.frame.strokeWidth" />
    </svg>
  `,
  styleUrl: './hangman-figure.component.scss',
})
export class HangmanFigureComponent {
  readonly wrong = input(0);
  readonly max = input(ART.parts.length);

  private readonly settings = inject(SettingsService);
  private readonly hanging = viewChild.required<ElementRef<SVGGElement>>('hanging');
  private readonly osReducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  protected readonly art = ART;
  protected readonly shown = computed(() => gallowsPartsShown(this.wrong(), this.max()));
  protected readonly dead = computed(() => this.wrong() >= this.max());
  private readonly swinging = computed(
    () => gallowsSwinging(this.wrong(), this.max()) && !this.osReducedMotion && !this.settings.reduceMotion(),
  );
  protected readonly ariaLabel = computed(() => `${this.max() - this.wrong()} of ${this.max()} lives left`);

  constructor() {
    // A script animation rather than CSS, so stopping can ease back from wherever the swing is.
    afterRenderEffect((onCleanup) => {
      if (!this.swinging()) return;
      const el = this.hanging().nativeElement;
      const swing = el.animate(swingKeyframes(ART.swing.deg), { duration: ART.swing.ms, iterations: Infinity });
      onCleanup(() => {
        const from = getComputedStyle(el).transform;
        swing.cancel();
        if (from && from !== 'none') {
          el.animate([{ transform: from }, { transform: 'none' }], { duration: SETTLE_MS, easing: 'ease-out' });
        }
      });
    });
  }
}
