/**
 * The skill check of a training session: a marker sweeps across a bar, the player stops it inside
 * the target. The better a trick is already known, the narrower the target (practice makes the
 * lesson harder, not just longer). Pure, so it can be tested without a browser. The result (0 to
 * 3) is the `check` of the `train` action.
 */

/** Half-width of the target (the bar is 0 to 1, the target is centred on 0.5), per trick level. */
export const TARGET_HALF_WIDTH = [0.2, 0.16, 0.12, 0.09] as const;

/** One way across the bar takes this long, per trick level (faster as the trick improves). */
export const SWEEP_MS = [1400, 1200, 1000, 850] as const;

/**
 * The owner's choice of effort sets the pace: a gentle session is slow and forgiving (and teaches
 * less, see the engine's `rules.trainGain`), an intense one is the full challenge.
 */
export const INTENSITY_SLOWDOWN = { gentle: 1.6, normal: 1.25, intense: 1 } as const;
export const INTENSITY_WIDENING = { gentle: 1.3, normal: 1.1, intense: 1 } as const;

export type Intensity = keyof typeof INTENSITY_SLOWDOWN;
/** The efforts offered to the owner, from the gentlest. */
export const INTENSITIES = ['gentle', 'normal', 'intense'] as const satisfies readonly Intensity[];

/** Half-width of the target for a trick level and an effort. */
export function targetHalfWidth(level: 0 | 1 | 2 | 3, intensity: Intensity): number {
  return TARGET_HALF_WIDTH[level] * INTENSITY_WIDENING[intensity];
}

/** Time of one way across the bar for a trick level and an effort. */
export function sweepMs(level: 0 | 1 | 2 | 3, intensity: Intensity): number {
  return SWEEP_MS[level] * INTENSITY_SLOWDOWN[intensity];
}

/** Marker position in [0, 1] after `elapsedMs`: back and forth, starting from the left. */
export function markerAt(elapsedMs: number, sweepMs: number): number {
  const phase = (elapsedMs / sweepMs) % 2;
  return phase <= 1 ? phase : 2 - phase;
}

/** 3 in the heart of the target, 2 in the middle part, 1 on its edge, 0 outside. */
export function checkScore(position: number, halfWidth: number): 0 | 1 | 2 | 3 {
  const distance = Math.abs(position - 0.5);
  if (distance <= halfWidth * 0.35) return 3;
  if (distance <= halfWidth * 0.7) return 2;
  if (distance <= halfWidth) return 1;
  return 0;
}
