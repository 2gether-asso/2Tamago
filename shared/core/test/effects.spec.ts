import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createPet,
  energyBurnFactor,
  gameHours,
  simulate,
  withRules,
  type PetState,
} from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 1, 8);
const h = (hours: number) => gameHours(rules, hours);

function awake(): PetState {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: T0 }, rules);
  const pet = simulate(egg, T0 + h(0.2), rules).state;
  return { ...pet, asleep: false, stats: { ...pet.stats, energy: 50 } };
}
const give = (pet: PetState, item: 'coffee' | 'energy_drink', at = pet.simulatedAt) =>
  applyAction(pet, { type: 'treat', item }, at, rules).state;

describe('caffeine', () => {
  it('gives Caffeine I with a coffee and II with an energy drink', () => {
    expect(give(awake(), 'coffee').effects?.caffeine?.level).toBe(1);
    expect(give(awake(), 'energy_drink').effects?.caffeine?.level).toBe(2);
  });

  it('adds one level to a pet that already has some, and restarts the timer', () => {
    const first = give(awake(), 'coffee');
    const later = first.simulatedAt + h(1);
    const second = give(first, 'energy_drink', later);
    expect(second.effects?.caffeine?.level).toBe(2);
    expect(second.effects?.caffeine?.until).toBe(later + h(rules.caffeineHours));
    expect(second.effects?.caffeine?.crash).toBe(4);
  });

  it('is capped at the maximum level', () => {
    let pet = awake();
    for (let i = 0; i < 10; i++) pet = give(pet, 'energy_drink');
    expect(pet.effects?.caffeine?.level).toBe(rules.caffeineMaxLevel);
  });

  it('saves energy while it lasts', () => {
    const plain = awake();
    const wired = give(plain, 'coffee');
    expect(energyBurnFactor(wired, rules)).toBeLessThan(1);
    const base = { ...plain, stats: { ...wired.stats, energy: 50 } };
    const withCoffee = { ...wired, stats: { ...wired.stats, energy: 50 } };
    const to = plain.simulatedAt + h(2);
    expect(simulate(withCoffee, to, rules).state.stats.energy).toBeGreaterThan(
      simulate(base, to, rules).state.stats.energy,
    );
  });

  it('crashes into a fatigue proportional to what the drinks borrowed', () => {
    const coffee = give(awake(), 'coffee');
    const drink = give(awake(), 'energy_drink');
    const after = (pet: PetState) =>
      simulate(pet, pet.simulatedAt + h(rules.caffeineHours + 0.5), rules);
    const c = after(coffee);
    const d = after(drink);
    expect(c.events.some((e) => e.type === 'crashed')).toBe(true);
    expect(c.state.effects?.caffeine).toBeUndefined();
    expect(c.state.effects?.fatigue?.level).toBe(1);
    expect(d.state.effects?.fatigue?.level).toBe(3);
    expect(energyBurnFactor(d.state, rules)).toBeGreaterThan(energyBurnFactor(c.state, rules));
  });

  it('wears off completely in the end', () => {
    const pet = give(awake(), 'energy_drink');
    const far = simulate(pet, pet.simulatedAt + h(rules.caffeineHours + 3 * 2 + 1), {
      ...rules,
    }).state;
    expect(far.effects).toBeUndefined();
  });

  it('does not run while the pet is on vacation', () => {
    const pet = give(awake(), 'coffee');
    const away = applyAction(pet, { type: 'startVacation' }, pet.simulatedAt, rules).state;
    const still = simulate(away, away.simulatedAt + h(10), rules).state;
    expect(still.effects?.caffeine?.level).toBe(1);
  });
});
