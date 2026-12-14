import { describe, expect, it } from 'vitest';
import {
  checkScore,
  INTENSITIES,
  markerAt,
  SWEEP_MS,
  sweepMs,
  TARGET_HALF_WIDTH,
  targetHalfWidth,
} from './skillcheck.ts';

describe('skill check', () => {
  it('moves the marker back and forth between 0 and 1', () => {
    expect(markerAt(0, 1000)).toBe(0);
    expect(markerAt(500, 1000)).toBeCloseTo(0.5);
    expect(markerAt(1000, 1000)).toBeCloseTo(1);
    expect(markerAt(1500, 1000)).toBeCloseTo(0.5);
    expect(markerAt(2000, 1000)).toBeCloseTo(0);
    expect(markerAt(2500, 1000)).toBeCloseTo(0.5);
  });

  it('scores by how close to the centre the marker is stopped', () => {
    const half = 0.2;
    expect(checkScore(0.5, half)).toBe(3);
    expect(checkScore(0.5 + half * 0.3, half)).toBe(3);
    expect(checkScore(0.5 - half * 0.6, half)).toBe(2);
    expect(checkScore(0.5 + half * 0.95, half)).toBe(1);
    expect(checkScore(0.5 + half * 1.2, half)).toBe(0);
    expect(checkScore(0, half)).toBe(0);
  });

  it('gets harder as the trick improves', () => {
    for (let level = 1; level < TARGET_HALF_WIDTH.length; level++) {
      expect(TARGET_HALF_WIDTH[level]).toBeLessThan(TARGET_HALF_WIDTH[level - 1]!);
      expect(SWEEP_MS[level]).toBeLessThan(SWEEP_MS[level - 1]!);
    }
  });

  it('is slower and more forgiving when the effort is gentler', () => {
    for (const level of [0, 1, 2, 3] as const) {
      const [gentle, normal, intense] = INTENSITIES;
      expect(sweepMs(level, gentle)).toBeGreaterThan(sweepMs(level, normal));
      expect(sweepMs(level, normal)).toBeGreaterThan(sweepMs(level, intense));
      expect(targetHalfWidth(level, gentle)).toBeGreaterThan(targetHalfWidth(level, normal));
      expect(targetHalfWidth(level, normal)).toBeGreaterThan(targetHalfWidth(level, intense));
      // The hardest effort is the former, unchanged challenge.
      expect(sweepMs(level, intense)).toBe(SWEEP_MS[level]);
    }
  });
});
