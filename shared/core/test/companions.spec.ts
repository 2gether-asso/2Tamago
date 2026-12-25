import { describe, expect, it } from 'vitest';
import { mostGrownStage } from '../src/index.js';

describe('mostGrownStage', () => {
  it('takes the most grown of the living companions, whatever their order', () => {
    const teen = { status: 'alive', stage: 'teen' } as const;
    const egg = { status: 'alive', stage: 'egg' } as const;
    expect(mostGrownStage([teen, egg])).toBe('teen');
    expect(mostGrownStage([egg, teen])).toBe('teen');
    expect(mostGrownStage([egg])).toBe('egg');
  });

  it('ignores the ones that are gone, and falls back on a baby without any', () => {
    expect(mostGrownStage([{ status: 'gone', stage: 'adult' }])).toBe('baby');
    expect(mostGrownStage([])).toBe('baby');
  });
});
