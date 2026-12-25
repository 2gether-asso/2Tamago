import type { GameRules } from './rules.js';
import { TRICKS, type PetState } from './types.js';

/**
 * Weekly contests. `tricks`: the entry's score is how much its pet has learned, when it enters.
 * `beauty`: the community votes. Both are ranked, and the best of each can take a prize.
 */
export const CONTEST_KINDS = ['tricks', 'beauty'] as const;
export type ContestKind = (typeof CONTEST_KINDS)[number];

/** Coins for the first, second and third of a contest. */
export const CONTEST_PRIZES = [50, 30, 15] as const;

/** How many entries a leaderboard shows. */
export const CONTEST_BOARD_SIZE = 20;

/** The best a pet can score in the tricks contest: every trick fully learned. */
export const TRICK_SCORE_MAX = TRICKS.length * 100;
/** The best `manners`: full discipline and full bond. */
export const MANNERS_MAX = 200;

/** What the pet has learned: its progress in every trick added up (0 to 100 for each). */
export function trickScore(state: PetState): number {
  return Math.round(TRICKS.reduce((total, trick) => total + (state.tricks[trick] ?? 0), 0));
}

/**
 * How well behaved the pet is (discipline and bond, 0 to 200): it breaks the ties of the tricks
 * contest, where adults who learned everything all have the same trick score.
 */
export function manners(state: PetState): number {
  return Math.round(state.stats.discipline + state.bond);
}

/** What a pet scores in the tricks contest right now: the score and its tiebreak (`manners`). */
export function trickEntry(state: PetState): { score: number; tiebreak: number } {
  return { score: trickScore(state), tiebreak: manners(state) };
}

export type ContestProblem = 'pet_gone' | 'still_an_egg' | 'too_young' | 'on_vacation';

/** Why this pet cannot enter a contest right now (null: it can). */
export function contestProblem(kind: ContestKind, state: PetState): ContestProblem | null {
  if (state.status !== 'alive') return 'pet_gone';
  if (state.stage === 'egg') return 'still_an_egg';
  // Babies cannot be trained: they would only enter with nothing.
  if (kind === 'tricks' && state.stage === 'baby') return 'too_young';
  // Paused: it can neither learn nor be seen.
  if (state.vacationSince != null) return 'on_vacation';
  return null;
}

export interface Ranked {
  score: number;
  /** Breaks a tie of scores, the higher the better (see `manners`); missing counts as 0. */
  tiebreak?: number;
  /** When it entered (epoch ms): of equal scores, the first to enter ranks first. */
  enteredAt: number;
}

/**
 * The step of `manners` an entry stands on, counted so that the maximum tops its step: with steps
 * of 10, 191 to 200 are equals. Behaviour frays all the time, a lost point must not cost a place.
 */
function mannersLevel(entry: Ranked, rules: Pick<GameRules, 'contestMannersStep'>): number {
  return Math.ceil((entry.tiebreak ?? 0) / rules.contestMannersStep);
}

/**
 * Entries from first to last, with their rank (1 for the best): no two share a rank. Of equal
 * scores the best step of `tiebreak` ranks first (see `mannersLevel`), then the first to enter.
 */
export function rankEntries<T extends Ranked>(
  entries: readonly T[],
  rules: Pick<GameRules, 'contestMannersStep'>,
): (T & { rank: number })[] {
  return [...entries]
    .sort(
      (a, b) =>
        b.score - a.score ||
        mannersLevel(b, rules) - mannersLevel(a, rules) ||
        a.enteredAt - b.enteredAt,
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

/** The coins for a rank (0 below the podium). */
export function prizeFor(rank: number): number {
  return CONTEST_PRIZES[rank - 1] ?? 0;
}
