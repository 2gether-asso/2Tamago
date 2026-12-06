import type { SnackItem } from './catalog.js';
import { gameHours, type GameRules } from './rules.js';
import type { PetEvent, PetState } from './types.js';

/**
 * Timed effects on a pet, on top of its stats. Caffeine (from coffee and energy drinks) makes
 * energy last longer, then the crash brings a fatigue of the same kind, as long as what the
 * drinks "borrowed" (`crash`). Levels stack like potions: a second drink adds one level and
 * restarts the clock.
 */
export interface PetEffects {
  caffeine?: {
    level: number;
    until: number;
    /** Fatigue level the crash will bring. */ crash: number;
  };
  fatigue?: { level: number; until: number };
}

/** A caffeinated drink: `level` is what it gives an unaffected pet, `crash` what it will cost. */
export type Caffeine = NonNullable<SnackItem['caffeine']>;

/** The pet drinks something with caffeine at `at`: one more level (or the drink's own), timer reset. */
export function drinkCaffeine(
  state: PetState,
  drink: Caffeine,
  at: number,
  rules: GameRules,
): void {
  state.effects ??= {};
  const effects = state.effects;
  const current = effects.caffeine;
  effects.caffeine = {
    level: Math.min(rules.caffeineMaxLevel, current ? current.level + 1 : drink.level),
    until: at + gameHours(rules, rules.caffeineHours),
    crash: (current?.crash ?? 0) + drink.crash,
  };
}

/** Multiplier on the energy an awake pet burns (caffeine saves it, fatigue wastes it). */
export function energyBurnFactor(state: Pick<PetState, 'effects'>, rules: GameRules): number {
  const { caffeine, fatigue } = state.effects ?? {};
  let factor = 1;
  if (caffeine) factor -= rules.caffeineSavings * caffeine.level;
  if (fatigue) factor += rules.fatigueWaste * fatigue.level;
  return Math.max(0.2, factor);
}

/** Ends what has run out: the end of the caffeine is the crash into fatigue. */
export function tickEffects(
  state: PetState,
  t: number,
  rules: GameRules,
  events: PetEvent[],
): void {
  const effects = state.effects;
  if (!effects) return;
  if (effects.caffeine && t >= effects.caffeine.until) {
    const { crash, until } = effects.caffeine;
    delete effects.caffeine;
    if (crash > 0) {
      effects.fatigue = {
        level: crash,
        until: until + gameHours(rules, rules.fatigueHoursPerLevel * crash),
      };
      events.push({ type: 'crashed', at: t, data: { level: crash } });
    }
  }
  if (effects.fatigue && t >= effects.fatigue.until) delete effects.fatigue;
  if (!effects.caffeine && !effects.fatigue) delete state.effects;
}

/** Moves the clocks of the effects by `away` ms (a vacation does not count). */
export function shiftEffects(state: PetState, away: number): void {
  const { caffeine, fatigue } = state.effects ?? {};
  if (caffeine) caffeine.until += away;
  if (fatigue) fatigue.until += away;
}
