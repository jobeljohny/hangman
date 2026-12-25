// The gallows figure, drawn the same by the web and mobile apps. A light curved stand, a thin rope and a
// heavier, softly curved figure whose parts are drawn in like pen strokes, one per wrong guess.
// Coordinates are in a 200x230 box; the outstretched arm reaches x 178.

/** Length of the quadratic curve from `a` through control `c` to `b`, sampled. */
function quadLength(a: [number, number], c: [number, number], b: [number, number]): number {
  let length = 0;
  let [px, py] = a;
  for (let i = 1; i <= 32; i++) {
    const t = i / 32;
    const u = 1 - t;
    const x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0];
    const y = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1];
    length += Math.hypot(x - px, y - py);
    [px, py] = [x, y];
  }
  return length;
}

const HEAD_R = 22;

export interface GallowsPart {
  /** SVG path data. */
  d: string;
  /** Path length, for drawing it in with a stroke dash. */
  length: number;
}

export const GALLOWS_ART = {
  width: 200,
  height: 230,
  /** A short foot, and the post bending into the beam in one stroke. */
  frame: { d: 'M34 214h40M54 214V44q0-22 22-22h76', strokeWidth: 3.5 },
  rope: { d: 'M150 22v26', strokeWidth: 2.5 },
  /** Where the rope is tied: the figure swings about this point. */
  pivot: { x: 150, y: 22 },
  /**
   * On the last life the figure starts swinging, a little nervously, and keeps going once the round
   * is lost: either side of still by `deg`, one full swing every `ms`.
   */
  swing: { deg: 3, ms: 1_600 },
  bodyStrokeWidth: 5,
  /** Head, torso, arms, legs: in drawing order, one per wrong guess. */
  parts: [
    // The head starts at the top, where the rope meets it.
    { d: `M150 48a${HEAD_R} ${HEAD_R} 0 1 1 0 44a${HEAD_R} ${HEAD_R} 0 1 1 0-44`, length: 2 * Math.PI * HEAD_R },
    { d: 'M150 92v62', length: 62 },
    { d: 'M150 106q-12 16-28 30', length: quadLength([150, 106], [138, 122], [122, 136]) },
    { d: 'M150 106q12 16 28 30', length: quadLength([150, 106], [162, 122], [178, 136]) },
    { d: 'M150 154q-6 24-22 44', length: quadLength([150, 154], [144, 178], [128, 198]) },
    { d: 'M150 154q6 24 22 44', length: quadLength([150, 154], [156, 178], [172, 198]) },
  ] satisfies GallowsPart[],
  /** X eyes, shown once the round is lost. */
  eyes: { d: 'M140 64l6 6m0-6l-6 6M154 64l6 6m0-6l-6 6', strokeWidth: 2.5 },
} as const;

/** Whether the figure swings: on the last life, and once the round is lost. */
export function gallowsSwinging(wrong: number, max: number): boolean {
  return max > 1 && wrong >= max - 1;
}

/** How many body parts show after `wrong` of `max` wrong guesses (the figure has six). */
export function gallowsPartsShown(wrong: number, max: number): number {
  const count = GALLOWS_ART.parts.length;
  return Math.min(count, Math.round((wrong / Math.max(1, max)) * count));
}
