import type { GameRules } from './rules.js';
import type { PetState } from './types.js';

/**
 * Whether the companion would retire neglected: sick, a need left unattended, or a vital stat
 * under `retireWellbeingMin`. The web app asks it to warn before retiring.
 */
export function isNeglected(state: PetState, rules: GameRules): boolean {
  if (state.sickSince !== null) return true;
  if (Object.values(state.needs).some((tracker) => tracker?.counted)) return true;
  const { satiety, happiness, hygiene, health } = state.stats;
  return Math.min(satiety, happiness, hygiene, health) < rules.retireWellbeingMin;
}

/**
 * Freezes the companion for good: if it is neglected at that moment, its stats and traits take
 * the malus (it is not left sick for ever: the stats only drop, they do not stay critical).
 */
export function applyRetirement(state: PetState, rules: GameRules): void {
  if (!isNeglected(state, rules)) return;
  const f = rules.retireNeglectFactor;
  state.retiredNeglected = true;
  state.sickSince = null;
  state.illness = null;
  state.stats.happiness = Math.round(state.stats.happiness * f);
  state.stats.health = Math.round(state.stats.health * f);
  state.stats.discipline = Math.round(state.stats.discipline * f);
  state.bond = Math.round(state.bond * f);
  if (state.traits)
    state.traits = { ...state.traits, longevity: (state.traits.longevity ?? 0.5) * f };
}
