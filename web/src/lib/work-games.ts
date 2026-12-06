/**
 * The skill games of a job at the market. Each one asks `WORK.rounds` multiple-choice questions;
 * the number of right answers is the score the API pays. Pure (the random source is a parameter),
 * so the questions can be tested without a browser. The texts are written by the page.
 */

export const WORK_GAMES = ['sum', 'change', 'count'] as const;
export type WorkGameKind = (typeof WORK_GAMES)[number];

export type WorkQuestion =
  | { kind: 'sum'; a: number; b: number; choices: number[]; answer: number }
  | { kind: 'change'; price: number; given: number; choices: number[]; answer: number }
  /** How many of `target` are in `shelf` (a row of emojis). */
  | { kind: 'count'; shelf: string[]; target: string; choices: number[]; answer: number };

type Random = () => number;
const int = (random: Random, min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));

/** Three different choices around the answer, shuffled, never below 0. */
export function choicesAround(answer: number, random: Random): number[] {
  const choices = new Set<number>([answer]);
  while (choices.size < 3) {
    const wrong = answer + (int(random, -3, 3) || 4);
    if (wrong >= 0) choices.add(wrong);
  }
  return [...choices].sort(() => random() - 0.5);
}

const SHELF_ITEMS = ['🍎', '🍋', '🍇', '🥕'];

export function question(kind: WorkGameKind, random: Random = Math.random): WorkQuestion {
  if (kind === 'sum') {
    const a = int(random, 2, 19);
    const b = int(random, 2, 19);
    return { kind, a, b, answer: a + b, choices: choicesAround(a + b, random) };
  }
  if (kind === 'change') {
    const price = int(random, 3, 18);
    const given = [10, 20].find((note) => note > price) ?? 20;
    return {
      kind,
      price,
      given,
      answer: given - price,
      choices: choicesAround(given - price, random),
    };
  }
  const shelf = Array.from({ length: int(random, 8, 14) }, () => SHELF_ITEMS[int(random, 0, 3)]!);
  const target = shelf[int(random, 0, shelf.length - 1)]!;
  const answer = shelf.filter((item) => item === target).length;
  return { kind, shelf, target, answer, choices: choicesAround(answer, random) };
}
