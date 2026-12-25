import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createPet,
  gameHours,
  needsDisciplineHelp,
  simulate,
  withRules,
  type PetState,
} from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 1, 8);
const h = (hours: number) => gameHours(rules, hours);

function child(): PetState {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: T0 }, rules);
  const pet = simulate(egg, T0 + h(0.2 + rules.stageHours.baby!), rules).state;
  return {
    ...pet,
    stage: 'child',
    asleep: false,
    lightsOff: false,
    stats: { ...pet.stats, discipline: 0, energy: 100, satiety: 100, happiness: 80 },
  };
}

describe('discipline help', () => {
  it('waits a full day before offering help to a pet that was never disciplined', () => {
    const pet = child();
    expect(
      needsDisciplineHelp(pet, pet.simulatedAt + h(rules.disciplineHelpHours - 1), rules),
    ).toBe(false);
    expect(
      needsDisciplineHelp(pet, pet.simulatedAt + h(rules.disciplineHelpHours + 1), rules),
    ).toBe(true);
  });

  it('is never offered to a baby, an egg, a disciplined pet or one on vacation', () => {
    const pet = child();
    const later = pet.simulatedAt + h(100);
    expect(needsDisciplineHelp({ ...pet, stage: 'baby' }, later, rules)).toBe(false);
    expect(needsDisciplineHelp({ ...pet, stage: 'egg' }, later, rules)).toBe(false);
    expect(
      needsDisciplineHelp({ ...pet, stats: { ...pet.stats, discipline: 60 } }, later, rules),
    ).toBe(false);
    expect(needsDisciplineHelp({ ...pet, vacationSince: pet.simulatedAt }, later, rules)).toBe(
      false,
    );
  });

  it('restarts the wait when the discipline goes up, even if it stays low (a stagnating pet)', () => {
    const pet = child();
    expect(needsDisciplineHelp(pet, pet.simulatedAt + h(30), rules)).toBe(true);
    const now = pet.simulatedAt + h(1);
    const trained = applyAction(pet, { type: 'train', trick: 'sit' }, now, rules).state;
    expect(trained.disciplineRaisedAt).toBe(now);
    expect(trained.stats.discipline).toBeLessThan(rules.disciplineHelpBelow);
    expect(needsDisciplineHelp(trained, now + h(1), rules)).toBe(false);
    expect(needsDisciplineHelp(trained, now + h(rules.disciplineHelpHours + 1), rules)).toBe(true);
  });
});
