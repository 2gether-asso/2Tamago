import { gameHours, type GameRules } from './rules.js';
import { isAway } from './outing.js';
import type { PetState } from './types.js';

export type Mood =
  | 'egg'
  | 'gone'
  | 'retired'
  | 'vacation'
  | 'away'
  | 'sleeping'
  | 'sick'
  | 'sad'
  | 'calling'
  | 'ok'
  | 'happy';

export type Alert = 'hungry' | 'bored' | 'tired' | 'dirty' | 'poop' | 'sick' | 'calling';

/** One word summary of how the pet feels, for the UI. */
export function moodOf(state: PetState): Mood {
  if (state.status === 'gone') return 'gone';
  if (state.status === 'retired') return 'retired';
  if (state.stage === 'egg') return 'egg';
  if (state.vacationSince != null) return 'vacation';
  if (isAway(state, state.simulatedAt)) return 'away';
  if (state.asleep) return 'sleeping';
  if (state.sickSince !== null) return 'sick';
  if (state.tantrumSince !== null) return 'calling';
  const s = state.stats;
  const low = Math.min(s.satiety, s.happiness, s.hygiene);
  if (low < 25) return 'sad';
  if (s.happiness >= 70 && s.satiety >= 50) return 'happy';
  return 'ok';
}

/** Below this energy the pet is tired: it says so, and it cannot be trained. */
export const TIRED_ENERGY = 20;

/** What the owner should take care of now. */
export function alertsOf(state: PetState): Alert[] {
  if (state.status !== 'alive' || state.stage === 'egg' || isAway(state, state.simulatedAt)) {
    return [];
  }
  if (state.vacationSince != null) return [];
  const s = state.stats;
  const alerts: Alert[] = [];
  if (state.sickSince !== null) alerts.push('sick');
  if (s.satiety < 30) alerts.push('hungry');
  if (s.happiness < 30) alerts.push('bored');
  if (!state.asleep && s.energy < TIRED_ENERGY) alerts.push('tired');
  if (state.poops > 0) alerts.push('poop');
  if (s.hygiene < 30) alerts.push('dirty');
  if (state.tantrumSince !== null) alerts.push('calling');
  return alerts;
}

/**
 * Whether to offer help with discipline: a pet old enough to be trained whose discipline is low
 * and has not gone up for a long while (it stagnates: maybe the first point came by mistake and
 * the owner never understood how it works).
 */
export function needsDisciplineHelp(state: PetState, now: number, rules: GameRules): boolean {
  if (state.status !== 'alive' || state.stage === 'egg' || state.stage === 'baby') return false;
  if (state.vacationSince != null || isAway(state, now)) return false;
  if (state.stats.discipline >= rules.disciplineHelpBelow) return false;
  // A baby cannot be trained: the wait starts when it could first be.
  const trainableSince = state.bornAt + gameHours(rules, rules.stageHours.baby ?? 0);
  const since = Math.max(state.disciplineRaisedAt ?? 0, trainableSince);
  return now - since >= gameHours(rules, rules.disciplineHelpHours);
}

/** Age in game days. */
export function ageInDays(state: PetState, now: number, rules: GameRules): number {
  const end = state.endedAt ?? now;
  return Math.max(0, Math.floor((end - state.bornAt) / gameHours(rules, 24)));
}
