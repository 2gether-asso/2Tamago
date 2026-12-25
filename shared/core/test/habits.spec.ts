import { describe, expect, it } from 'vitest';
import {
  applyAction,
  badHabitChance,
  createPet,
  dietOf,
  gameHours,
  simulate,
  withRules,
  type Habit,
  type PetState,
  type Stage,
} from '../src/index.js';
import { rulesOverridesBody } from '../src/contracts/index.js';

/** Bad habits every time, unless a test says otherwise. */
const always = withRules({ habitChance: 1, habitDisciplinedChance: 1 });
const never = withRules({ habitChance: 0, habitDisciplinedChance: 0 });
const off = withRules({ habitAloneHours: 0 });
const HOUR = gameHours(always, 1);
/** 10:00, far from any bedtime. */
const NOON = Date.UTC(2026, 0, 2, 10);

function pet(stage: Stage = 'adult', changes: Partial<PetState> = {}, at = NOON): PetState {
  const state = createPet({ name: 'Pompon', species: 'mochi', color: 200, now: at }, always);
  return {
    ...state,
    stage,
    stageStartedAt: state.simulatedAt,
    stats: { satiety: 80, happiness: 80, energy: 80, hygiene: 80, health: 100, discipline: 0 },
    nextPoopAt: at + 1000 * HOUR,
    nextTantrumAt: at + 1000 * HOUR,
    ...changes,
  };
}

const run = (state: PetState, hours: number, rules = always) =>
  simulate(state, state.simulatedAt + hours * HOUR, rules);

const habitsOf = (result: ReturnType<typeof simulate>, kind: Habit) =>
  result.events.filter((e) => e.type === 'habit' && e.data?.kind === kind);

const hungry = (changes: Partial<PetState> = {}, stage: Stage = 'adult') =>
  pet(stage, {
    bowl: 2,
    stats: { satiety: 35.1, happiness: 80, energy: 80, hygiene: 80, health: 100, discipline: 0 },
    ...changes,
  });

describe('snacking', () => {
  it.each(['adult', 'elder'] as const)('has an %s pick at its ration', (stage) => {
    const state = hungry({}, stage);
    const snack = run(state, 0.25);
    const meal = run(state, 0.25, never);
    expect(habitsOf(snack, 'snack')).toHaveLength(1);
    expect(snack.state.bowl).toBe(1);
    expect(meal.state.bowl).toBe(1);
    expect(meal.state.stats.satiety - snack.state.stats.satiety).toBeCloseTo(
      always.freeMealSatiety - always.snackSatiety,
    );
    expect(snack.state.weight - meal.state.weight).toBeCloseTo(1);
    expect(snack.state.diet).toEqual(['sweet']);
  });

  it('leaves the young and a pet someone just saw to eat properly', () => {
    for (const state of [
      hungry({}, 'teen'),
      hungry({ lastInteractionAt: NOON - HOUR }),
      hungry({ lightsOff: true }, 'adult'),
    ]) {
      expect(habitsOf(run(state, 0.25), 'snack')).toHaveLength(0);
    }
    expect(habitsOf(run(hungry(), 0.25, off), 'snack')).toHaveLength(0);
  });

  it('never makes food out of an empty bowl', () => {
    const state = hungry({ bowl: 0 });
    expect(run(state, 0.25).state.stats.satiety).toBe(run(state, 0.25, never).state.stats.satiety);
  });

  it('does not make the pet overweight', () => {
    const state = hungry({ weight: always.overweightThreshold - 1 });
    expect(run(state, 0.25).state.weight).toBeLessThanOrEqual(always.overweightThreshold);
  });

  it('never unbalances the diet, even with a treat from the owner on top', () => {
    let state = hungry({ bowl: 1 });
    for (let i = 0; i < 6; i++) {
      state = run({ ...state, bowl: 1, stats: { ...state.stats, satiety: 35.1 } }, 0.25).state;
    }
    expect(dietOf(state, always)).not.toBe('unbalanced');
    const treated = applyAction(
      state,
      { type: 'treat', item: 'cookie' },
      state.simulatedAt,
      always,
    ).state;
    expect(dietOf(treated, always)).not.toBe('unbalanced');
  });
});

describe('quick wash', () => {
  const dirty = (changes: Partial<PetState> = {}) =>
    pet('adult', {
      poops: 2,
      stats: { satiety: 80, happiness: 80, energy: 80, hygiene: 40.1, health: 100, discipline: 0 },
      ...changes,
    });

  it('washes a dirty pet on its own, leaving the poops', () => {
    const washed = run(dirty(), 0.25);
    expect(habitsOf(washed, 'wash')).toHaveLength(1);
    expect(washed.state.stats.hygiene).toBeGreaterThan(55);
    expect(washed.state.poops).toBe(2);
  });

  it('happens once a day at most', () => {
    const state = dirty({ poops: 4 });
    expect(habitsOf(run(state, 8), 'wash')).toHaveLength(1);
  });

  it('is not for the young, a pet just seen or a sleeping one', () => {
    for (const state of [
      dirty({ stage: 'child' }),
      dirty({ lastInteractionAt: NOON - HOUR }),
      dirty({ asleep: true }),
    ]) {
      expect(habitsOf(run(state, 0.25), 'wash')).toHaveLength(0);
    }
  });
});

describe('staying up late', () => {
  /** 21:00, an hour before the adult bedtime, tired and unseen. */
  const EVENING = Date.UTC(2026, 0, 2, 21);
  const tired = (changes: Partial<PetState> = {}) =>
    pet(
      'adult',
      {
        stats: { satiety: 90, happiness: 80, energy: 45, hygiene: 90, health: 100, discipline: 0 },
        ...changes,
      },
      EVENING,
    );

  it('holds the light on for a few hours, and says so once', () => {
    const late = run(tired(), 2);
    expect(late.state.lightsOff ?? false).toBe(false);
    expect(late.state.asleep).toBe(false);
    expect(habitsOf(late, 'late')).toHaveLength(1);
    // In bed once the delay is over (bedtime 22:00, plus three hours).
    const after = run(late.state, 2.5);
    expect(after.state.lightsOff).toBe(true);
    expect(after.state.asleep).toBe(true);
    expect(habitsOf(after, 'late')).toHaveLength(0);
  });

  it('does not poop during the hours it stays up', () => {
    const due = tired({ nextPoopAt: EVENING + 2 * HOUR });
    expect(run(due, 3.5).state.poops).toBe(0);
    expect(run(due, 3.5, never).state.poops).toBe(0);
    // Looked after, the same evening would have left one.
    expect(run({ ...due, lastInteractionAt: EVENING }, 3).state.poops).toBe(1);
  });

  it('goes to bed on time when it behaves', () => {
    const early = run(tired(), 2, never);
    expect(early.state.asleep).toBe(true);
    expect(habitsOf(early, 'late')).toHaveLength(0);
  });

  it('does not keep an exhausted or napping pet up', () => {
    const drowsy = tired();
    drowsy.stats.energy = always.drowsyEnergy + 1;
    expect(run(drowsy, 2).state.asleep).toBe(true);
    expect(run(tired({ asleep: true }), 1.25).state.lightsOff).toBe(true);
  });

  it('gives the same result in one call or many', () => {
    const rules = withRules();
    const start = hungry({ poops: 3 });
    const once = simulate(start, start.simulatedAt + 72 * HOUR, rules).state;
    let many = start;
    for (let i = 1; i <= 72 * 4; i++) {
      many = simulate(many, start.simulatedAt + (i * HOUR) / 4, rules).state;
    }
    expect(many).toEqual(once);
  });
});

describe('odds of a bad habit', () => {
  const rules = withRules();
  const state = (discipline: number, helper?: PetState['helper']) => ({
    stats: { ...pet().stats, discipline },
    helper,
  });

  it('are lower for a disciplined pet, and with a retired companion around', () => {
    const helper = { id: 'x', name: 'Papi' };
    expect(badHabitChance(state(0), rules)).toBe(rules.habitChance);
    expect(badHabitChance(state(50), rules)).toBe(rules.habitDisciplinedChance);
    expect(badHabitChance(state(0, helper), rules)).toBeCloseTo(rules.habitChance * 0.5);
    expect(badHabitChance(state(0, { ...helper, neglected: true }), rules)).toBeCloseTo(
      rules.habitChance * 0.75,
    );
  });

  it('give the habit sometimes, not always', () => {
    let snacks = 0;
    for (let i = 0; i < 60; i++) {
      const state = hungry({ name: `Pet ${i}` });
      snacks += habitsOf(simulate(state, state.simulatedAt + HOUR / 4, rules), 'snack').length;
    }
    expect(snacks).toBeGreaterThan(25);
    expect(snacks).toBeLessThan(55);
  });

  it('can be tuned by an admin', () => {
    expect(rulesOverridesBody.safeParse({ habitAloneHours: 0, habitChance: 0.5 }).success).toBe(
      true,
    );
    expect(rulesOverridesBody.safeParse({ habitChance: 2 }).success).toBe(false);
  });
});
