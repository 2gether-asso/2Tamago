import { describe, expect, it } from 'vitest';
import {
  actionCoinCost,
  applyAction,
  bowlCapacityOf,
  createPet,
  gameHours,
  installUpgrades,
  isUnique,
  ITEMS,
  simulate,
  tradeProblem,
  withRules,
  type PetState,
} from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 5, 8);

function hatched(): PetState {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: T0, seed: 7 }, rules);
  return simulate(egg, T0 + gameHours(rules, 0.2), rules).state;
}

describe('shop upgrades', () => {
  it('are bought once and cannot be traded', () => {
    expect(ITEMS.bigger_bowl.price).toBe(200);
    expect(isUnique('bigger_bowl')).toBe(true);
    expect(tradeProblem({ bigger_bowl: 1 }, {})).toBe('not_tradeable');
    expect(tradeProblem({ cookie: 1 }, { bigger_bowl: 1 })).toBe('not_tradeable');
  });

  it('are written on the pet from the inventory of its owner', () => {
    const pet = hatched();
    installUpgrades(pet, { bigger_bowl: 1 });
    expect(pet.upgrades).toEqual(['bigger_bowl']);
    installUpgrades(pet, {});
    expect(pet.upgrades).toBeUndefined();
  });
});

describe('the bigger bowl', () => {
  it('holds four rations instead of two, each paid for', () => {
    const pet = hatched();
    expect(bowlCapacityOf(pet, rules)).toBe(2);
    installUpgrades(pet, { bigger_bowl: 1 });
    expect(bowlCapacityOf(pet, rules)).toBe(4);
    expect(actionCoinCost(pet, { type: 'fillBowl' }, rules)).toBe(4 * rules.rationPrice);
    const filled = applyAction(pet, { type: 'fillBowl' }, pet.simulatedAt, rules).state;
    expect(filled.bowl).toBe(4);
    expect(() => applyAction(filled, { type: 'fillBowl' }, pet.simulatedAt, rules)).toThrowError(
      expect.objectContaining({ code: 'bowl_full' }),
    );
  });

  it('can be topped up when bought with a full plain bowl', () => {
    const pet = { ...hatched(), bowl: 2 };
    installUpgrades(pet, { bigger_bowl: 1 });
    expect(actionCoinCost(pet, { type: 'fillBowl' }, rules)).toBe(2 * rules.rationPrice);
  });

  it('never holds less than the plain bowl', () => {
    const pet = { ...hatched(), upgrades: ['bigger_bowl' as const] };
    expect(bowlCapacityOf(pet, withRules({ bowlCapacity: 6 }))).toBe(6);
  });
});

describe('the vacuum robot', () => {
  /** Hygiene lost in two hours with two poops on the floor. */
  const lost = (pet: PetState, poops: number) => {
    const before: PetState = { ...pet, poops, nextPoopAt: Number.MAX_SAFE_INTEGER };
    const after = simulate(before, before.simulatedAt + gameHours(rules, 2), rules).state;
    return before.stats.hygiene - after.stats.hygiene;
  };

  it('halves the dirt from poops, and only that', () => {
    const plain = hatched();
    const equipped = hatched();
    installUpgrades(equipped, { vacuum_robot: 1 });
    const base = lost(plain, 0);
    expect(lost(equipped, 0)).toBeCloseTo(base, 6);
    expect(lost(equipped, 2) - base).toBeCloseTo((lost(plain, 2) - base) / 2, 6);
    expect(lost(plain, 2)).toBeGreaterThan(base);
  });

  it('costs 300 coins', () => {
    expect(ITEMS.vacuum_robot.price).toBe(300);
    expect(isUnique('vacuum_robot')).toBe(true);
  });
});
