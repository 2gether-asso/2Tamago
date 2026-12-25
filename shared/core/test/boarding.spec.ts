import { describe, expect, it } from 'vitest';
import {
  actionCoinCost,
  applyAction,
  createPet,
  gameHours,
  GameError,
  simulate,
  withRules,
  type PetState,
} from '../src/index.js';
import { rulesOverridesBody } from '../src/contracts/index.js';

const rules = withRules();
const HOUR = gameHours(rules, 1);
const START = Date.UTC(2026, 0, 2, 12);

function adult(name = 'Pompon'): PetState {
  const state = createPet({ name, species: 'mochi', color: 200, now: START }, rules);
  return {
    ...state,
    stage: 'adult',
    form: 'gentle',
    stats: { satiety: 50, happiness: 50, energy: 50, hygiene: 50, health: 80, discipline: 40 },
    bond: 30,
    poops: 2,
    nextPoopAt: START + 8 * HOUR,
    nextTantrumAt: START + 10 * HOUR,
  };
}

const board = (state = adult()) =>
  applyAction(state, { type: 'startBoarding' }, START, rules).state;

describe('week-end at the boarding house', () => {
  it('costs coins and pauses the pet: no stat is lost', () => {
    expect(actionCoinCost(adult(), { type: 'startBoarding' }, rules)).toBe(250);
    const away = simulate(board(), START + 47 * HOUR, rules).state;
    expect(away.vacationSince).toBe(START);
    expect(away.stats).toEqual(adult().stats);
  });

  it('ends by itself after 48 hours, with gains and a clean pet', () => {
    const { state, events } = simulate(board(), START + 48 * HOUR, rules);
    expect(state.vacationSince).toBeNull();
    expect(state.vacationBoarding).toBeUndefined();
    expect(state.stats).toMatchObject({
      satiety: 70,
      happiness: 80,
      energy: 80,
      hygiene: 90,
      health: 90,
    });
    expect(state.bond).toBe(35);
    expect(state.poops).toBe(0);
    expect(events[0]).toEqual({
      type: 'vacation_ended',
      at: START + 48 * HOUR,
      data: { automatic: true, boarding: true },
    });
  });

  it('gives a share of the gains when the pet comes home early', () => {
    const { state, events } = applyAction(
      board(),
      { type: 'endVacation' },
      START + 12 * HOUR,
      rules,
    );
    expect(state.stats.happiness).toBe(57.5);
    expect(events.filter((event) => event.type === 'boarding_find')).toEqual([]);
  });

  it('brings walk items back, the same ones however it is simulated', () => {
    const finds = (name: string) =>
      simulate(board(adult(name)), START + 48 * HOUR, rules).events.filter(
        (event) => event.type === 'boarding_find',
      );
    const names = Array.from({ length: 40 }, (_, i) => `Pet ${i}`);
    expect(names.some((name) => finds(name).length > 0)).toBe(true);
    expect(names.every((name) => finds(name).length <= 2)).toBe(true);
    for (const name of names) expect(finds(name)).toEqual(finds(name));
    const lucky = names.find((name) => finds(name).length > 0)!;
    const steps = simulate(board(adult(lucky)), START + 30 * HOUR, rules).state;
    expect(simulate(steps, START + 48 * HOUR, rules).events.slice(1)).toEqual(finds(lucky));
  });

  it('can be bought once a week, apart from the free vacation', () => {
    const home = simulate(board(), START + 48 * HOUR, rules).state;
    expect(home.vacationEndedAt).toBeUndefined();
    expect(
      applyAction(home, { type: 'startVacation' }, START + 49 * HOUR, rules).state.vacationSince,
    ).toBe(START + 49 * HOUR);
    const back: PetState = { ...adult(), boardedAt: START - 167 * HOUR };
    expect(() => board(back)).toThrow(new GameError('boarding_cooldown'));
    expect(board({ ...adult(), boardedAt: START - 168 * HOUR }).vacationBoarding).toBe(true);
  });

  it('can be tuned by an admin', () => {
    expect(rulesOverridesBody.safeParse({ boardingPrice: 100 }).success).toBe(true);
    expect(rulesOverridesBody.safeParse({ boardingGains: { bond: 2 } }).success).toBe(true);
    expect(rulesOverridesBody.safeParse({ boardingHours: 0 }).success).toBe(false);
  });
});
