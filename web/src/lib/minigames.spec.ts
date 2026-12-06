import { describe, expect, it } from 'vitest';
import { ECHO, echoProgress, echoSequence, TICKLE, tickleScore } from './minigames.ts';

describe('echo game', () => {
  it('draws a sequence of the asked length with known colours', () => {
    const sequence = echoSequence(5);
    expect(sequence).toHaveLength(5);
    for (const color of sequence) expect(ECHO.colors).toContain(color);
  });

  it('never repeats a colour three times in a row, even with a stuck random source', () => {
    let calls = 0;
    // Mostly the first colour, with a different one now and then so it can finish.
    const stuck = () => (++calls % 3 === 0 ? 0.9 : 0);
    const sequence = echoSequence(8, stuck);
    for (let i = 2; i < sequence.length; i++) {
      expect(sequence[i] === sequence[i - 1] && sequence[i] === sequence[i - 2]).toBe(false);
    }
  });

  it('follows the answer as it is typed', () => {
    const sequence = ['red', 'blue', 'green'] as const;
    expect(echoProgress(sequence, [])).toBe('right');
    expect(echoProgress(sequence, ['red', 'blue'])).toBe('right');
    expect(echoProgress(sequence, ['red', 'green'])).toBe('wrong');
    expect(echoProgress(sequence, ['red', 'blue', 'green'])).toBe('complete');
  });
});

describe('tickle game', () => {
  it('scores 0 to 3 by the thresholds', () => {
    const [one, two, three] = TICKLE.thresholds;
    expect(tickleScore(0)).toBe(0);
    expect(tickleScore(one - 1)).toBe(0);
    expect(tickleScore(one)).toBe(1);
    expect(tickleScore(two)).toBe(2);
    expect(tickleScore(three + 10)).toBe(3);
  });
});
