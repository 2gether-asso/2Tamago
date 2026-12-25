/**
 * Which companion the app shows, for a player who may raise two. Pure: `game.svelte.ts` holds the
 * data and the choice.
 */
interface Companion {
  id: string;
  state: { status: 'alive' | 'gone' | 'retired' };
}

const living = (companions: readonly Companion[]) =>
  companions.filter((companion) => companion.state.status === 'alive').length;

/** Whether the player may adopt: they have fewer living companions than places. */
export function canAdopt(companions: readonly Companion[], places: number): boolean {
  return living(companions) < places;
}

/** A place nobody ever lived in: the switcher offers a new egg for it. */
export function hasUnusedPlace(companions: readonly Companion[], places: number): boolean {
  return companions.length < places;
}

/**
 * The companions worth showing: the living ones, and the farewells whose place can take a new egg
 * (one that cannot would stay on screen for good).
 */
export function shownCompanions<T extends Companion>(
  companions: readonly T[],
  places: number,
): T[] {
  if (canAdopt(companions, places)) return [...companions];
  return companions.filter((companion) => companion.state.status === 'alive');
}

/** The chosen companion, or the first place's when the choice is not shown (any more). */
export function selectCompanion<T extends Companion>(
  shown: readonly T[],
  id: string | null,
): T | null {
  return shown.find((companion) => companion.id === id) ?? shown[0] ?? null;
}
