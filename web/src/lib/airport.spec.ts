import { describe, expect, it } from 'vitest';
import { ageInDays, DESTINATION_KEYS, flightOf } from './airport.ts';

describe('airport', () => {
  it('derives a stable flight from the pet id', () => {
    const id = '0b7e6c1e-4c53-4f0e-9d53-5a1c3f1b2a10';
    expect(flightOf(id)).toEqual(flightOf(id));
    expect(flightOf(id).number).toMatch(/^TM-\d{4}$/);
    expect(flightOf(id).destination).toBeLessThan(DESTINATION_KEYS.length);
    expect(flightOf(`${id}x`)).not.toEqual(flightOf(id));
  });

  it('counts at least one day of life', () => {
    expect(ageInDays(0, 1000)).toBe(1);
    expect(ageInDays(0, 3 * 86_400_000)).toBe(3);
  });
});
