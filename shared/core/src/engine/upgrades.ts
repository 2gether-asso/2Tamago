import { ITEM_IDS, isUpgrade, type UpgradeId } from './catalog.js';
import type { GameRules } from './rules.js';
import type { PetState } from './types.js';

/**
 * Shop upgrades: bought once by the player, kept in the inventory, and written on the pet so the
 * simulation (the API's and the web app's) sees them. They work for every companion to come.
 */
export const UPGRADE_IDS: UpgradeId[] = ITEM_IDS.filter(isUpgrade);

/** Writes on the pet the upgrades its owner has, from their inventory. Mutates `state`. */
export function installUpgrades(
  state: PetState,
  inventory: Partial<Record<UpgradeId, number>>,
): void {
  const owned = UPGRADE_IDS.filter((id) => (inventory[id] ?? 0) > 0);
  if (owned.length > 0) state.upgrades = owned;
  else delete state.upgrades;
}

export function hasUpgrade(state: Pick<PetState, 'upgrades'>, id: UpgradeId): boolean {
  return state.upgrades?.includes(id) ?? false;
}

/** Rations this pet's bowl holds, with the bigger bowl or without. */
export function bowlCapacityOf(
  state: Pick<PetState, 'upgrades'>,
  rules: Pick<GameRules, 'bowlCapacity' | 'biggerBowlCapacity'>,
): number {
  // Never less than the plain bowl, whatever the admin's overrides say.
  return hasUpgrade(state, 'bigger_bowl')
    ? Math.max(rules.bowlCapacity, rules.biggerBowlCapacity)
    : rules.bowlCapacity;
}

/** Multiplier on the hygiene the poops cost: the vacuum robot takes some of it away. */
export function poopDirtFactor(
  state: Pick<PetState, 'upgrades'>,
  rules: Pick<GameRules, 'vacuumRobotDirtFactor'>,
): number {
  return hasUpgrade(state, 'vacuum_robot') ? rules.vacuumRobotDirtFactor : 1;
}
