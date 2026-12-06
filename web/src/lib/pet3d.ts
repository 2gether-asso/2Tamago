/**
 * The rules of the 3D companion, kept apart from `three` itself (which is loaded on demand): how
 * big each age looks, what each species adds to the round body, and how the pet moves with its
 * mood. Pure functions of data, so they can be tested without WebGL.
 */
import type { Mood, Species, Stage } from '@2tamago/core';

/** Overall size and body proportions of each age (babies are small and round). */
export const STAGE_LOOK: Record<Stage, { size: number; wide: number; tall: number }> = {
  egg: { size: 0.8, wide: 0.8, tall: 1.05 },
  baby: { size: 0.6, wide: 1.1, tall: 0.92 },
  child: { size: 0.75, wide: 1.05, tall: 0.97 },
  teen: { size: 0.88, wide: 0.96, tall: 1.05 },
  adult: { size: 1, wide: 1, tall: 1 },
  elder: { size: 0.95, wide: 1.06, tall: 0.94 },
};

/** A part added to the body: a sphere or a cone, placed around a body of radius 1. */
export interface Feature {
  shape: 'sphere' | 'cone';
  position: readonly [number, number, number];
  scale: readonly [number, number, number];
  /** Tilt around the z axis, in radians (ears lean out). */
  tilt?: number;
  /** `shade` is a darker tone of the coat. */
  tone?: 'body' | 'shade';
}

const ear = (side: 1 | -1, tilt: number, height = 0.5, width = 0.2): Feature => ({
  shape: 'cone',
  position: [0.55 * side, 0.95, 0],
  scale: [width, height, width],
  tilt: -tilt * side,
  tone: 'shade',
});

/** What distinguishes each species from the plain blob (species are cosmetic only). */
export const SPECIES_FEATURES: Record<Species, readonly Feature[]> = {
  mochi: [],
  pyon: [ear(1, 0.25, 1.1, 0.16), ear(-1, 0.25, 1.1, 0.16)],
  kumo: [
    { shape: 'sphere', position: [-0.7, 0.55, 0], scale: [0.45, 0.4, 0.45], tone: 'body' },
    { shape: 'sphere', position: [0.7, 0.5, 0], scale: [0.5, 0.42, 0.5], tone: 'body' },
    { shape: 'sphere', position: [0, 0.95, 0], scale: [0.5, 0.4, 0.5], tone: 'body' },
  ],
  koro: [
    { shape: 'sphere', position: [-0.78, 0.4, 0], scale: [0.22, 0.45, 0.3], tone: 'shade' },
    { shape: 'sphere', position: [0.78, 0.4, 0], scale: [0.22, 0.45, 0.3], tone: 'shade' },
    { shape: 'sphere', position: [0, -0.1, 0.95], scale: [0.2, 0.15, 0.15], tone: 'shade' },
  ],
  nyao: [
    ear(1, 0.15, 0.4, 0.28),
    ear(-1, 0.15, 0.4, 0.28),
    { shape: 'cone', position: [0, -0.4, -1], scale: [0.12, 0.8, 0.12], tilt: 1.2, tone: 'shade' },
  ],
  toge: [
    { shape: 'cone', position: [0, 1, -0.1], scale: [0.2, 0.45, 0.2], tone: 'shade' },
    {
      shape: 'cone',
      position: [0.5, 0.85, -0.2],
      scale: [0.2, 0.4, 0.2],
      tilt: -0.6,
      tone: 'shade',
    },
    {
      shape: 'cone',
      position: [-0.5, 0.85, -0.2],
      scale: [0.2, 0.4, 0.2],
      tilt: 0.6,
      tone: 'shade',
    },
  ],
  kame: [{ shape: 'sphere', position: [0, 0.2, -0.45], scale: [0.95, 0.7, 0.8], tone: 'shade' }],
};

export interface Pose {
  /** Height offset of the body, in body radii. */
  y: number;
  /** Vertical squash (1 = round). */
  squash: number;
  /** Sideways sway, in radians. */
  sway: number;
  /** How open the eyes are, 0 (closed) to 1. */
  eyeOpen: number;
}

/** How the pet moves after `seconds` of animation in a mood: it breathes, hops or droops. */
export function poseAt(mood: Mood, seconds: number): Pose {
  const breath = Math.sin(seconds * 2);
  switch (mood) {
    case 'sleeping':
      return { y: 0, squash: 1 - 0.03 * Math.sin(seconds * 0.9), sway: 0, eyeOpen: 0 };
    case 'happy': {
      const hop = Math.abs(Math.sin(seconds * 4));
      return {
        y: hop * 0.35,
        squash: 1 - 0.12 * (1 - hop),
        sway: Math.sin(seconds * 2) * 0.12,
        eyeOpen: 1,
      };
    }
    case 'calling': {
      const hop = Math.abs(Math.sin(seconds * 6));
      return { y: hop * 0.2, squash: 1, sway: Math.sin(seconds * 8) * 0.18, eyeOpen: 1 };
    }
    case 'sad':
    case 'sick':
      return { y: -0.05, squash: 0.9 + 0.02 * breath, sway: 0, eyeOpen: 0.6 };
    default:
      return { y: 0, squash: 1 + 0.03 * breath, sway: Math.sin(seconds * 0.7) * 0.04, eyeOpen: 1 };
  }
}

/** Whether to try the 3D view at all (reduced motion and missing WebGL keep the flat sprite). */
export function can3d(win: Pick<Window, 'matchMedia'> & { document: Document }): boolean {
  if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    const canvas = win.document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
