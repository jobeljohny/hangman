import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GALLOWS_ART, gallowsPartsShown } from '@hangman/shared';

const ART = GALLOWS_ART;

/**
 * The gallows. Each wrong guess draws in the next body part like a pen stroke; on a lost round the
 * figure turns red, gets X eyes and sways on the rope. The mobile app draws the same art.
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
      <g
        class="hanging"
        [style.transform-origin]="art.pivot.x + 'px ' + art.pivot.y + 'px'"
        [style.--sway]="art.swayDeg + 'deg'">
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

  protected readonly art = ART;
  protected readonly shown = computed(() => gallowsPartsShown(this.wrong(), this.max()));
  protected readonly dead = computed(() => this.wrong() >= this.max());
  protected readonly ariaLabel = computed(() => `${this.max() - this.wrong()} of ${this.max()} lives left`);
}
