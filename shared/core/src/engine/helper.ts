import type { GameRules } from './rules.js';
import type { PetState, Stage } from './types.js';

const YOUNG: readonly Stage[] = ['baby', 'child', 'teen'];

/** The share of the need decay a retired helper takes away from a pet of this stage. */
export function helperRelief(
  stage: Stage,
  rules: Pick<GameRules, 'helperYoungRelief' | 'helperAdultRelief'>,
): number {
  return YOUNG.includes(stage) ? rules.helperYoungRelief : rules.helperAdultRelief;
}

/**
 * Multiplier on the loss of satiety, happiness, energy and hygiene (1 without a helper). A helper
 * that retired neglected does only part of the job (see `retireNeglectFactor`).
 */
export function helperDecayFactor(
  state: Pick<PetState, 'helper' | 'stage'>,
  rules: Pick<GameRules, 'helperYoungRelief' | 'helperAdultRelief' | 'retireNeglectFactor'>,
): number {
  if (!state.helper) return 1;
  const share = state.helper.neglected ? rules.retireNeglectFactor : 1;
  return 1 - helperRelief(state.stage, rules) * share;
}
