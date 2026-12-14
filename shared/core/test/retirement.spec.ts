import { describe, expect, it } from 'vitest';
import {
  applyAction,
  applyHeirloom,
  createPet,
  gameHours,
  heirloomOf,
  isNeglected,
  withRules,
  HEIRLOOM,
  type PetState,
} from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 10, 9, 9);

/** A well-kept elder, ready to retire. */
function elder(): PetState {
  const base = createPet({ name: 'Doyenne', species: 'mochi', color: 1, seed: 3, now: T0 }, rules);
  return {
    ...base,
    stage: 'elder',
    form: 'radiant',
    stats: { satiety: 90, happiness: 90, energy: 80, hygiene: 90, health: 100, discipline: 60 },
    bond: 80,
    traits: { ...base.traits!, longevity: 0.8 },
  };
}
const retire = (state: PetState) =>
  applyAction(state, { type: 'retire' }, state.simulatedAt, rules);

describe('retirement', () => {
  it('detects a neglected companion: sick, an ignored need or a low vital stat', () => {
    expect(isNeglected(elder(), rules)).toBe(false);
    expect(isNeglected({ ...elder(), sickSince: T0 }, rules)).toBe(true);
    const need = { since: T0, counted: true };
    expect(isNeglected({ ...elder(), needs: { ...elder().needs, hunger: need } }, rules)).toBe(
      true,
    );
    const low = { ...elder().stats, hygiene: rules.retireWellbeingMin - 1 };
    expect(isNeglected({ ...elder(), stats: low }, rules)).toBe(true);
  });

  it('freezes a healthy companion as it is', () => {
    const before = elder();
    const { state } = retire(before);
    expect(state.status).toBe('retired');
    expect(state.retiredNeglected).toBeUndefined();
    expect(state.stats).toEqual(before.stats);
    expect(state.bond).toBe(before.bond);
    expect(heirloomOf(state)?.neglected).toBeUndefined();
  });

  it('applies the malus to a neglected one, and clears the sickness', () => {
    const before = { ...elder(), sickSince: T0, illness: 'infection' as const };
    const { state } = retire(before);
    const f = rules.retireNeglectFactor;
    expect(state.retiredNeglected).toBe(true);
    expect(state.sickSince).toBeNull();
    expect(state.stats.happiness).toBe(Math.round(90 * f));
    expect(state.stats.health).toBe(Math.round(100 * f));
    expect(state.stats.discipline).toBe(Math.round(60 * f));
    expect(state.bond).toBe(Math.round(80 * f));
    expect(state.traits?.longevity).toBeCloseTo(0.8 * f);
    expect(state.stats.satiety).toBe(90);
  });

  it('hands down less, and a shorter life, from a neglected companion', () => {
    const heirloom = heirloomOf(retire({ ...elder(), sickSince: T0 }).state)!;
    expect(heirloom.neglected).toBe(true);
    const next = createPet(
      { name: 'Next', species: 'mochi', color: 1, seed: 9, now: T0, heirloom },
      rules,
    );
    const plain = createPet({ name: 'Next', species: 'mochi', color: 1, seed: 9, now: T0 }, rules);
    expect(next.bond).toBe(Math.round(HEIRLOOM.bond * rules.retireNeglectFactor));
    expect(next.traits!.longevity).toBeCloseTo(
      plain.traits!.longevity! * rules.retireNeglectFactor,
    );
    const trick = { ...heirloom, bonus: 'tricks' as const };
    applyHeirloom(plain, trick, rules);
    expect(plain.tricks.sit).toBe(HEIRLOOM.trickProgress * rules.retireNeglectFactor);
  });

  it('gives a smaller stay bonus when the host retired neglected', () => {
    const pet = { ...elder(), stage: 'child' as const, stats: { ...elder().stats, happiness: 10 } };
    const stay = (hostNeglected: boolean) => {
      const away = applyAction(
        pet,
        { type: 'startStay', host: 'old', hostNeglected },
        pet.simulatedAt,
        rules,
      ).state;
      const hours = gameHours(rules, rules.stayBonusMinHours);
      return applyAction(away, { type: 'endVacation' }, away.vacationSince! + hours, rules).state;
    };
    const full = stay(false).stats.happiness - 10;
    const part = stay(true).stats.happiness - 10;
    expect(part).toBeCloseTo(full * rules.retireNeglectFactor, 0);
    expect(part).toBeGreaterThan(0);
  });
});
