import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createPet,
  gameHours,
  isBedtime,
  isNight,
  simulate,
  withRules,
  type OwnerAction,
  type PetState,
} from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 5, 7);
const h = (hours: number) => gameHours(rules, hours);

function hatched(): PetState {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: T0, seed: 7 }, rules);
  return simulate(egg, T0 + h(0.2), rules).state;
}

function tryAct(pet: PetState, action: OwnerAction, at: number): PetState {
  try {
    return applyAction(pet, action, at, rules).state;
  } catch {
    return pet;
  }
}

/**
 * A casual owner: a few short visits a day, the same handful of taps each time. The balance
 * should reward regular short visits, not constant presence.
 */
function casualLife(
  hours: number[],
  days: number,
  {
    fillBowl = false,
    discipline = true,
    trainings = 1,
    skipDay = (): boolean => false,
  }: {
    fillBowl?: boolean;
    discipline?: boolean;
    trainings?: number;
    skipDay?: (day: number) => boolean;
  } = {},
): PetState {
  let pet = hatched();
  const day0 = Math.floor(T0 / h(24)) * h(24);
  for (let d = 0; d < days; d++) {
    if (skipDay(d)) continue;
    for (const hour of hours) {
      const t = day0 + h(24 * d + hour);
      pet = simulate(pet, t, rules).state;
      if (pet.asleep && !isNight(rules, t, pet.stage)) pet = tryAct(pet, { type: 'wake' }, t);
      if (discipline && pet.tantrumSince !== null) pet = tryAct(pet, { type: 'scold' }, t);
      for (let i = 0; i < 4 && pet.sickSince !== null; i++) {
        pet = tryAct(pet, { type: 'medicine' }, t);
      }
      pet = tryAct(pet, { type: 'clean' }, t);
      for (let i = 0; i < 4; i++) pet = tryAct(pet, { type: 'feed' }, t);
      if (fillBowl) pet = tryAct(pet, { type: 'fillBowl' }, t);
      pet = tryAct(pet, { type: 'play', score: 2 }, t);
      for (let i = 1; i <= 4; i++) pet = tryAct(pet, { type: 'caress' }, t + i * 20_000);
      for (let i = 0; discipline && i < trainings; i++) {
        pet = tryAct(pet, { type: 'train', trick: i % 2 ? 'spin' : 'sit' }, t + 100_000 + i);
      }
      if (isNight(rules, t, pet.stage)) pet = tryAct(pet, { type: 'lights', on: false }, t);
    }
  }
  return pet;
}

describe('balance for short, regular visits', () => {
  it('lets four short visits a day raise a radiant companion', () => {
    const pet = casualLife([8, 12.5, 19, 21.5], 11);
    expect(pet.stage).toBe('adult');
    expect(pet.form).toBe('radiant');
    expect(pet.careMistakes).toBe(0);
  });

  it('keeps two visits a day (bowl filled, a little training) out of the rascal branch', () => {
    const pet = casualLife([8, 19], 11, { fillBowl: true, trainings: 2 });
    expect(pet.stage).toBe('adult');
    expect(pet.form).not.toBe('rascal');
  });

  it('still turns a companion that is never trained nor scolded into a rascal', () => {
    const pet = casualLife([8, 12.5, 19, 21.5], 11, { discipline: false });
    expect(pet.stage).toBe('adult');
    expect(pet.form).toBe('rascal');
  });
});

/**
 * An owner who comes once every 24 hours (ticket #240), at the same hour, with the same routine:
 * it wakes the pet if needed, cares for it, fills the bowl and tucks it in when it may. Returns
 * what went wrong while it was alone.
 */
function onceADay(
  hour: number,
  seed: number,
  days: number,
  grownUp?: 'adult' | 'elder',
  bond = 60,
) {
  const day0 = Math.floor(T0 / h(24)) * h(24);
  const start = day0 + h(hour);
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: start, seed }, rules);
  const care = (pet: PetState, t: number): PetState => {
    if (pet.asleep) pet = tryAct(pet, { type: 'wake' }, t);
    if (pet.tantrumSince !== null) pet = tryAct(pet, { type: 'scold' }, t);
    for (let i = 0; i < 4 && pet.sickSince !== null; i++) {
      pet = tryAct(pet, { type: 'medicine' }, t);
    }
    pet = tryAct(pet, { type: 'clean' }, t);
    for (let i = 0; i < 4; i++) pet = tryAct(pet, { type: 'feed' }, t);
    pet = tryAct(pet, { type: 'fillBowl' }, t);
    pet = tryAct(pet, { type: 'play', score: 2 }, t);
    for (let i = 1; i <= 4; i++) pet = tryAct(pet, { type: 'caress' }, t + i * 20_000);
    if (isBedtime(rules, t, pet.stage)) pet = tryAct(pet, { type: 'lights', on: false }, t);
    return pet;
  };
  let born = simulate(egg, start + h(0.2), rules).state;
  if (grownUp) born = { ...born, stage: grownUp, stageStartedAt: born.simulatedAt, bond };
  let pet = care(born, start + h(0.2));
  const found = { starving: 0, collapsed: 0, infected: 0, ill: 0 };
  for (let d = 1; d <= days && pet.status === 'alive'; d++) {
    const t = start + h(24 * d);
    const alone = simulate(pet, t, rules);
    for (const event of alone.events) {
      if (event.type === 'fell_asleep' && event.data?.exhausted) found.collapsed++;
      if (event.type === 'fell_ill') found.ill++;
      if (event.type === 'fell_ill' && event.data?.illness === 'infection') found.infected++;
    }
    if (alone.state.stats.satiety <= 0) found.starving++;
    pet = care(alone.state, t);
  }
  return { ...found, status: pet.status };
}

describe('one visit a day', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  it.each([8, 13, 19])(
    'leaves no hunger, exhaustion nor infection to find, visiting at %i:00',
    (hour) => {
      for (const seed of seeds) {
        expect({ seed, ...onceADay(hour, seed, 14) }).toEqual({
          seed,
          starving: 0,
          collapsed: 0,
          infected: 0,
          ill: expect.any(Number),
          status: 'alive',
        });
      }
    },
  );

  // Grown-ups have their habits when nobody is around (see `habits.ts`), and those with a bond
  // under `defiantBond` their mischief too (see `mischiefTick`): neither may make them ill.
  it.each([
    ['adult', 60],
    ['elder', 60],
    ['adult', 0],
    ['elder', 0],
  ] as const)('stays harmless for an %s on its own (bond %i)', (stage, bond) => {
    for (const hour of [8, 13, 19]) {
      for (const seed of seeds) {
        expect({ hour, seed, ...onceADay(hour, seed, 10, stage, bond) }).toMatchObject({
          starving: 0,
          collapsed: 0,
          ill: 0,
          status: 'alive',
        });
      }
    }
  });

  it('keeps the pet alive for a late visitor too, who finds it asleep', () => {
    for (const seed of seeds) {
      const late = onceADay(22, seed, 14);
      expect(late).toMatchObject({ status: 'alive', starving: 0, collapsed: 0 });
    }
  });
});

/**
 * Measurements of the current numbers for owners who skip days (same routine per visit as the
 * regular ones). They pin what the game does today so that a change of numbers shows up here;
 * they are not a statement of what it should do.
 */
describe('survival on irregular schedules (measured, not a target)', () => {
  it('survives one missed day', () => {
    const pet = casualLife([8, 19], 7, { fillBowl: true, skipDay: (d) => d === 3 });
    expect(pet.status).toBe('alive');
  });

  it('survives a missed day in four with four visits on the others', () => {
    const pet = casualLife([8, 12.5, 19, 21.5], 14, { skipDay: (d) => d % 4 === 3 });
    expect(pet.status).toBe('alive');
  });

  it('survives two visits a day, with or without the bowl', () => {
    for (const fillBowl of [false, true]) {
      expect(casualLife([8, 19], 12, { fillBowl }).status).toBe('alive');
    }
  });

  it('still loses a pet that is left for good', () => {
    const pet = casualLife([8, 19], 14, { fillBowl: true, skipDay: (d) => d >= 3 });
    const later = simulate(pet, pet.simulatedAt + h(24 * 10), rules).state;
    expect(later.status).toBe('gone');
  });
});

describe('tantrums and discipline', () => {
  it('waits hours for an answer before counting a tantrum as ignored', () => {
    const pet = { ...hatched(), stage: 'child' as const, tantrumSince: null };
    pet.stats.discipline = 50;
    pet.nextTantrumAt = pet.simulatedAt + h(0.1);
    const calling = simulate(pet, pet.simulatedAt + h(2.5), rules).state;
    expect(calling.tantrumSince).not.toBeNull();
    const ignored = simulate(calling, calling.tantrumSince! + h(rules.tantrumWindowHours), rules);
    expect(ignored.events.map((e) => e.type)).toContain('attention_ignored');
    expect(ignored.state.stats.discipline).toBeCloseTo(
      50 - rules.tantrumIgnoredDiscipline - rules.disciplineDecayPerHour * 3.25,
      0,
    );
  });

  it('builds discipline through training', () => {
    const pet = { ...hatched(), stage: 'child' as const };
    pet.stats.discipline = 10;
    const trained = applyAction(pet, { type: 'train', trick: 'sit' }, pet.simulatedAt, rules);
    expect(trained.state.stats.discipline).toBe(10 + rules.trainDiscipline);
  });
});

describe('caresses', () => {
  it('strengthen the bond from the first caresses of the day only', () => {
    let pet = { ...hatched(), bond: 0 };
    let at = pet.simulatedAt;
    for (let i = 0; i < rules.caressBondPerDay + 5; i++) {
      at += rules.caressCooldownSeconds * 1000;
      pet = applyAction(pet, { type: 'caress' }, at, rules).state;
    }
    expect(pet.bond).toBe(rules.caressBondPerDay);
    // Still a cheer-up after the cap.
    pet.stats.happiness = 50;
    at += rules.caressCooldownSeconds * 1000;
    expect(applyAction(pet, { type: 'caress' }, at, rules).state.stats.happiness).toBe(53);
    // A new day, new hearts.
    const yesterday = { ...pet, affection: { day: pet.affection!.day - 1, count: 99 } };
    at += rules.caressCooldownSeconds * 1000;
    const today = applyAction(yesterday, { type: 'caress' }, at, rules).state;
    expect(today.bond).toBe(rules.caressBondPerDay + 1);
  });

  it('train the charm, from the same first caresses of the day', () => {
    let pet = hatched();
    let at = pet.simulatedAt;
    for (let i = 0; i < rules.caressBondPerDay + 5; i++) {
      at += rules.caressCooldownSeconds * 1000;
      pet = applyAction(pet, { type: 'caress' }, at, rules).state;
    }
    expect(pet.rpg?.xp.charm).toBe(rules.caressBondPerDay * rules.caressCharmXp);
  });
});

describe('the bowl', () => {
  it('feeds the pet by itself when it gets hungry, one ration at a time', () => {
    let pet = hatched();
    pet.stats.satiety = 45;
    pet = applyAction(pet, { type: 'fillBowl' }, pet.simulatedAt, rules).state;
    expect(pet.bowl).toBe(rules.bowlCapacity);
    const later = simulate(pet, pet.simulatedAt + h(3), rules);
    const meals = later.events.filter((e) => e.type === 'ate_from_bowl');
    expect(meals).toHaveLength(1);
    expect(later.state.bowl).toBe(rules.bowlCapacity - 1);
    expect(later.state.stats.satiety).toBeGreaterThanOrEqual(rules.bowlHungerSatiety);
    // Without a bowl, the same pet would be hungry by now.
    const without = simulate({ ...pet, bowl: 0 }, pet.simulatedAt + h(3), rules).state;
    expect(without.stats.satiety).toBeLessThan(rules.bowlHungerSatiety);
  });

  it('refuses to be filled when full, and waits while the pet sleeps', () => {
    let pet = hatched();
    pet = applyAction(pet, { type: 'fillBowl' }, pet.simulatedAt, rules).state;
    expect(() => applyAction(pet, { type: 'fillBowl' }, pet.simulatedAt, rules)).toThrowError(
      expect.objectContaining({ code: 'bowl_full' }),
    );
    const asleep = { ...pet, asleep: true, lightsOff: true };
    asleep.stats.satiety = 20;
    const next = simulate(asleep, pet.simulatedAt + h(0.5), rules).state;
    expect(next.bowl).toBe(rules.bowlCapacity);
  });
});

describe('tucking in early', () => {
  it('lets the lights go off a few hours before bedtime, and the pet sleeps until morning', () => {
    const day0 = Math.floor(T0 / h(24)) * h(24);
    const pet = { ...hatched(), stage: 'adult' as const };
    pet.stats.energy = 100;
    const bedtime = rules.night.stages.adult!.startHour;
    const tooEarly = day0 + h(bedtime - rules.night.tuckInHours - 1);
    expect(isBedtime(rules, tooEarly, 'adult')).toBe(false);
    expect(() =>
      applyAction(
        simulate(pet, tooEarly, rules).state,
        { type: 'lights', on: false },
        tooEarly,
        rules,
      ),
    ).toThrowError(expect.objectContaining({ code: 'not_night' }));

    const early = day0 + h(bedtime - 2);
    const tucked = applyAction(
      simulate(pet, early, rules).state,
      { type: 'lights', on: false },
      early,
      rules,
    ).state;
    const night = simulate(tucked, day0 + h(bedtime + 4), rules).state;
    expect(night.asleep).toBe(true);
    expect(night.lightsOff).toBe(true);
    const morning = simulate(night, day0 + h(24 + rules.night.stages.adult!.endHour + 1), rules);
    expect(morning.state.asleep).toBe(false);
    expect(morning.state.lightsOff).toBe(false);
  });
});
