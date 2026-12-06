import { SPECIES, STAGES } from '@2tamago/core';
import { describe, expect, it } from 'vitest';
import { poseAt, SPECIES_FEATURES, STAGE_LOOK } from './pet3d.ts';

describe('3D companion', () => {
  it('knows the look of every stage, growing from baby to adult', () => {
    for (const stage of STAGES) expect(STAGE_LOOK[stage].size).toBeGreaterThan(0);
    expect(STAGE_LOOK.baby.size).toBeLessThan(STAGE_LOOK.child.size);
    expect(STAGE_LOOK.child.size).toBeLessThan(STAGE_LOOK.teen.size);
    expect(STAGE_LOOK.teen.size).toBeLessThan(STAGE_LOOK.adult.size);
  });

  it('gives every species a finite set of parts (mochi is the plain blob)', () => {
    for (const species of SPECIES) {
      for (const f of SPECIES_FEATURES[species]) {
        for (const n of [...f.position, ...f.scale]) expect(Number.isFinite(n)).toBe(true);
        for (const n of f.scale) expect(n).toBeGreaterThan(0);
      }
      if (species !== 'mochi') expect(SPECIES_FEATURES[species].length).toBeGreaterThan(0);
    }
    expect(SPECIES_FEATURES.mochi).toHaveLength(0);
  });

  it('closes the eyes of a sleeping pet and keeps it on the ground', () => {
    for (const t of [0, 1, 2.5, 7]) {
      const pose = poseAt('sleeping', t);
      expect(pose.eyeOpen).toBe(0);
      expect(pose.y).toBe(0);
    }
  });

  it('makes a happy pet hop higher than a calm one', () => {
    const peak = (mood: Parameters<typeof poseAt>[0]) =>
      Math.max(...Array.from({ length: 200 }, (_, i) => poseAt(mood, i / 20).y));
    expect(peak('happy')).toBeGreaterThan(peak('ok'));
    expect(peak('happy')).toBeGreaterThan(0.2);
  });

  it('droops when sad or sick, and moves the same way every time', () => {
    expect(poseAt('sad', 1).y).toBeLessThan(0);
    expect(poseAt('sick', 3).eyeOpen).toBeLessThan(1);
    expect(poseAt('happy', 1.234)).toEqual(poseAt('happy', 1.234));
  });
});
