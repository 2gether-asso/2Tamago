import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createPet,
  frayFactor,
  isDefiant,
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

describe('defiant adults', () => {
  const defiantAdult = (bond: number): PetState => ({
    ...pet('adult'),
    bond,
    consolidated: undefined,
  });
  const quiet = (state: PetState): PetState => ({
    ...state,
    nextTantrumAt: Number.MAX_SAFE_INTEGER,
    nextPoopAt: Number.MAX_SAFE_INTEGER,
    stats: { ...state.stats, satiety: 100, happiness: 100, hygiene: 100 },
  });

  it('is defiant only as an adult with a poor bond', () => {
    expect(isDefiant(defiantAdult(rules.defiantBond - 1), rules)).toBe(true);
    expect(isDefiant(defiantAdult(rules.defiantBond), rules)).toBe(false);
    expect(isDefiant({ ...pet('teen'), bond: 0 }, rules)).toBe(false);
  });

  it('makes mischief now and then, and stops when the bond is good', () => {
    const state = quiet(defiantAdult(5));
    const lived = simulate(state, state.simulatedAt + h(40), rules);
    const mischief = lived.events.filter((e) => e.type === 'mischief');
    expect(mischief.length).toBeGreaterThanOrEqual(3);
    for (const e of mischief) expect(['mess', 'spill', 'sulk']).toContain(e.data?.kind);

    const fond = quiet(defiantAdult(80));
    expect(
      simulate(fond, fond.simulatedAt + h(40), rules).events.some((e) => e.type === 'mischief'),
    ).toBe(false);
  });

  it('dirties itself on purpose, without adding a poop', () => {
    let state = quiet(defiantAdult(5));
    let messes = 0;
    // Four days, in 5 minute steps.
    for (let i = 0; i < 4 * 24 * 12; i++) {
      const next = simulate(state, state.simulatedAt + h(1 / 12), rules);
      if (next.events.some((e) => e.data?.kind === 'mess')) {
        messes++;
        expect(state.stats.hygiene - next.state.stats.hygiene).toBeGreaterThan(8);
      }
      expect(next.state.poops).toBe(0);
      state = next.state;
    }
    expect(messes).toBeGreaterThan(0);
  });

  it('does no mischief while asleep or away, and is predictable', () => {
    const state = quiet({ ...defiantAdult(5), asleep: true });
    const slept = simulate({ ...state, lightsOff: true }, state.simulatedAt + h(3), {
      ...rules,
      night: { ...rules.night, startHour: 0, endHour: 0 },
    });
    expect(slept.events.some((e) => e.type === 'mischief')).toBe(false);
    const awake = quiet(defiantAdult(5));
    const a = simulate(awake, awake.simulatedAt + h(20), rules).events;
    const b = simulate(awake, awake.simulatedAt + h(20), rules).events;
    expect(a).toEqual(b);
  });

  it('only half listens when trained', () => {
    const good = quiet({ ...defiantAdult(80) });
    const bad = quiet({ ...defiantAdult(5) });
    const train = (state: PetState) =>
      applyAction(state, { type: 'train', trick: 'sit' }, state.simulatedAt, rules).state.tricks
        .sit;
    expect(train(bad)).toBeLessThan(train(good));
  });
});

describe('making peace', () => {
  const defiant = (bond = 5): PetState => ({ ...pet('adult'), bond, consolidated: undefined });
  const act = (state: PetState, at = state.simulatedAt) =>
    applyAction(state, { type: 'reconcile' }, at, rules).state;
  const codeOf = (fn: () => unknown) => {
    try {
      fn();
    } catch (error) {
      return (error as { code?: string }).code;
    }
    return undefined;
  };

  it('warms the bond and the mood of a defiant pet', () => {
    const before = defiant();
    const after = act(before);
    expect(after.bond).toBe(before.bond + rules.reconcileBond);
    expect(after.stats.happiness).toBeGreaterThanOrEqual(before.stats.happiness);
  });

  it('is only for a pet that holds a grudge, with a wait between two tries', () => {
    expect(codeOf(() => act(defiant(80)))).toBe('not_defiant');
    expect(codeOf(() => act({ ...pet('teen'), bond: 0 }))).toBe('not_defiant');
    const first = act(defiant());
    expect(codeOf(() => act(first, first.simulatedAt + h(1)))).toBe('reconcile_cooldown');
    expect(
      act(first, first.simulatedAt + h(rules.reconcileCooldownHours + 0.1)).bond,
    ).toBeGreaterThan(first.bond);
  });

  it('stops being defiant after a few tries, and holds off mischief meanwhile', () => {
    let state = defiant(5);
    let at = state.simulatedAt;
    let tries = 0;
    while (isDefiant(state, rules) && tries < 10) {
      state = { ...state, stats: { ...state.stats, energy: 100, satiety: 100 } };
      state = applyAction(state, { type: 'reconcile' }, at, rules).state;
      at += h(rules.reconcileCooldownHours + 0.5);
      tries++;
    }
    expect(isDefiant(state, rules)).toBe(false);
    expect(tries).toBeGreaterThan(1);
    expect(tries).toBeLessThan(10);
  });
});
