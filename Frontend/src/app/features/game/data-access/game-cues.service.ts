import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { SettingsService } from '../../../core/services/settings.service';

/**
 * Sound + vibration for game moments, each gated by its Settings toggle. Same cues, same sounds and
 * same moments as the app (mobile/src/features/game/feedback.ts).
 */
export type GameCue = 'tap' | 'correct' | 'wrong' | 'win' | 'lose' | 'vs' | 'roundBetween';

/** What each page plays: only these are downloaded when it opens. */
export const SOLO_CUES: readonly GameCue[] = ['tap', 'correct', 'wrong', 'win', 'lose'];
export const DUEL_CUES: readonly GameCue[] = [...SOLO_CUES, 'vs', 'roundBetween'];

/**
 * Files in public/sounds/: the app's WAVs (mobile/assets/sounds/), plus AAC copies made with
 * `afconvert -f m4af -d aac -b 64000 x.wav x.m4a` that are ~70% smaller. The WAV is the fallback for
 * browsers that can't decode AAC. `tap` is WAV only: it's 2 KB, and AAC would add encoder padding.
 */
const AAC_CUES: ReadonlySet<GameCue> = new Set(['correct', 'wrong', 'win', 'lose', 'vs', 'roundBetween']);

const VOLUME: Record<GameCue, number> = {
  tap: 0.4,
  correct: 0.8,
  wrong: 0.8,
  win: 0.8,
  lose: 0.8,
  vs: 0.8,
  roundBetween: 0.8,
};

/** navigator.vibrate patterns (ms), modelled on the app's Android haptics. */
const VIBRATION: Record<GameCue, number | number[] | null> = {
  tap: 8, // keyboard tap
  correct: 20, // confirm
  wrong: [30, 60, 30], // reject
  win: [40, 80, 40], // success
  lose: [60, 60, 60, 60, 60], // error
  vs: 40, // medium impact
  roundBetween: null, // sound only: it just marks the break between rounds
};

type Playback = { source: AudioBufferSourceNode | null; cancelled: boolean };

@Injectable({ providedIn: 'root' })
export class GameCuesService {
  private readonly settings = inject(SettingsService);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  private ctx: AudioContext | null = null;
  private readonly buffers = new Map<GameCue, Promise<AudioBuffer | null>>();
  /** The latest playback of each cue, so stop() can cut it (even before it has loaded). */
  private readonly playing = new Map<GameCue, Playback>();

  /** Whether this device can vibrate (Settings hides the toggle otherwise). */
  static canVibrate(): boolean {
    // Desktop Chrome has navigator.vibrate too, as a no-op: also require a touch screen.
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function' &&
      typeof matchMedia === 'function' &&
      matchMedia('(pointer: coarse)').matches
    );
  }

  /** Starts downloading and decoding `cues` (when a game page opens); repeat calls are no-ops. */
  preload(cues: readonly GameCue[]) {
    const ctx = this.context();
    if (!ctx) return;
    for (const cue of cues) {
      if (!this.buffers.has(cue)) this.buffers.set(cue, this.load(ctx, cue));
    }
  }

  cue(name: GameCue) {
    if (this.soundOn(name)) this.play(name);
    if (this.settings.vibration()) this.vibrate(name);
  }

  /** The master switch, then the finer ones from Settings. */
  private soundOn(name: GameCue): boolean {
    const s = this.settings;
    if (!s.sound() || s.volume() === 0) return false;
    if (name === 'tap') return s.keyClicks();
    if (name === 'vs' || name === 'roundBetween') return s.duelMusic();
    return true;
  }

  /** Plays the sound at the set volume, ignoring the on/off switches (a preview in Settings). */
  play(name: GameCue) {
    const ctx = this.context();
    if (!ctx) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    if (!this.buffers.has(name)) this.preload([name]);

    const playback: Playback = { source: null, cancelled: false };
    this.playing.set(name, playback);
    void this.buffers.get(name)!.then((buffer) => {
      if (!buffer || playback.cancelled) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = VOLUME[name] * (this.settings.volume() / 100);
      source.buffer = buffer;
      source.connect(gain).connect(ctx.destination);
      source.onended = () => {
        if (this.playing.get(name) === playback) this.playing.delete(name);
      };
      playback.source = source;
      source.start();
    });
  }

  /** Vibrates alone, ignoring the setting (a preview when it is switched on). */
  vibrate(name: GameCue) {
    const pattern = VIBRATION[name];
    if (pattern === null || !GameCuesService.canVibrate()) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      /* blocked (no user activation yet, or a cross-origin frame) */
    }
  }

  /** Cuts a long cue short (the between-rounds music when the next round starts or the player leaves). */
  stop(name: GameCue) {
    const playback = this.playing.get(name);
    if (!playback) return;
    playback.cancelled = true;
    try {
      playback.source?.stop();
    } catch {
      /* already ended */
    }
    this.playing.delete(name);
  }

  // ---- internals ----------------------------------------------------------
  private context(): AudioContext | null {
    if (this.ctx || !this.browser || typeof AudioContext === 'undefined') return this.ctx;
    // Safari: mix with the player's music instead of pausing it (the app does the same).
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';

    const ctx = new AudioContext();
    this.ctx = ctx;
    // Browsers start the context suspended until the page gets a gesture (and iOS can suspend it again):
    // resume on the next one, so the first cue isn't silent.
    const resume = () => {
      if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    };
    this.document.addEventListener('pointerdown', resume, { capture: true, passive: true });
    this.document.addEventListener('keydown', resume, { capture: true, passive: true });
    return ctx;
  }

  private async load(ctx: AudioContext, cue: GameCue): Promise<AudioBuffer | null> {
    const formats = AAC_CUES.has(cue) ? ['m4a', 'wav'] : ['wav'];
    for (const ext of formats) {
      try {
        const res = await fetch(`/sounds/${cue}.${ext}`);
        if (!res.ok) continue;
        return await ctx.decodeAudioData(await res.arrayBuffer());
      } catch {
        /* can't fetch or decode this format: try the next */
      }
    }
    return null;
  }
}
