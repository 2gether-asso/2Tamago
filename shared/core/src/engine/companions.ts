import type { ItemId } from './catalog.js';
import { GameError } from './errors.js';
import { isAway } from './outing.js';
import type { GameRules } from './rules.js';
import { STAGES, type PetState, type Stage } from './types.js';

/**
 * A player's companions: what concerns several of them at once. Pure: the server says which pets
 * the player has.
 *
 * A player has one place for a living companion, and may buy a second one (`SECOND_PLACE_ITEM`)
 * once they have raised a companion to adulthood, while `secondPetEnabled` is on.
 */

export const MAX_COMPANIONS = 2;

/** The shop item that opens the second place. */
export const SECOND_PLACE_ITEM = 'second_nest' satisfies ItemId;

/** How many living companions the player may have. */
export function companionPlaces(
  inventory: Partial<Record<ItemId, number>>,
  rules: Pick<GameRules, 'secondPetEnabled'>,
): number {
  const bought = (inventory[SECOND_PLACE_ITEM] ?? 0) > 0;
  return rules.secondPetEnabled && bought ? MAX_COMPANIONS : 1;
}

/** Whether the player raised a companion to adulthood, now or in the past. */
export function hasRaisedAnAdult(states: readonly Pick<PetState, 'stage'>[]): boolean {
  return states.some(({ stage }) => stage === 'adult' || stage === 'elder');
}

export function assertCanOpenSecondPlace(states: readonly Pick<PetState, 'stage'>[]): void {
  if (!hasRaisedAnAdult(states)) throw new GameError('second_pet_locked');
}

/**
 * The place a new egg goes to (the lowest free one), or `null` when the player already has as
 * many living companions as they may. `taken` are the places of the living ones.
 */
export function freePlace(taken: readonly number[], places: number): number | null {
  if (taken.length >= places) return null;
  for (let place = 1; place <= MAX_COMPANIONS; place++) {
    if (!taken.includes(place)) return place;
  }
  return null;
}

/** Two companions of one player cannot share a name: the journal only tells them apart by it. */
export function assertDistinctName(others: readonly Pick<PetState, 'name'>[], name: string): void {
  const plain = (value: string) =>
    value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .trim()
      .toLowerCase();
  if (others.some((other) => plain(other.name) === plain(name))) {
    throw new GameError('same_name');
  }
}

/** The first of `others` (the player's other living companions) that is out walking. */
export function companionOut<T extends Pick<PetState, 'outing'>>(
  others: readonly T[],
  now: number,
): T | undefined {
  return others.find((other) => isAway(other, now));
}

/** Only one companion is out walking at a time. */
export function assertCanSetOff(others: readonly Pick<PetState, 'outing'>[], now: number): void {
  if (companionOut(others, now)) throw new GameError('already_walking');
}

/** A retired companion helps one pet at a time. `others`: the player's other living ones. */
export function assertHelperFree(others: readonly Pick<PetState, 'helper'>[], host: string): void {
  if (others.some((other) => other.helper?.id === host)) throw new GameError('helper_busy');
}

/**
 * A player has one entry per contest. The beauty one cannot pass from a living companion to
 * another during the week: the votes it received would follow. `entered` is the companion that
 * holds the entry.
 */
export function assertCanReplaceEntry(entered: Pick<PetState, 'status'>): void {
  if (entered.status === 'alive') throw new GameError('already_entered');
}

/** The stage of the most grown living companion; `baby` when there is none. */
export function mostGrownStage(states: readonly Pick<PetState, 'status' | 'stage'>[]): Stage {
  let best: Stage | null = null;
  for (const { status, stage } of states) {
    if (status !== 'alive') continue;
    if (best === null || STAGES.indexOf(stage) > STAGES.indexOf(best)) best = stage;
  }
  return best ?? 'baby';
}
