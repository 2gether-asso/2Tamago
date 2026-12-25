import { gameHours, type GameRules } from './rules.js';
import { isAway } from './outing.js';
import { hashSeed, modOf, traitsOf } from './traits.js';
import type { PetEvent, PetState } from './types.js';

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

/**
 * A grown-up that never bonded with its owner (its bond is below `defiantBond`) is defiant: it
 * makes mischief now and then and only half listens when trained. Raising the bond again (caresses,
 * care, wishes) calms it down.
 */
export function isDefiant(
  state: Pick<PetState, 'stage' | 'status' | 'bond'>,
  rules: Pick<GameRules, 'defiantBond'>,
): boolean {
  return (
    state.status === 'alive' &&
    (state.stage === 'adult' || state.stage === 'elder') &&
    state.bond < rules.defiantBond
  );
}

export const MISCHIEF = ['mess', 'spill', 'sulk'] as const;
export type Mischief = (typeof MISCHIEF)[number];

/**
 * Makes mischief if the pet is defiant, awake and at home and it is time. The kind is picked from
 * the time (deterministic): making a mess (lower hygiene), a tipped bowl (a ration lost, or hunger
 * if it is empty) or a sulk (lower happiness). Discipline frays a little each time. A mess is not a
 * poop: one more of those between two daily visits would be enough to make the pet ill.
 */
export function mischiefTick(
  state: PetState,
  t: number,
  rules: GameRules,
  events: PetEvent[],
): void {
  if (!isDefiant(state, rules)) {
    delete state.nextMischiefAt;
    return;
  }
  if (state.asleep || isAway(state, t)) return;
  const interval = gameHours(rules, rules.mischiefIntervalHours);
  if (state.nextMischiefAt === undefined) {
    state.nextMischiefAt = t + interval;
    return;
  }
  if (t < state.nextMischiefAt) return;
  state.nextMischiefAt = t + interval;
  const kind = MISCHIEF[hashSeed(`mischief:${state.name}:${t}`) % MISCHIEF.length]!;
  const s = state.stats;
  if (kind === 'mess') s.hygiene = Math.max(0, s.hygiene - 8);
  else if (kind === 'spill') {
    if (state.bowl) state.bowl -= 1;
    else s.satiety = Math.max(0, s.satiety - 8);
  } else s.happiness = Math.max(0, s.happiness - 8);
  s.discipline = Math.max(0, s.discipline - 2);
  events.push({ type: 'mischief', at: t, data: { kind } });
}

/** Whether the owner may make peace now (the wait since the last time is over). */
export function reconcileReady(
  state: Pick<PetState, 'lastReconcileAt'>,
  now: number,
  rules: GameRules,
): boolean {
  return (
    state.lastReconcileAt == null ||
    now - state.lastReconcileAt >= gameHours(rules, rules.reconcileCooldownHours)
  );
}
