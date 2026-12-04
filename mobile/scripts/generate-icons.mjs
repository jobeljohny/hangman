#!/usr/bin/env node
/**
 * Renders the gallows mark (same geometry as the logo: viewBox 0 0 40 40, stroke 3, round caps) into
 * single-colour PNGs that Android needs as masks:
 *   assets/images/notification-icon.png  96×96, white on transparent (status bar / notification icon)
 * No image tooling needed: strokes are rasterized with a signed-distance anti-alias and written as PNG.
 *   node scripts/generate-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../assets/images');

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

/** RGBA PNG of a solid colour with the given alpha mask. */
function png(size, alpha, [r, g, b]) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = Math.round(alpha[y * size + x] * 255);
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

mkdirSync(OUT, { recursive: true });
// Notification icons: 96 px (xxxhdpi), content within the central ~80% (Material guidance).
const file = join(OUT, 'notification-icon.png');
writeFileSync(file, png(96, renderMask(96, 12, 1.2), [255, 255, 255]));
console.log(file);
