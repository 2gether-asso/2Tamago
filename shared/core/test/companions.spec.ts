import { describe, expect, it } from 'vitest';
import {
  assertCanOpenSecondPlace,
  assertCanReplaceEntry,
  assertCanSetOff,
  assertDistinctName,
  assertHelperFree,
  companionPlaces,
  DEFAULT_RULES,
  freePlace,
  mostGrownStage,
  SECOND_PLACE_ITEM,
  withRules,
} from '../src/index.js';

describe('mostGrownStage', () => {
  it('takes the most grown of the living companions, whatever their order', () => {
    const teen = { status: 'alive', stage: 'teen' } as const;
    const egg = { status: 'alive', stage: 'egg' } as const;
    expect(mostGrownStage([teen, egg])).toBe('teen');
    expect(mostGrownStage([egg, teen])).toBe('teen');
    expect(mostGrownStage([egg])).toBe('egg');
  });

  it('ignores the ones that are gone, and falls back on a baby without any', () => {
    expect(mostGrownStage([{ status: 'gone', stage: 'adult' }])).toBe('baby');
    expect(mostGrownStage([])).toBe('baby');
  });
});

describe('the second place', () => {
  const open = withRules({ secondPetEnabled: true });
  const bought = { [SECOND_PLACE_ITEM]: 1 };

  it('takes both the purchase and the rule', () => {
    expect(companionPlaces(bought, open)).toBe(2);
    expect(companionPlaces({}, open)).toBe(1);
    expect(companionPlaces(bought, withRules({ secondPetEnabled: false }))).toBe(1);
  });

  it('is off until the web app can show two companions', () => {
    expect(DEFAULT_RULES.secondPetEnabled).toBe(false);
  });

  it('opens to who raised an adult, then or now', () => {
    expect(() => assertCanOpenSecondPlace([{ stage: 'child' }, { stage: 'teen' }])).toThrow(
      expect.objectContaining({ code: 'second_pet_locked' }),
    );
    expect(() => assertCanOpenSecondPlace([{ stage: 'baby' }, { stage: 'adult' }])).not.toThrow();
    expect(() => assertCanOpenSecondPlace([{ stage: 'elder' }])).not.toThrow();
  });

  it('gives a new egg the lowest free place, within the number of places', () => {
    expect(freePlace([], 1)).toBe(1);
    expect(freePlace([1], 1)).toBeNull();
    expect(freePlace([1], 2)).toBe(2);
    expect(freePlace([2], 2)).toBe(1);
    expect(freePlace([1, 2], 2)).toBeNull();
    // Without the second place, the companion of the second one still counts.
    expect(freePlace([2], 1)).toBeNull();
  });
});

describe('rules between companions', () => {
  const code = (value: string) => expect.objectContaining({ code: value });

  it('refuses the same name, whatever the case and the accents', () => {
    expect(() => assertDistinctName([{ name: 'Éclair' }], ' eclair ')).toThrow(code('same_name'));
    expect(() => assertDistinctName([{ name: 'Éclair' }], 'Praline')).not.toThrow();
  });

  it('lets one companion out at a time, until the walk is over', () => {
    const out = { outing: { startedAt: 0, endsAt: 1000, zone: 'meadow' as const } };
    expect(() => assertCanSetOff([out], 500)).toThrow(code('already_walking'));
    expect(() => assertCanSetOff([out], 1001)).not.toThrow();
    expect(() => assertCanSetOff([{ outing: null }], 500)).not.toThrow();
  });

  it('has a retired companion help one pet at a time', () => {
    const helped = { helper: { id: 'old', name: 'Old' } };
    expect(() => assertHelperFree([helped], 'old')).toThrow(code('helper_busy'));
    expect(() => assertHelperFree([helped], 'other')).not.toThrow();
    expect(() => assertHelperFree([{}], 'old')).not.toThrow();
  });

  it('keeps a contest entry on a living companion', () => {
    expect(() => assertCanReplaceEntry({ status: 'alive' })).toThrow(code('already_entered'));
    expect(() => assertCanReplaceEntry({ status: 'retired' })).not.toThrow();
  });
});
