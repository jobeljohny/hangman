#!/usr/bin/env node
/**
 * Renders every app icon from the gallows mark (same geometry as the logo: viewBox 0 0 40 40, stroke 3,
 * round caps), so they all match the in-app logo exactly:
 *   assets/images/adaptive-icon.png      432×432 orange mark on transparent (adaptive icon foreground)
 *   assets/images/monochrome-icon.png    432×432 white mark on transparent (Android 13+ themed icons)
 *   assets/images/icon.png              1024×1024 orange mark on the dark background (legacy icon)
 *   assets/images/splash-icon.png        512×512 orange mark on transparent (splash screen)
 *   assets/images/notification-icon.png   96×96  white mark on transparent (status bar / notifications)
 *   assets/store/play-icon.png           512×512 orange mark on the dark background (Play Store listing)
 * No image tooling needed: strokes are rasterized with a signed-distance anti-alias and written as PNG.
 *   node scripts/generate-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// Logo geometry (src/components/logo.tsx): "M6 36h22M12 36V5h18v6" + circle (30,16) r4.
const SEGMENTS = [
  [6, 36, 28, 36],
  [12, 36, 12, 5],
  [12, 5, 30, 5],
  [30, 5, 30, 11],
];
const CIRCLE = { cx: 30, cy: 16, r: 4 };
const STROKE = 3;

function distToSegment(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Alpha mask of the mark, scaled into a `size` square with `padding` (in output px). */
function renderMask(size, padding, strokeScale = 1) {
  const glyph = 40;
  const scale = (size - 2 * padding) / glyph;
  const half = (STROKE * strokeScale) / 2;
  const alpha = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Pixel centre in glyph units.
      const gx = (x + 0.5 - padding) / scale;
      const gy = (y + 0.5 - padding) / scale;
      let d = Math.min(...SEGMENTS.map((s) => distToSegment(gx, gy, s)));
      d = Math.min(d, Math.abs(Math.hypot(gx - CIRCLE.cx, gy - CIRCLE.cy) - CIRCLE.r));
      // Coverage from the distance to the stroke edge, ±0.5 px of anti-aliasing.
      alpha[y * size + x] = Math.max(0, Math.min(1, (half - d) * scale + 0.5));
    }
  }
  return alpha;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** RGBA PNG: `fg` through the alpha mask, over `bg` (opaque) or transparency when `bg` is null. */
function png(size, alpha, fg, bg = null) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const o = y * (size * 4 + 1) + 1 + x * 4;
      const a = alpha[y * size + x];
      for (let ch = 0; ch < 3; ch++) raw[o + ch] = bg ? Math.round(fg[ch] * a + bg[ch] * (1 - a)) : fg[ch];
      raw[o + 3] = bg ? 255 : Math.round(a * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const ORANGE = [0xf2, 0x92, 0x16]; // PALETTES.dark.accent
const WHITE = [255, 255, 255];
const DARK = [0x0d, 0x0d, 0x10]; // PALETTES.dark.bg

// Adaptive icons are 108 dp with a 66 dp safe zone (the launcher masks the rest), so the mark sits
// well inside the middle: padding 108/432 leaves a 216 px (~54 dp) box.
const ICONS = [
  { file: 'assets/images/adaptive-icon.png', size: 432, padding: 108, fg: ORANGE },
  { file: 'assets/images/monochrome-icon.png', size: 432, padding: 108, fg: WHITE },
  { file: 'assets/images/icon.png', size: 1024, padding: 224, fg: ORANGE, bg: DARK },
  { file: 'assets/images/splash-icon.png', size: 512, padding: 64, fg: ORANGE },
  // Notification icons: 96 px (xxxhdpi), content within the central ~80% (Material guidance).
  { file: 'assets/images/notification-icon.png', size: 96, padding: 12, fg: WHITE },
  { file: 'assets/store/play-icon.png', size: 512, padding: 112, fg: ORANGE, bg: DARK },
];

for (const icon of ICONS) {
  const file = join(ROOT, icon.file);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, png(icon.size, renderMask(icon.size, icon.padding, 1.2), icon.fg, icon.bg ?? null));
  console.log(icon.file);
}
