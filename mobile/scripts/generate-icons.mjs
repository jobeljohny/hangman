#!/usr/bin/env node
/**
 * Renders every app icon (mobile and web) from the brand mark: a grey gallows with an orange stick
 * figure hanging from it (same geometry as src/components/logo.tsx and the web LogoComponent,
 * viewBox 0 0 64 64). Large icons get the full artwork (X eyes, soft orange glow); small ones use
 * bolder strokes and drop the eyes so they still read at launcher / tab size.
 *
 * Mobile (this package):
 *   assets/images/adaptive-icon.png       432×432 mark on transparent (adaptive icon foreground)
 *   assets/images/monochrome-icon.png     432×432 white mark on transparent (Android 13+ themed icons)
 *   assets/images/icon.png               1024×1024 mark on the dark background (legacy icon)
 *   assets/images/splash-icon.png         512×512 mark on transparent (splash screen)
 *   assets/images/notification-icon.png    96×96  white mark on transparent (status bar / notifications)
 *   assets/store/play-icon.png            512×512 mark on the dark background (Play Store listing)
 * Web (../Frontend):
 *   public/icon-192.png, public/icon-512.png        mark on the dark background (PWA, purpose "any")
 *   public/icon-maskable-512.png                    mark inside the 80% maskable safe zone
 *   public/apple-touch-icon.png                     180×180 mark on the dark background
 *   src/favicon.ico                                 16 + 32 px, mark on a dark rounded tile
 * (public/icon.svg is hand-written from the same paths.)
 *
 * No image tooling needed: shapes are rasterized with a signed-distance anti-alias and written as PNG.
 *   node scripts/generate-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = join(ROOT, '..', 'Frontend');

// ---- Mark geometry (viewBox 0 0 64 64) — keep in sync with src/components/logo.tsx -----------------
const GLYPH = 64;
const polyline = (...pts) => pts.slice(1).map((p, i) => [...pts[i], ...p]);
// Gallows: base, then post → top bar → rope (the rope ends where the head begins).
const FRAME = [...polyline([9.9, 60.2], [41.1, 60.2]), ...polyline([18.4, 60.2], [18.4, 3.8], [46.6, 3.8], [46.6, 12])];
const HEAD = { cx: 46.6, cy: 18.8, r: 6.9 };
const FIGURE = [
  ...polyline([46.3, 25.7], [45.1, 44.7]), // body
  ...polyline([37.2, 36.7], [45.8, 30.9], [53.9, 37.6]), // arms
  ...polyline([37.3, 54.6], [45.1, 44.7], [51.9, 55.5]), // legs
];
const EYE = 0.85; // half-size of each X
const EYES = [44.9, 48.3].flatMap((x) => [
  [x - EYE, 18.5 - EYE, x + EYE, 18.5 + EYE],
  [x - EYE, 18.5 + EYE, x + EYE, 18.5 - EYE],
]);

function distToSegment(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
const minSegDist = (x, y, segs) => segs.reduce((m, s) => Math.min(m, distToSegment(x, y, s)), Infinity);

/** Signed distance to a rounded square tile covering the whole glyph (negative inside). */
function tileDist(x, y, radius) {
  const qx = Math.abs(x - GLYPH / 2) - (GLYPH / 2 - radius);
  const qy = Math.abs(y - GLYPH / 2) - (GLYPH / 2 - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * Renders one icon as straight RGBA bytes.
 * opts: size, padding (px around the 64-unit glyph box), stroke (glyph units), eyes, glow,
 *       frame/figure colours, bg (full-bleed colour) or tile ({ color, radius } rounded square) or neither.
 */
function render({ size, padding, stroke, eyes = false, glow = false, frame, figure, bg = null, tile = null }) {
  const scale = (size - 2 * padding) / GLYPH;
  const half = stroke / 2;
  const eyeHalf = Math.max(0.3, stroke * 0.18);
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x + 0.5 - padding) / scale;
      const gy = (y + 0.5 - padding) / scale;
      const cover = (d, h) => clamp01((h - d) * scale + 0.5); // ±0.5 px anti-aliasing

      const dFrame = minSegDist(gx, gy, FRAME);
      const dFig = Math.min(minSegDist(gx, gy, FIGURE), Math.abs(Math.hypot(gx - HEAD.cx, gy - HEAD.cy) - HEAD.r));
      const aFrame = cover(dFrame, half);
      let aFig = cover(dFig, half);
      if (eyes) aFig = Math.max(aFig, cover(minSegDist(gx, gy, EYES), eyeHalf));

      // Composite back to front in premultiplied RGBA: background → glow → gallows → figure.
      let r = 0, g = 0, b = 0, a = 0;
      const over = (c, alpha) => {
        r = c[0] * alpha + r * (1 - alpha);
        g = c[1] * alpha + g * (1 - alpha);
        b = c[2] * alpha + b * (1 - alpha);
        a = alpha + a * (1 - alpha);
      };
      if (bg) over(bg, 1);
      if (tile) over(tile.color, clamp01(0.5 - tileDist(gx, gy, tile.radius) * scale));
      if (glow) over(figure, 0.4 * Math.exp(-Math.max(0, dFig - half) / 1.6) * (1 - aFig));
      over(frame, aFrame);
      over(figure, aFig);

      const o = (y * size + x) * 4;
      out[o] = a ? Math.round(r / a) : 0;
      out[o + 1] = a ? Math.round(g / a) : 0;
      out[o + 2] = a ? Math.round(b / a) : 0;
      out[o + 3] = Math.round(a * 255);
    }
  }
  return out;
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

function png(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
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

/** ICO container holding PNG-encoded images (supported by every current browser). */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header[e] = size % 256;
    header[e + 1] = size % 256;
    header.writeUInt16LE(1, e + 4); // colour planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((img) => img.data)]);
}

const ORANGE = [0xf2, 0x92, 0x16]; // PALETTES.dark.accent
const GREY = [0x6f, 0x6c, 0x66]; // PALETTES.dark.textFaint
const WHITE = [255, 255, 255];
const DARK = [0x0d, 0x0d, 0x10]; // PALETTES.dark.bg

const COLOUR = { frame: GREY, figure: ORANGE };
const MONO = { frame: WHITE, figure: WHITE };
// Full artwork for icons shown large; bolder and simpler for launcher / tab / status-bar sizes.
const DETAILED = { stroke: 2.4, eyes: true, glow: true };
const BOLD = { stroke: 3.4 };

// Adaptive icons are 108 dp with a 66 dp safe zone (the launcher masks the rest). The mark's farthest
// point is ~37 units from the centre, so padding 108/432 keeps it inside that circle.
const ICONS = [
  { file: join(ROOT, 'assets/images/adaptive-icon.png'), size: 432, padding: 108, ...COLOUR, ...DETAILED, stroke: 2.8 },
  { file: join(ROOT, 'assets/images/monochrome-icon.png'), size: 432, padding: 108, ...MONO, ...BOLD },
  { file: join(ROOT, 'assets/images/icon.png'), size: 1024, padding: 160, ...COLOUR, ...DETAILED, bg: DARK },
  { file: join(ROOT, 'assets/images/splash-icon.png'), size: 512, padding: 48, ...COLOUR, ...DETAILED },
  // Notification icons: 96 px (xxxhdpi), content within the central ~80% (Material guidance).
  { file: join(ROOT, 'assets/images/notification-icon.png'), size: 96, padding: 8, ...MONO, ...BOLD },
  { file: join(ROOT, 'assets/store/play-icon.png'), size: 512, padding: 80, ...COLOUR, ...DETAILED, bg: DARK },
  { file: join(WEB, 'public/icon-192.png'), size: 192, padding: 24, ...COLOUR, ...DETAILED, stroke: 2.8, bg: DARK },
  { file: join(WEB, 'public/icon-512.png'), size: 512, padding: 64, ...COLOUR, ...DETAILED, bg: DARK },
  // Maskable: everything that matters must sit inside the central 80% circle.
  { file: join(WEB, 'public/icon-maskable-512.png'), size: 512, padding: 104, ...COLOUR, ...DETAILED, stroke: 2.8, bg: DARK },
  { file: join(WEB, 'public/apple-touch-icon.png'), size: 180, padding: 24, ...COLOUR, ...DETAILED, stroke: 2.8, bg: DARK },
];

for (const icon of ICONS) {
  mkdirSync(dirname(icon.file), { recursive: true });
  writeFileSync(icon.file, png(icon.size, render(icon)));
  console.log(icon.file);
}

const favicon = join(WEB, 'src/favicon.ico');
const tile = { color: DARK, radius: 14 };
writeFileSync(
  favicon,
  ico(
    [16, 32].map((size) => ({
      size,
      data: png(size, render({ size, padding: 0, ...COLOUR, ...BOLD, stroke: size === 16 ? 4.4 : 3.8, tile })),
    })),
  ),
);
console.log(favicon);
