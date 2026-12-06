import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createPet,
  frayFactor,
  gameHours,
  simulate,
  tantrumDelayHours,
  withRules,
  type PetState,
  type Stage,
  type Temperament,
} from '../src/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 1, 8);
const h = (hours: number) => gameHours(rules, hours);

function pet(stage: Stage, temperament: Temperament = 'sturdy'): PetState {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: T0 }, rules);
  const base = simulate(egg, T0 + h(0.2), rules).state;
  return {
    ...base,
    stage,
    asleep: false,
    traits: { temperament, pattern: 'plain', eyes: 'round' },
    stats: { ...base.stats, discipline: 60, energy: 100, satiety: 100, happiness: 100 },
    bond: 60,
    stageStartedAt: base.simulatedAt,
  };
}

/** What a pet of this stage loses in `hours` of nothing happening (stats held up, no tantrum). */
function frayed(stage: Stage, hours: number) {
  const start = pet(stage);
  const calm = {
    ...start,
    nextTantrumAt: Number.MAX_SAFE_INTEGER,
    nextPoopAt: Number.MAX_SAFE_INTEGER,
  };
  const end = simulate(calm, calm.simulatedAt + h(hours), rules).state;
  return { discipline: start.stats.discipline - end.stats.discipline, bond: start.bond - end.bond };
}

describe('maturity', () => {
  it('frays discipline and bond faster in the young than in the adult', () => {
    const child = frayed('child', 5);
    const adult = frayed('adult', 5);
    expect(child.discipline).toBeGreaterThan(adult.discipline);
    expect(child.bond).toBeGreaterThan(adult.bond);
    expect(adult.discipline).toBeGreaterThan(0);
    expect(frayFactor({ stage: 'child' }, rules)).toBeGreaterThan(
      frayFactor({ stage: 'adult' }, rules),
    );
  });

  it('consolidates a share of discipline and bond when the pet becomes an adult', () => {
    const teen = pet('teen');
    teen.stageStartedAt = teen.simulatedAt - h(rules.stageHours.teen! * 2);
    const grown = simulate(teen, teen.simulatedAt + h(1), rules).state;
    expect(grown.stage).toBe('adult');
    expect(grown.consolidated?.discipline).toBeCloseTo(60 * rules.consolidationShare, 0);
    expect(grown.consolidated?.bond).toBeCloseTo(60 * rules.consolidationShare, 0);
  });

  it('never lets an adult fall below what it consolidated', () => {
    const adult = { ...pet('adult'), consolidated: { discipline: 30, bond: 40 } };
    const calm = {
      ...adult,
      nextTantrumAt: Number.MAX_SAFE_INTEGER,
      nextPoopAt: Number.MAX_SAFE_INTEGER,
    };
    const much = simulate(calm, calm.simulatedAt + h(2000), {
      ...rules,
      departureEnabled: false,
    }).state;
    expect(much.stats.discipline).toBeGreaterThanOrEqual(30);
    expect(much.bond).toBeGreaterThanOrEqual(40);
  });

  it('spaces the tantrums of an adult more, except for a prankster', () => {
    expect(tantrumDelayHours(pet('adult'), rules)).toBeGreaterThan(
      tantrumDelayHours(pet('teen'), rules),
    );
    const prankAdult = tantrumDelayHours(pet('adult', 'prankster'), rules);
    const prankTeen = tantrumDelayHours(pet('teen', 'prankster'), rules);
    expect(prankAdult).toBe(prankTeen);
  });

  it('schedules the next tantrum with the stage once one is answered', () => {
    const adult = pet('adult');
    const calling = { ...adult, tantrumSince: adult.simulatedAt };
    const done = applyAction(calling, { type: 'scold' }, adult.simulatedAt, rules).state;
    const gap = done.nextTantrumAt - adult.simulatedAt;
    expect(gap).toBeGreaterThanOrEqual(h(tantrumDelayHours(adult, rules)) - h(1));
  });
});
