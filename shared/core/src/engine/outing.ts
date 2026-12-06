import type { PetState } from './types.js';

/**
 * Whether the pet is out of the house at `at`. A walk that is over brings the pet home by itself:
 * `outing` then only stays as the walk waiting to be collected (its finds, see `endOuting`).
 */
export function isAway(state: Pick<PetState, 'outing'>, at: number): boolean {
  return !!state.outing && at <= state.outing.endsAt;
}
