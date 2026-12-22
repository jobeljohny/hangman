/**
 * Line art for the duel sign-in gate: two stick figures crossing swords (same stroke style as the
 * title-screen gallows). Geometry only, so the web (inline SVG + CSS keyframes) and the app
 * (react-native-svg + Reanimated) draw and animate the exact same picture in their own theme colours.
 *
 * Coordinates are in the `VIEWBOX` space. The rival is the same figure mirrored: `RIVAL_TRANSFORM`.
 */
export const DUEL_FIGHTERS_ART = {
  width: 240,
  height: 210,
  strokeWidth: 6,
  ground: 'M20 200h200',
  /** One figure (the player, facing right). */
  head: { cx: 60, cy: 58, r: 20 },
  body: 'M60 78v57M60 135l-22 42M60 135l22 42M60 96l-26 20',
  /** The sword arm, rotated around `shoulder` by the clash animation. */
  arm: 'M60 96l30-12',
  /** Blade and crossguard, carried by the sword arm. */
  sword: 'M94 80l34-34M88 74l12 12',
  swordStrokeWidth: 5,
  shoulder: { x: 60, y: 96 },
  /** The spark where the blades meet. */
  spark: 'M120 30v-10M120 66v10M102 48h-10M138 48h10M107 35l-6-6M133 35l6-6',
  sparkStrokeWidth: 3,
  sparkCenter: { x: 120, y: 48 },
} as const;

/** SVG transform that mirrors the figure into the rival on the right. */
export const DUEL_FIGHTERS_RIVAL_TRANSFORM = `translate(${DUEL_FIGHTERS_ART.width} 0) scale(-1 1)`;

/**
 * The clash loop, shared so both apps keep the same rhythm. Angles are degrees in the figure's own
 * (unmirrored) space: negative raises the sword. The rival runs the same loop half a cycle later.
 */
export const DUEL_FIGHTERS_MOTION = {
  cycleMs: 1600,
  /** Cubic-bezier easing over each whole cycle (CSS `ease-in-out` for the arms, `ease-out` for the spark). */
  clashEasing: [0.42, 0, 0.58, 1],
  sparkEasing: [0, 0, 0.58, 1],
  /** [fraction of the cycle, arm angle] */
  clash: [
    [0, 0],
    [0.45, -14],
    [0.6, 3],
    [1, 0],
  ],
  /** [fraction of the cycle, opacity, scale]: flashes just after the player's blow lands. */
  spark: [
    [0, 0, 0.6],
    [0.5, 0, 0.6],
    [0.62, 1, 1],
    [1, 0, 1.25],
  ],
} as const;
