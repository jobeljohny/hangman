import { LucideDynamicIcon } from '@lucide/angular';
import {
  CircleHelp,
  CodeXml,
  FileText,
  Keyboard,
  MessageSquareText,
  MousePointerClick,
  Palette,
  Music,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Snail,
  Vibrate,
  Volume2,
} from 'lucide';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SITE } from '../../core/config/site.config';
import { AppIcon, iconSet } from '../../core/lucide';
import { SettingsService } from '../../core/services/settings.service';
import { ThemePreference, ThemeService } from '../../core/services/theme.service';
import { GameCuesService } from '../game/data-access/game-cues.service';
import { SettingsHeroComponent } from './settings-hero.component';

const ICONS = iconSet({
  CircleHelp,
  CodeXml,
  FileText,
  Keyboard,
  MessageSquareText,
  MousePointerClick,
  Palette,
  Music,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Snail,
  Vibrate,
  Volume2,
});

type Flag = 'sound' | 'keyClicks' | 'duelMusic' | 'vibration' | 'keypad' | 'reduceMotion';

interface Toggle {
  readonly flag: Flag;
  readonly label: string;
  readonly description: string;
  readonly icon: AppIcon;
  /** Greyed out while the master sound switch is off. */
  readonly needsSound?: boolean;
}

interface MoreLink {
  readonly label: string;
  readonly icon: AppIcon;
  readonly route?: string;
  readonly href?: string;
}

const THEMES: readonly { value: ThemePreference; label: string; description: string }[] = [
  { value: 'dark', label: 'Dark', description: 'Easy on the eyes' },
  { value: 'light', label: 'Light', description: 'Bright and warm' },
  { value: 'system', label: 'System', description: 'Matches this device' },
];

const MORE: readonly MoreLink[] = [
  { label: 'How to play', icon: ICONS.CircleHelp, route: '/instructions' },
  { label: 'Send feedback', icon: ICONS.MessageSquareText, href: SITE.feedbackUrl },
  { label: 'Source code', icon: ICONS.CodeXml, href: 'https://github.com/jobeljohny/hangman' },
  { label: 'Privacy Policy', icon: ICONS.Shield, route: '/privacy' },
  { label: 'Terms of Service', icon: ICONS.FileText, route: '/terms' },
];

/**
 * `/settings`: the app's Settings tab (account, theme, sound, vibration, about) plus web-only options,
 * styled like the home and duel title screens.
 */
@Component({
  selector: 'app-settings-page',
  templateUrl: './settings-page.component.html',
  styleUrl: './settings-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, LucideDynamicIcon, SettingsHeroComponent],
})
export class SettingsPageComponent {
  protected readonly icons = ICONS;
  protected readonly themes = THEMES;
  protected readonly more = MORE;

  protected readonly theme = inject(ThemeService);
  protected readonly settings = inject(SettingsService);
  private readonly cues = inject(GameCuesService);

  protected readonly soundToggles: readonly Toggle[] = [
    { flag: 'sound', label: 'Sound effects', description: 'Guesses, wins and losses', icon: ICONS.Volume2 },
    { flag: 'keyClicks', label: 'Key clicks', description: 'A tick on every key you tap', icon: ICONS.MousePointerClick, needsSound: true },
    { flag: 'duelMusic', label: 'Duel music', description: 'VS sting and between rounds', icon: ICONS.Music, needsSound: true },
    // Vibration is a no-op on iOS and desktop browsers: only offer it where it works.
    ...(GameCuesService.canVibrate()
      ? [{ flag: 'vibration', label: 'Vibration', description: 'A buzz on every guess', icon: ICONS.Vibrate } as const]
      : []),
  ];

  protected readonly gameplayToggles: readonly Toggle[] = [
    { flag: 'keypad', label: 'On-screen keyboard', description: 'On big screens too (phones always)', icon: ICONS.Keyboard },
    { flag: 'reduceMotion', label: 'Reduce motion', description: 'Calm the animations down', icon: ICONS.Snail },
  ];

  protected readonly volumeLabel = computed(() => `${this.settings.volume()}%`);
  protected readonly themeDescription = computed(
    () => THEMES.find((t) => t.value === this.theme.preference())?.description ?? '',
  );

  // ---- preferences -------------------------------------------------------------
  protected isOn(flag: Flag): boolean {
    return this.settings[flag]();
  }

  protected toggle(t: Toggle) {
    const on = !this.settings[t.flag]();
    this.settings.setFlag(t.flag, on);
    if (!on) return;
    // A quick sample, so the player can tell it worked.
    if (t.flag === 'sound') this.cues.play('correct');
    else if (t.flag === 'keyClicks') this.cues.play('tap');
    else if (t.flag === 'vibration') this.cues.vibrate('vs');
  }

  protected setVolume(event: Event) {
    this.settings.setVolume(Number((event.target as HTMLInputElement).value));
  }

  /** Plays a sample once the slider is let go (not on every step while dragging). */
  protected previewVolume() {
    if (this.settings.sound()) this.cues.play('correct');
  }

  protected reset() {
    this.settings.reset();
    this.theme.setPreference('dark');
  }
}
