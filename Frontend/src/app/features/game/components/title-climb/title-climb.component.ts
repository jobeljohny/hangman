import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, signal, viewChild } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { TIERS, tierClimb } from '@hangman/shared';
import {
  Award,
  Clapperboard,
  Crown,
  Eye,
  Film,
  Flame,
  Gem,
  Glasses,
  Infinity as InfinityIcon,
  Landmark,
  Megaphone,
  Popcorn,
  ScrollText,
  Sparkles,
  Star,
  Swords,
  Ticket,
  Video,
  WandSparkles,
  Zap,
} from 'lucide';
import { AppIcon, iconSet } from '../../../../core/lucide';

type TierIcon = (typeof TIERS)[number]['icon'];

/** Just the title icons, so the game chunk doesn't pull in every content icon. */
const TIER_ICONS: Readonly<Record<TierIcon, AppIcon>> = iconSet({
  Award,
  Clapperboard,
  Crown,
  Eye,
  Film,
  Flame,
  Gem,
  Glasses,
  Infinity: InfinityIcon,
  Landmark,
  Megaphone,
  Popcorn,
  ScrollText,
  Sparkles,
  Star,
  Swords,
  Ticket,
  Video,
  WandSparkles,
  Zap,
});

/** A full bar takes this long to fill; shorter legs are quicker, but never under the minimum. */
const FULL_MS = 1400;
const MIN_MS = 450;
const START_DELAY_MS = 250;
/** Pause on a full bar before it starts over under the new title. */
const LEVEL_UP_PAUSE_MS = 450;
const EASE_OUT_CUBIC = 'cubic-bezier(0.33, 1, 0.68, 1)';

const plural = (n: number) => `${n} ${n === 1 ? 'win' : 'wins'}`;

/**
 * The player's title and the bar towards the next one, filling from `fromWins` to `toWins` total
 * rounds won. Passing a title fills the bar, then carries on under the new one. The app's result
 * sheet has the same bar.
 */
@Component({
  selector: 'app-title-climb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideDynamicIcon],
  host: { role: 'img', '[attr.aria-label]': 'ariaLabel()' },
  template: `
    <div class="row">
      <svg class="icon" [lucideIcon]="icon()"></svg>
      <span class="tier">{{ step().tier.name }}</span>
      @if (index() > 0) {
        <span class="new">New!</span>
      }
      @if (step().next; as next) {
        <span class="tier tier--next">{{ next.name }}</span>
      }
    </div>
    <div class="track"><span #fill class="fill" [style.width.%]="step().to * 100"></span></div>
    <div class="row caption">
      <span [class.faint]="!gained()">{{ gained() ? '+' + plural(gained()) + ' this game' : 'No wins this game' }}</span>
      <!-- The count is for the title it ends on: shown once the bar gets there. -->
      @if (onLast()) {
        <span class="faint">{{ toNext() === null ? 'Top title reached' : toNext() + ' to go' }}</span>
      }
    </div>
  `,
  styleUrl: './title-climb.component.scss',
})
export class TitleClimbComponent {
  readonly fromWins = input.required<number>();
  readonly toWins = input.required<number>();

  protected readonly plural = plural;
  private readonly fill = viewChild.required<ElementRef<HTMLElement>>('fill');
  private readonly reducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  private readonly steps = computed(() => tierClimb(this.fromWins(), this.toWins()));
  /** The leg on screen. With reduced motion the bar just shows where it ended up. */
  protected readonly index = signal(this.reducedMotion ? Infinity : 0);
  protected readonly step = computed(() => {
    const steps = this.steps();
    return steps[Math.min(this.index(), steps.length - 1)]!;
  });
  // Every step's tier comes from TIERS, so its icon is one of TIER_ICONS.
  protected readonly icon = computed(() => TIER_ICONS[this.step().tier.icon as TierIcon]);
  protected readonly onLast = computed(() => this.index() >= this.steps().length - 1);
  protected readonly gained = computed(() => this.toWins() - this.fromWins());
  private readonly final = computed(() => this.steps()[this.steps().length - 1]!);
  protected readonly toNext = computed(() => {
    const next = this.final().next;
    return next ? next.min - this.toWins() : null;
  });
  protected readonly ariaLabel = computed(() => {
    const { tier, next } = this.final();
    const n = this.toNext();
    return (
      `Title: ${tier.name}${this.steps().length > 1 ? ', new' : ''}. ` +
      (next && n !== null ? `${plural(n)} to ${next.name}.` : 'Top title reached.') +
      (this.gained() > 0 ? ` ${plural(this.gained())} this game.` : '')
    );
  });

  constructor() {
    // Each leg animates from where it starts; the element's own width (bound above) is where it ends.
    afterRenderEffect((onCleanup) => {
      if (this.reducedMotion) return;
      const index = this.index();
      const { from, to } = this.step();
      const last = index >= this.steps().length - 1;
      const delay = index === 0 ? START_DELAY_MS : 0;
      const anim = this.fill().nativeElement.animate([{ width: `${from * 100}%` }, { width: `${to * 100}%` }], {
        duration: Math.max(MIN_MS, (to - from) * FULL_MS),
        delay,
        easing: EASE_OUT_CUBIC,
        fill: 'backwards',
      });
      let timer: ReturnType<typeof setTimeout> | undefined;
      anim.finished.then(
        () => {
          if (!last) timer = setTimeout(() => this.index.update((i) => i + 1), LEVEL_UP_PAUSE_MS);
        },
        () => undefined, // cancelled
      );
      onCleanup(() => {
        anim.cancel();
        clearTimeout(timer);
      });
    });
  }
}
