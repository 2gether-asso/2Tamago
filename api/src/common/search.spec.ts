import { describe, expect, it } from 'vitest';
import { normalizeSearch } from './search.js';

describe('normalizeSearch', () => {
  it('ignores case, accents and surrounding spaces', () => {
    expect(normalizeSearch('  Éléonore ')).toBe('eleonore');
    expect(normalizeSearch('NAÏVE')).toBe('naive');
  });

  it('leaves plain text alone', () => {
    expect(normalizeSearch('mochi')).toBe('mochi');
    expect(normalizeSearch('')).toBe('');
  });
});
