import { describe, expect, it } from 'vitest';
import {
  availableTales,
  createPet,
  gameHours,
  RETIRED_TALE_IDS,
  simulate,
  tellTale,
  withRules,
  type PetState,
} from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 1);

function pet(): PetState {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, seed: 7, now: T0 }, rules);
  return simulate(egg, T0 + gameHours(rules, 0.2), rules).state;
}

describe('retired tales', () => {
  it('always has a story to tell, whatever the life it lived', () => {
    const tales = availableTales(pet());
    expect(tales).toEqual([{ id: 'youth' }]);
  });

  it('draws its stories from what it lived', () => {
    const state = pet();
    state.tricks.spin = 80;
    state.form = 'gentle';
    state.rpg = {
      xp: {},
      quests: { hermit: 3, bottle: 1 },
      history: [
        { at: 1, event: 'hermit_meet', zone: 'forest' },
        { at: 2, event: 'hermit_riddle', zone: 'forest' },
        { at: 3, event: 'bottle_found', zone: 'beach' },
      ],
    };
    const tales = availableTales(state);
    expect(tales).toContainEqual({ id: 'trick', trick: 'spin' });
    expect(tales).toContainEqual({ id: 'zone', zone: 'forest' });
    expect(tales).toContainEqual({ id: 'quest', quest: 'hermit' });
    expect(tales).not.toContainEqual({ id: 'quest', quest: 'bottle' });
    expect(tales).toContainEqual({ id: 'form', form: 'gentle' });
    for (const tale of tales) expect(RETIRED_TALE_IDS).toContain(tale.id);
  });

  it('tells the same story for the same seed, and varies with it', () => {
    const state = pet();
    state.form = 'radiant';
    expect(tellTale(state, 4)).toEqual(tellTale(state, 4));
    const told = new Set([0, 1, 2, 3].map((seed) => tellTale(state, seed).id));
    expect(told.size).toBe(2);
  });
});
