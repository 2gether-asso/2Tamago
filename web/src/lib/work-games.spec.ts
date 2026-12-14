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
  if (q.kind === 'sum') return q.op === '+' ? q.a + q.b : q.a - q.b;
  if (q.kind === 'basket') return q.lines.reduce((t, l) => t + l.qty * l.price, 0);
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

  it('mixes additions and subtractions, never below zero', () => {
    const ops = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const q = question('sum', seeded(seed * 9973331));
      if (q.kind !== 'sum') throw new Error('wrong kind');
      ops.add(q.op);
      if (q.op === '-') expect(q.a).toBeGreaterThanOrEqual(q.b);
    }
    expect([...ops].sort()).toEqual(['+', '-']);
  });

  it('prices a basket of two or three different items', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const q = question('basket', seeded(seed));
      if (q.kind !== 'basket') throw new Error('wrong kind');
      expect(q.lines.length).toBeGreaterThanOrEqual(2);
      expect(q.lines.length).toBeLessThanOrEqual(3);
      expect(new Set(q.lines.map((l) => l.item)).size).toBe(q.lines.length);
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
