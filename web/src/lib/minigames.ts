/**
 * The rules of two more play mini-games, kept pure (the components only draw and read the
 * pointer) so they can be tested without a browser. Both end with a score from 0 to 3, which is
 * what the pet's `play` action takes.
 */

/** Echo: the pet shows a sequence of colours, the player repeats it. */
export const ECHO = {
  colors: ['red', 'blue', 'green', 'yellow'],
  /** Sequence length of the first round; each round adds one. */
  firstLength: 3,
  rounds: 3,
  /** How long each colour is lit while the sequence is shown. */
  showMs: 600,
} as const;

export type EchoColor = (typeof ECHO.colors)[number];

/** A sequence of `length` colours (no colour more than twice in a row, to stay readable). */
export function echoSequence(length: number, random: () => number = Math.random): EchoColor[] {
  const sequence: EchoColor[] = [];
  while (sequence.length < length) {
    const color = ECHO.colors[Math.floor(random() * ECHO.colors.length)]!;
    const [a, b] = [sequence.at(-1), sequence.at(-2)];
    if (a === color && b === color) continue;
    sequence.push(color);
  }
  return sequence;
}

/** Where a player's answer stands: still right, wrong, or complete. */
export function echoProgress(sequence: readonly EchoColor[], answer: readonly EchoColor[]) {
  for (let i = 0; i < answer.length; i++) if (answer[i] !== sequence[i]) return 'wrong' as const;
  return answer.length === sequence.length ? ('complete' as const) : ('right' as const);
}

/** Tickle: tap the companion as fast as possible before the time is up. */
export const TICKLE = {
  durationMs: 6000,
  /** Taps for a score of 1, 2 and 3. */
  thresholds: [10, 18, 26],
} as const;

export function tickleScore(taps: number): 0 | 1 | 2 | 3 {
  return TICKLE.thresholds.filter((needed) => taps >= needed).length as 0 | 1 | 2 | 3;
}
