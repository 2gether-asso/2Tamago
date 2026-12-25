import { describe, expect, it } from 'vitest';
import {
  applyAction,
  consultationBill,
  createPet,
  gameHours,
  GameError,
  simulate,
  withRules,
} from '../src/index.js';
import { rulesOverridesBody } from '../src/contracts/index.js';

const rules = withRules();
const T0 = Date.UTC(2026, 0, 1);

function babyPet() {
  const egg = createPet({ name: 'Pompon', species: 'mochi', color: 120, now: T0 }, rules);
  return { ...simulate(egg, T0 + gameHours(rules, 6), rules).state, asleep: false };
}

describe('doctor', () => {
  it.each(['infection', 'indigestion', 'weakness', null] as const)(
    'cures any illness at once (%s)',
    (illness) => {
      const baby = babyPet();
      const sick = { ...baby, sickSince: baby.simulatedAt, illness, medicineDoses: 1 };
      const { state, events } = applyAction(
        sick,
        { type: 'consultation' },
        baby.simulatedAt,
        rules,
      );
      expect(state).toMatchObject({ sickSince: null, illness: null, medicineDoses: 0 });
      expect(state.stats.happiness).toBe(sick.stats.happiness);
      expect(events.at(-1)).toMatchObject({ type: 'cured', data: { illness } });
    },
  );

  it('has nothing to do for a healthy pet', () => {
    const baby = babyPet();
    expect(() => applyAction(baby, { type: 'consultation' }, baby.simulatedAt, rules)).toThrowError(
      new GameError('not_sick'),
    );
  });

  it('bills the common pot first, then the player', () => {
    expect(consultationBill(100, rules)).toEqual({ refund: 30, due: 0 });
    expect(consultationBill(30, rules)).toEqual({ refund: 30, due: 0 });
    expect(consultationBill(12, rules)).toEqual({ refund: 12, due: 18 });
    expect(consultationBill(0, rules)).toEqual({ refund: 0, due: 30 });
  });

  it('has a price the admin can change', () => {
    expect(consultationBill(100, withRules({ consultationPrice: 50 })).refund).toBe(50);
    expect(rulesOverridesBody.safeParse({ consultationPrice: 50 }).success).toBe(true);
    expect(rulesOverridesBody.safeParse({ consultationPrice: -1 }).success).toBe(false);
  });
});
