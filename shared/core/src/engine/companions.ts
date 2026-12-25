import { STAGES, type PetState, type Stage } from './types.js';

/**
 * A player's companions: what concerns several of them at once. Pure: the server says which pets
 * the player has.
 */

/** The stage of the most grown living companion; `baby` when there is none. */
export function mostGrownStage(states: readonly Pick<PetState, 'status' | 'stage'>[]): Stage {
  let best: Stage | null = null;
  for (const { status, stage } of states) {
    if (status !== 'alive') continue;
    if (best === null || STAGES.indexOf(stage) > STAGES.indexOf(best)) best = stage;
  }
  return best ?? 'baby';
}
