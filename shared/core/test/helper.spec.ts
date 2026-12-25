import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createPet,
  gameHours,
  GameError,
  simulate,
  withRules,
  type PetState,
  type Stage,
} from '../src/index.js';
import { ownerActionBody, rulesOverridesBody } from '../src/contracts/index.js';

const rules = withRules();
const HOUR = gameHours(rules, 1);
const START = Date.UTC(2026, 0, 2, 9);
const HOST = '0b0a5b9c-6f0e-4b87-9f55-7a3c0c0d6a11';

function pet(stage: Stage): PetState {
  const state = createPet({ name: 'Pompon', species: 'mochi', color: 200, now: START }, rules);
  return {
    ...state,
    stage,
    stats: { satiety: 80, happiness: 80, energy: 80, hygiene: 80, health: 100, discipline: 40 },
    nextPoopAt: START + 100 * HOUR,
    nextTantrumAt: START + 100 * HOUR,
  };
}

const invite = (state: PetState, hostNeglected = false) =>
  applyAction(
    state,
    { type: 'inviteHelper', host: HOST, hostName: 'Papi', hostNeglected },
    START,
    rules,
  ).state;

/** Satiety lost in two hours. */
const lost = (state: PetState) =>
  state.stats.satiety - simulate(state, START + 2 * HOUR, rules).state.stats.satiety;

describe('retired helper', () => {
  it.each(['baby', 'child', 'teen'] as const)('takes 40% of the decay of a %s', (stage) => {
    expect(lost(invite(pet(stage)))).toBeCloseTo(lost(pet(stage)) * 0.6, 6);
  });

  it.each(['adult', 'elder'] as const)('takes only 15% of the decay of an %s', (stage) => {
    expect(lost(invite(pet(stage)))).toBeCloseTo(lost(pet(stage)) * 0.85, 6);
  });

  it('slows every need, not only hunger', () => {
    const alone = simulate(pet('child'), START + 2 * HOUR, rules).state.stats;
    const helped = simulate(invite(pet('child')), START + 2 * HOUR, rules).state.stats;
    for (const need of ['satiety', 'happiness', 'energy', 'hygiene'] as const) {
      expect(helped[need]).toBeGreaterThan(alone[need]);
    }
  });

  it('does half the job when it retired neglected', () => {
    expect(lost(invite(pet('child'), true))).toBeCloseTo(lost(pet('child')) * 0.8, 6);
  });

  it('comes one at a time, and can be sent home', () => {
    const helped = invite(pet('child'));
    expect(helped.helper).toEqual({ id: HOST, name: 'Papi' });
    expect(() => invite(helped)).toThrow(new GameError('has_helper'));
    const alone = applyAction(helped, { type: 'dismissHelper' }, START, rules).state;
    expect(alone.helper).toBeUndefined();
    expect(() => applyAction(alone, { type: 'dismissHelper' }, START, rules)).toThrow(
      new GameError('no_helper'),
    );
  });

  it('leaves the client nothing to decide but who comes, and lets an admin tune it', () => {
    expect(
      ownerActionBody.parse({ type: 'inviteHelper', host: HOST, hostNeglected: false }),
    ).toEqual({ type: 'inviteHelper', host: HOST });
    expect(rulesOverridesBody.safeParse({ helperYoungRelief: 0.5 }).success).toBe(true);
    expect(rulesOverridesBody.safeParse({ helperAdultRelief: 1 }).success).toBe(false);
  });
});
