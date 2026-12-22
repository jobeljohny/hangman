import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { useSettings } from '@/stores/settings';

/**
 * Sound + haptics for game moments, each gated by its Settings toggle. Audio mixes with other apps
 * (expo-audio's default), so a player's music keeps playing. Sounds are hand-made files in assets/sounds/
 * (16-bit PCM; the web plays the same files from Frontend/public/sounds/).
 */
export type GameCue = 'tap' | 'correct' | 'wrong' | 'win' | 'lose' | 'vs' | 'roundBetween';

const SOURCES: Record<GameCue, number> = {
  tap: require('@/assets/sounds/tap.wav'),
  correct: require('@/assets/sounds/correct.wav'),
  wrong: require('@/assets/sounds/wrong.wav'),
  win: require('@/assets/sounds/win.wav'),
  lose: require('@/assets/sounds/lose.wav'),
  vs: require('@/assets/sounds/vs.wav'),
  roundBetween: require('@/assets/sounds/roundBetween.wav'),
};

let players: Record<GameCue, AudioPlayer> | null = null;

/** Creates the players once (first game); later calls are no-ops. */
export function preloadGameSounds() {
  players ??= Object.fromEntries(
    Object.entries(SOURCES).map(([cue, source]) => {
      const player = createAudioPlayer(source);
      player.volume = cue === 'tap' ? 0.4 : 0.8;
      return [cue, player];
    }),
  ) as Record<GameCue, AudioPlayer>;
}

function playSound(cue: GameCue) {
  const player = players?.[cue];
  if (!player) return;
  // Restart from the top so rapid repeats (key taps) always sound.
  void player.seekTo(0).then(() => player.play());
}

/** Cuts a long cue short (the between-rounds music when the next round starts or the player leaves). */
export function stopCue(name: GameCue) {
  players?.[name].pause();
}

function vibrate(cue: GameCue) {
  // Android's own haptic constants: consistent with the system, and they respect the user's
  // system-wide touch-feedback setting.
  switch (cue) {
    case 'tap':
      return Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Keyboard_Tap);
    case 'correct':
      return Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm);
    case 'wrong':
      return Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject);
    case 'win':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    case 'lose':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    case 'vs':
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    case 'roundBetween':
      return Promise.resolve(); // sound only: it just marks the break between rounds
  }
}

export function cue(name: GameCue) {
  const { sound, haptics } = useSettings.getState();
  if (sound) playSound(name);
  if (haptics) void vibrate(name).catch(() => undefined);
}
