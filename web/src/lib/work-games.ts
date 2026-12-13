/**
 * The skill games of a job at the market. Each one asks `WORK.rounds` multiple-choice questions;
 * the number of right answers is the score the API pays. Pure (the random source is a parameter),
 * so the questions can be tested without a browser. The texts are written by the page.
 */

export const WORK_GAMES = ['sum', 'basket', 'count'] as const;
export type WorkGameKind = (typeof WORK_GAMES)[number];

export type WorkQuestion =
  /** An addition or a subtraction (`a` is never below `b` for a subtraction). */
  | { kind: 'sum'; op: '+' | '-'; a: number; b: number; choices: number[]; answer: number }
  /** A customer's basket: what the till must ask for (each line is `qty` items at `price`). */
  | { kind: 'basket'; lines: BasketLine[]; choices: number[]; answer: number }
  /** How many of `target` are in `shelf` (a row of emojis). */
  | { kind: 'count'; shelf: string[]; target: string; choices: number[]; answer: number };

export type BasketLine = { item: string; qty: number; price: number };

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
const BASKET_ITEMS = ['🍎', '🍋', '🍇', '🥕', '🥖', '🧀', '🥚', '🍯'];

export function question(kind: WorkGameKind, random: Random = Math.random): WorkQuestion {
  if (kind === 'sum') {
    const op = random() < 0.5 ? '+' : '-';
    const x = int(random, 2, 19);
    const y = int(random, 2, 19);
    const a = op === '+' ? x : Math.max(x, y);
    const b = op === '+' ? y : Math.min(x, y);
    const answer = op === '+' ? a + b : a - b;
    return { kind, op, a, b, answer, choices: choicesAround(answer, random) };
  }
  if (kind === 'basket') {
    const items = [...BASKET_ITEMS].sort(() => random() - 0.5).slice(0, int(random, 2, 3));
    const lines = items.map((item) => ({ item, qty: int(random, 1, 4), price: int(random, 1, 6) }));
    const answer = lines.reduce((total, line) => total + line.qty * line.price, 0);
    return { kind, lines, answer, choices: choicesAround(answer, random) };
  }
  const shelf = Array.from({ length: int(random, 8, 14) }, () => SHELF_ITEMS[int(random, 0, 3)]!);
  const target = shelf[int(random, 0, shelf.length - 1)]!;
  const answer = shelf.filter((item) => item === target).length;
  return { kind, shelf, target, answer, choices: choicesAround(answer, random) };
}
