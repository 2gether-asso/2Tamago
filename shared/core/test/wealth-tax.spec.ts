import { describe, expect, it } from 'vitest';
import { rulesOverridesBody } from '../src/contracts/index.js';
import { wealthTax, withRules } from '../src/index.js';

const rules = withRules({ wealthTaxThreshold: 500, wealthTaxRate: 0.1 });

describe('wealth tax', () => {
  it('spares everyone up to the threshold', () => {
    expect(wealthTax(0, rules)).toBe(0);
    expect(wealthTax(500, rules)).toBe(0);
  });

  it('takes a share of what is above it, in whole coins', () => {
    expect(wealthTax(600, rules)).toBe(10);
    expect(wealthTax(1500, rules)).toBe(100);
    expect(wealthTax(509, rules)).toBe(0);
  });

  it('is off with a rate of 0, and its settings can be tuned by an admin', () => {
    expect(wealthTax(10_000, { ...rules, wealthTaxRate: 0 })).toBe(0);
    expect(
      rulesOverridesBody.safeParse({ wealthTaxThreshold: 1000, wealthTaxRate: 0.02 }).success,
    ).toBe(true);
    expect(rulesOverridesBody.safeParse({ wealthTaxRate: 2 }).success).toBe(false);
  });
});
