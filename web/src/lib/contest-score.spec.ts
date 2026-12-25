import { describe, expect, it } from 'vitest';
import { scorePercent } from './contest-score.ts';

describe('scorePercent', () => {
  it('gives the share of the maximum', () => {
    expect(scorePercent(0, 400)).toBe(0);
    expect(scorePercent(100, 400)).toBe(25);
    expect(scorePercent(200, 200)).toBe(100);
  });

  it('never shows 100 below the maximum', () => {
    expect(scorePercent(399, 400)).toBe(99);
    expect(scorePercent(199, 200)).toBe(99);
  });

  it('stays within 0 and 100', () => {
    expect(scorePercent(500, 400)).toBe(100);
    expect(scorePercent(-1, 400)).toBe(0);
  });
});
