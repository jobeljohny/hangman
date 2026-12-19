import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** A round badge with the player's initial, in a hue derived from their uid (stable across screens). */
@Component({
  selector: 'app-duel-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--hue]': 'hue()', '[style.--size.px]': 'size()', 'aria-hidden': 'true' },
  template: `{{ initial() }}`,
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: var(--size);
      height: var(--size);
      border-radius: 50%;
      font-family: var(--font-display);
      font-size: calc(var(--size) * 0.5);
      line-height: 1;
      padding-top: 2px; // optically centre the display font
      color: #fff;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
      background: linear-gradient(150deg, hsl(var(--hue) 62% 56%), hsl(var(--hue) 58% 36%));
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.25),
        inset 0 -3px 0 rgba(0, 0, 0, 0.18);
    }
  `,
})
export class DuelAvatarComponent {
  readonly uid = input.required<string>();
  readonly name = input.required<string>();
  readonly size = input(40);

  protected readonly initial = computed(() => (this.name()[0] ?? '?').toUpperCase());
  protected readonly hue = computed(() => {
    let h = 0;
    for (const ch of this.uid()) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return h;
  });
}
