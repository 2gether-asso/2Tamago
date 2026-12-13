import { describe, expect, it } from 'vitest';
import { createPet, gameHours, simulate, withRules, type PetState } from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 1);
const h = (hours: number) => gameHours(rules, hours);

function hatched(): PetState {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: T0 }, rules);
  return simulate(egg, T0 + h(0.2), rules).state;
}

/** A pet whose hunger has been ignored for long enough to count, but is otherwise healthy. */
function ignored(at: number): PetState {
  const pet = hatched();
  return {
    ...pet,
    simulatedAt: at,
    stats: { ...pet.stats, satiety: 0, health: 100 },
    needs: { ...pet.needs, hunger: { since: at - h(2), counted: true } },
  };
}

describe('neglect meter', () => {
  it('stays at zero for a pet that is looked after', () => {
    const pet = hatched();
    expect(simulate(pet, pet.simulatedAt + h(0.5), rules).state.neglect ?? 0).toBe(0);
  });

  it('grows while a need is ignored, and drains once it is not', () => {
    const pet = ignored(T0 + h(1));
    const worse = simulate(pet, pet.simulatedAt + h(4), rules).state;
    expect(worse.neglect).toBeGreaterThan(0);
    const fed = {
      ...worse,
      stats: { ...worse.stats, satiety: 100 },
      needs: { ...worse.needs, hunger: null },
    };
    const better = simulate(fed, fed.simulatedAt + h(1), rules).state;
    expect(better.neglect).toBeLessThan(worse.neglect ?? 0);
  });

  it('makes the pet leave when full, even with health left', () => {
    const pet = { ...ignored(T0 + h(1)), neglect: rules.neglectLeaveHours - 0.5 };
    const { state, events } = simulate(pet, pet.simulatedAt + h(1), rules);
    expect(state.status).toBe('gone');
    expect(state.stats.health).toBeGreaterThan(50);
    expect(events.find((e) => e.type === 'departed')?.data).toEqual({ cause: 'neglect' });
  });

  it('does nothing when switched off or when departure is disabled', () => {
    for (const override of [{ neglectLeaveHours: 0 }, { departureEnabled: false }]) {
      const r = withRules(override);
      const pet = { ...ignored(T0 + h(1)), neglect: 1000 };
      expect(simulate(pet, pet.simulatedAt + h(1), r).state.status).toBe('alive');
    }
  });

  it('is deterministic whatever the call frequency', () => {
    const pet = ignored(T0 + h(1));
    const once = simulate(pet, pet.simulatedAt + h(6), rules).state;
    let step = pet;
    for (let i = 1; i <= 6; i++) step = simulate(step, pet.simulatedAt + h(i), rules).state;
    expect(step.neglect).toBeCloseTo(once.neglect ?? 0, 6);
  });
});
