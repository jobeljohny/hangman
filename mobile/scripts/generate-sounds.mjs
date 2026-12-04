#!/usr/bin/env node
/**
 * Synthesizes the game's sound effects into assets/sounds/*.wav (16-bit mono PCM, 22.05 kHz).
 * Generated, not sampled: no licensing questions. Re-run after tweaking:  node scripts/generate-sounds.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../assets/sounds');

/** A note: frequency glide f0→f1 over `dur` seconds, starting at `at`, with a quick attack and exponential decay. */
function note({ f0, f1 = f0, at = 0, dur, gain = 0.5, wave = 'sine', decay = 6 }) {
  return { f0, f1, at, dur, gain, wave, decay };
}

function render(notes, { length, master = 0.8 } = {}) {
  const total = length ?? Math.max(...notes.map((n) => n.at + n.dur)) + 0.02;
  const samples = new Float32Array(Math.ceil(total * RATE));
  for (const n of notes) {
    let phase = 0;
    const start = Math.floor(n.at * RATE);
    const count = Math.floor(n.dur * RATE);
    for (let i = 0; i < count; i++) {
      const t = i / RATE;
      const f = n.f0 + (n.f1 - n.f0) * (i / count);
      phase += (2 * Math.PI * f) / RATE;
      const raw =
        n.wave === 'square'
          ? Math.sign(Math.sin(phase)) * 0.6
          : n.wave === 'triangle'
            ? (2 / Math.PI) * Math.asin(Math.sin(phase))
            : Math.sin(phase);
      const attack = Math.min(1, t / 0.005);
      const release = Math.min(1, (n.dur - t) / 0.01);
      const env = attack * release * Math.exp(-n.decay * t);
      samples[start + i] += raw * env * n.gain;
    }
  }
  return samples.map((s) => Math.max(-1, Math.min(1, s * master)));
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(s * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, A4 = 440, F4 = 349.23, D4 = 293.66;

const SOUNDS = {
  // Soft, short tick for every key press.
  tap: render([note({ f0: 1800, f1: 1200, dur: 0.035, gain: 0.25, wave: 'triangle', decay: 40 })]),
  // Bright two-note "ding".
  correct: render([
    note({ f0: E5, dur: 0.12, gain: 0.35, decay: 10 }),
    note({ f0: C6, at: 0.07, dur: 0.22, gain: 0.35, decay: 9 }),
  ]),
  // Low, short buzz.
  wrong: render([
    note({ f0: 180, f1: 130, dur: 0.22, gain: 0.3, wave: 'square', decay: 9 }),
    note({ f0: 90, f1: 70, dur: 0.22, gain: 0.25, decay: 8 }),
  ]),
  // Rising major arpeggio.
  win: render([
    note({ f0: C5, dur: 0.18, gain: 0.3, wave: 'triangle', decay: 5 }),
    note({ f0: E5, at: 0.1, dur: 0.18, gain: 0.3, wave: 'triangle', decay: 5 }),
    note({ f0: G5, at: 0.2, dur: 0.2, gain: 0.3, wave: 'triangle', decay: 5 }),
    note({ f0: C6, at: 0.3, dur: 0.45, gain: 0.35, wave: 'triangle', decay: 4 }),
  ]),
  // Falling minor phrase.
  lose: render([
    note({ f0: A4, dur: 0.22, gain: 0.3, wave: 'triangle', decay: 4 }),
    note({ f0: F4, at: 0.18, dur: 0.22, gain: 0.3, wave: 'triangle', decay: 4 }),
    note({ f0: D4, f1: D4 * 0.94, at: 0.36, dur: 0.5, gain: 0.32, wave: 'triangle', decay: 3 }),
  ]),
};

mkdirSync(OUT, { recursive: true });
for (const [name, samples] of Object.entries(SOUNDS)) {
  const file = join(OUT, `${name}.wav`);
  writeFileSync(file, wav(samples));
  console.log(`${file} (${(samples.length / RATE).toFixed(2)}s)`);
}
