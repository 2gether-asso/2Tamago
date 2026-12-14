import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createPet,
  gameHours,
  GameError,
  HAIRS,
  PATTERNS,
  simulate,
  traitsOf,
  withRules,
} from '../src/index.js';
import { ownerActionBody } from '../src/contracts/index.js';

const rules = withRules();
const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: 0 }, rules);
const pet = simulate(egg, gameHours(rules, 6), rules).state;
const at = pet.simulatedAt;

describe('style: pattern and hair', () => {
  it('lets the owner pick any pattern and any hair, keeping the other traits', () => {
    const before = traitsOf(pet);
    for (const pattern of PATTERNS) {
      for (const hair of HAIRS) {
        const { state } = applyAction(pet, { type: 'style', pattern, hair }, at, rules);
        expect(state.traits).toEqual({ ...before, pattern, hair });
      }
    }
  });

  it('survives the next simulation', () => {
    const styled = applyAction(pet, { type: 'style', pattern: 'stripes', hair: 'long' }, at, rules);
    const later = simulate(styled.state, at + gameHours(rules, 3), rules).state;
    expect(later.traits?.pattern).toBe('stripes');
    expect(later.traits?.hair).toBe('long');
  });

  it('refuses unknown looks, and an egg', () => {
    const bad = { type: 'style', pattern: 'plaid', hair: 'none' } as never;
    expect(() => applyAction(pet, bad, at, rules)).toThrow(GameError);
    expect(() =>
      applyAction(egg, { type: 'style', pattern: 'plain', hair: 'none' }, 0, rules),
    ).toThrow(GameError);
  });

  it('is an owner choice the contract validates', () => {
    expect(
      ownerActionBody.safeParse({ type: 'style', pattern: 'spots', hair: 'bob' }).success,
    ).toBe(true);
    expect(
      ownerActionBody.safeParse({ type: 'style', pattern: 'plaid', hair: 'bob' }).success,
    ).toBe(false);
  });
});
