import { describe, expect, it } from 'vitest';
import { createPet, gameHours, simulate, withRules, type PetState } from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 1);
const h = (hours: number) => gameHours(rules, hours);

/** Sick since `T0 + 1h`, otherwise well looked after (full stats, nothing to eat or clean). */
function sick(): PetState {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: T0 }, rules);
  const pet = simulate(egg, T0 + h(0.2), rules).state;
  return {
    ...pet,
    simulatedAt: T0 + h(1),
    sickSince: T0 + h(1),
    illness: 'infection',
    stats: { ...pet.stats, health: 100 },
  };
}

const reminders = (events: { type: string }[]) => events.filter((e) => e.type === 'sick_long');

describe('long sickness reminder', () => {
  it('stays quiet at first, then fires once after sickReminderHours', () => {
    const pet = sick();
    expect(
      reminders(simulate(pet, pet.simulatedAt + h(rules.sickReminderHours - 1), rules).events),
    ).toHaveLength(0);
    const first = simulate(pet, pet.simulatedAt + h(rules.sickReminderHours + 0.5), rules);
    expect(reminders(first.events)).toEqual([
      expect.objectContaining({ data: { illness: 'infection' } }),
    ]);
    const later = simulate(first.state, first.state.simulatedAt + h(2), rules);
    expect(reminders(later.events)).toHaveLength(0);
  });

  it('is not sent for a pet that was cured in time', () => {
    const pet = { ...sick(), sickSince: null, illness: null };
    expect(reminders(simulate(pet, pet.simulatedAt + h(10), rules).events)).toHaveLength(0);
  });

  it('can be switched off', () => {
    const off = withRules({ sickReminderHours: 0 });
    const pet = sick();
    expect(reminders(simulate(pet, pet.simulatedAt + h(10), off).events)).toHaveLength(0);
  });
});
