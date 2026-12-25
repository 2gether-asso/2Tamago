import { dietOf, recordMeal } from './diet.js';
import { bedtimeOf, dayHour, isNight } from './night.js';
import { isAway } from './outing.js';
import { gameHours, type GameRules } from './rules.js';
import { hashSeed, prng } from './traits.js';
import type { PetEvent, PetState } from './types.js';
import { gameDay } from './weather.js';

/**
 * A little free will for the grown-ups (adults and elders) nobody is looking after: they wash
 * themselves when they are dirty, and sometimes fall into bad habits, snacking instead of eating
 * their ration and staying up late. A habit never creates food and is mild on its own.
 */
export const HABITS = ['snack', 'late', 'wash'] as const;
export type Habit = (typeof HABITS)[number];

/** What a plain ration adds to the weight. */
const RATION_WEIGHT = 1;

/**
 * Whether the pet is a grown-up left to itself: nobody has done anything with it for
 * `habitAloneHours` (0 turns the habits off). Tucked in with the lights off, it is looked after.
 */
export function onItsOwn(state: PetState, t: number, rules: GameRules): boolean {
  if (rules.habitAloneHours <= 0 || state.lightsOff) return false;
  if (state.stage !== 'adult' && state.stage !== 'elder') return false;
  const seen = state.lastInteractionAt;
  return seen === undefined || t - seen >= gameHours(rules, rules.habitAloneHours);
}

/**
 * The odds that the pet picks the bad habit: lower when it is disciplined, and lower still with a
 * retired companion keeping an eye on it (a neglected one only does part of that job).
 */
export function badHabitChance(
  state: Pick<PetState, 'stats' | 'helper'>,
  rules: GameRules,
): number {
  const chance =
    state.stats.discipline >= rules.habitDiscipline
      ? rules.habitDisciplinedChance
      : rules.habitChance;
  if (!state.helper) return chance;
  const share = state.helper.neglected ? rules.retireNeglectFactor : 1;
  return chance * (1 - (1 - rules.habitHelperFactor) * share);
}

/** "Sometimes", without randomness: drawn from the pet and the occasion. */
function givesIn(
  state: PetState,
  kind: 'snack' | 'late',
  occasion: number,
  rules: GameRules,
): boolean {
  const seed = hashSeed(`habit:${kind}:${state.name}:${state.bornAt}:${occasion}`);
  return prng(seed)() < badHabitChance(state, rules);
}

/**
 * Hungry and about to eat its ration: on its own, it sometimes only picks at it. The ration is used
 * up for less satiety, and more weight. Returns `false` when it eats properly. Mutates `state`.
 */
export function snackOnRation(
  state: PetState,
  t: number,
  rules: GameRules,
  events: PetEvent[],
): boolean {
  if (!state.bowl || !onItsOwn(state, t, rules) || !givesIn(state, 'snack', t, rules)) return false;
  state.bowl -= 1;
  state.stats.satiety = Math.min(100, state.stats.satiety + rules.snackSatiety);
  // What it puts on beyond a plain ration never makes it overweight.
  state.weight = Math.max(
    state.weight + Math.min(RATION_WEIGHT, rules.snackWeight),
    Math.min(state.weight + rules.snackWeight, rules.overweightThreshold),
  );
  // It counts as a sweet, unless a single treat from the owner would then unbalance the diet.
  const afterATreat = [...(state.diet ?? []), 'sweet' as const, 'sweet' as const];
  if (dietOf({ diet: afterATreat }, rules) !== 'unbalanced') recordMeal(state, 'sweet', rules);
  events.push({ type: 'habit', at: t, data: { kind: 'snack', left: state.bowl } });
  return true;
}

/** Dirty and on its own: a quick wash, at most once a day. The poops stay. Mutates `state`. */
export function selfWash(state: PetState, t: number, rules: GameRules, events: PetEvent[]): void {
  if (state.asleep || isAway(state, t) || !onItsOwn(state, t, rules)) return;
  if (state.stats.hygiene >= rules.selfWashBelow) return;
  const day = gameDay(rules, t);
  if (state.selfWashDay === day) return;
  state.selfWashDay = day;
  state.stats.hygiene = Math.min(100, state.stats.hygiene + rules.selfWashGain);
  events.push({ type: 'habit', at: t, data: { kind: 'wash' } });
}

/**
 * The number of the night (the same before and after midnight) while `t` is within the
 * `lateBedtimeHours` that follow the pet's bedtime, else `null`.
 */
function lateHoursNight(state: PetState, t: number, rules: GameRules): number | null {
  if (!isNight(rules, t, state.stage)) return null;
  const { startHour } = bedtimeOf(rules, state.stage);
  if ((dayHour(rules, t) - startHour + 24) % 24 >= rules.lateBedtimeHours) return null;
  return Math.floor((t / gameHours(rules, 1) + rules.night.clockOffsetHours - startHour) / 24);
}

/**
 * Asked when an awake pet is about to switch its own light off: some nights it stays up
 * `lateBedtimeHours` past its bedtime. The first time it is held back on such a night, it is
 * noted. Mutates `state`.
 */
export function staysUpLate(
  state: PetState,
  t: number,
  rules: GameRules,
  events: PetEvent[],
): boolean {
  const night = lateHoursNight(state, t, rules);
  if (night === null || !onItsOwn(state, t, rules)) return false;
  if (!givesIn(state, 'late', night, rules)) return false;
  if (state.lateNight !== night) {
    state.lateNight = night;
    events.push({ type: 'habit', at: t, data: { kind: 'late' } });
  }
  return true;
}

/**
 * Whether it is in the middle of a late night of its own. Its body still counts those hours as
 * night (the next poop waits), so that the habit alone never fouls the place enough to be ill.
 */
export function upLate(state: PetState, t: number, rules: GameRules): boolean {
  return state.lateNight !== undefined && state.lateNight === lateHoursNight(state, t, rules);
}
