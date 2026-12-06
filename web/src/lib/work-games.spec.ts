import { describe, expect, it } from 'vitest';
import { choicesAround, question, WORK_GAMES, type WorkQuestion } from './work-games.ts';

function seeded(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

/** The answer worked out again from what the question shows. */
function solve(q: WorkQuestion): number {
  if (q.kind === 'sum') return q.a + q.b;
  if (q.kind === 'change') return q.given - q.price;
  return q.shelf.filter((item) => item === q.target).length;
}

describe('work games', () => {
  it('always offers three different choices that include the right answer', () => {
    for (const kind of WORK_GAMES) {
      for (let seed = 1; seed <= 100; seed++) {
        const q = question(kind, seeded(seed));
        expect(q.choices).toHaveLength(3);
        expect(new Set(q.choices).size).toBe(3);
        expect(q.choices).toContain(q.answer);
        expect(q.answer).toBe(solve(q));
        for (const choice of q.choices) expect(choice).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('gives change from a note that covers the price', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const q = question('change', seeded(seed));
      if (q.kind !== 'change') throw new Error('wrong kind');
      expect(q.given).toBeGreaterThan(q.price);
      expect([10, 20]).toContain(q.given);
    }
  });

  it('counts a target that is really on the shelf', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const q = question('count', seeded(seed));
      if (q.kind !== 'count') throw new Error('wrong kind');
      expect(q.shelf).toContain(q.target);
      expect(q.answer).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps choices non-negative around a small answer', () => {
    expect(choicesAround(0, seeded(3)).every((c) => c >= 0)).toBe(true);
  });
});
