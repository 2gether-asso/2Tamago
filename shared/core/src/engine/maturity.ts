import { gameHours, type GameRules } from './rules.js';
import { modOf, traitsOf } from './traits.js';
import type { PetState } from './types.js';

/**
 * Growing up settles a pet down. The young one is turbulent: discipline and bond fray quickly
 * and tantrums come often. The adult is steadier: what it learned is consolidated (it keeps a
 * share of its discipline and bond for good), it forgets more slowly and has fewer tantrums,
 * unless its personality says otherwise (a prankster stays a prankster).
 */

/** Multiplier on how fast discipline and bond fray at the pet's stage. */
export function frayFactor(state: Pick<PetState, 'stage'>, rules: GameRules): number {
  return rules.frayByStage[state.stage];
}

/** Game hours until the next tantrum, from now (stage, personality and temperament included). */
export function tantrumDelayHours(state: PetState, rules: GameRules): number {
  const settled =
    traitsOf(state).temperament === 'prankster' ? 1 : rules.tantrumByStage[state.stage];
  return rules.tantrumIntervalHours * modOf(state, rules, 'tantrumInterval') * settled;
}

export function tantrumDelay(state: PetState, rules: GameRules): number {
  return gameHours(rules, tantrumDelayHours(state, rules));
}

/** The pet becomes an adult: part of what it has learned is now its own, for good. */
export function consolidate(state: PetState, rules: GameRules): void {
  state.consolidated = {
    discipline: state.stats.discipline * rules.consolidationShare,
    bond: state.bond * rules.consolidationShare,
  };
}
