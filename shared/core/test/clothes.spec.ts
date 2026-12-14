import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createPet,
  gameHours,
  GameError,
  getItem,
  isForSale,
  isUnique,
  simulate,
  tradeProblem,
  withRules,
} from '../src/index.js';
import { ownerActionBody } from '../src/contracts/index.js';

const rules = withRules();
const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: 0 }, rules);
const pet = simulate(egg, gameHours(rules, 6), rules).state;
const dress = (item: 'cape' | 'ribbon' | null) =>
  applyAction(pet, { type: 'dress', item }, pet.simulatedAt, rules).state;

describe('clothes', () => {
  it('are sold, and kept once', () => {
    for (const id of ['tshirt', 'overalls', 'cape', 'kimono']) {
      expect(getItem(id)?.kind, id).toBe('clothing');
      expect(isForSale(id), id).toBe(true);
      expect(isUnique(id), id).toBe(true);
    }
    expect(tradeProblem({ cape: 2 }, {})).toBe('bad_quantity');
  });

  it('are worn and taken off, next to an accessory', () => {
    const worn = applyAction(pet, { type: 'equip', item: 'hat' }, pet.simulatedAt, rules).state;
    const both = applyAction(worn, { type: 'dress', item: 'cape' }, pet.simulatedAt, rules).state;
    expect(both.outfit).toBe('cape');
    expect(both.equipped).toBe('hat');
    expect(dress(null).outfit).toBeNull();
  });

  it('refuse what is not clothing, and clothes are not accessories', () => {
    expect(() => dress('ribbon')).toThrow(GameError);
    expect(() => applyAction(pet, { type: 'equip', item: 'cape' }, pet.simulatedAt, rules)).toThrow(
      GameError,
    );
  });

  it('are an owner choice the contract accepts', () => {
    expect(ownerActionBody.safeParse({ type: 'dress', item: 'cape' }).success).toBe(true);
  });
});
