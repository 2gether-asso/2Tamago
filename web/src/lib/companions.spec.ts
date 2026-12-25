import { describe, expect, it } from 'vitest';
import { canAdopt, hasUnusedPlace, selectCompanion, shownCompanions } from './companions.ts';

const alive = (id: string) => ({ id, state: { status: 'alive' as const } });
const gone = (id: string) => ({ id, state: { status: 'gone' as const } });
const ids = (companions: { id: string }[]) => companions.map((companion) => companion.id);

describe('companions', () => {
  it('lets a player adopt while a place is free', () => {
    expect(canAdopt([], 1)).toBe(true);
    expect(canAdopt([gone('a')], 1)).toBe(true);
    expect(canAdopt([alive('a')], 1)).toBe(false);
    expect(canAdopt([alive('a')], 2)).toBe(true);
    expect(canAdopt([alive('a'), alive('b')], 2)).toBe(false);
  });

  it('offers a new egg for a place nobody lived in', () => {
    expect(hasUnusedPlace([alive('a')], 2)).toBe(true);
    expect(hasUnusedPlace([alive('a'), gone('b')], 2)).toBe(false);
  });

  it('shows a farewell only while its place can be taken again', () => {
    expect(ids(shownCompanions([gone('a')], 1))).toEqual(['a']);
    expect(ids(shownCompanions([alive('a'), gone('b')], 2))).toEqual(['a', 'b']);
    // The second place was closed: the living one is all there is to see.
    expect(ids(shownCompanions([gone('a'), alive('b')], 1))).toEqual(['b']);
  });

  it('keeps the choice, and falls back on the first place', () => {
    const both = [alive('a'), alive('b')];
    expect(selectCompanion(both, 'b')?.id).toBe('b');
    expect(selectCompanion(both, 'old')?.id).toBe('a');
    expect(selectCompanion(both, null)?.id).toBe('a');
    expect(selectCompanion([], 'a')).toBeNull();
  });
});
