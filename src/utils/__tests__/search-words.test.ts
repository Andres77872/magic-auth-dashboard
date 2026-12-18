import { describe, expect, it } from 'vitest';
import { matchesSearch, searchWords } from '../search-words';

describe('searchWords', () => {
  it('splits on whitespace and the "·" of labels, lower-cases and drops repeats', () => {
    expect(searchWords('  Shop · ADMIN  shop ')).toEqual(['shop', 'admin']);
  });

  it('has no words for a blank search', () => {
    expect(searchWords(' · ')).toEqual([]);
  });
});

describe('matchesSearch', () => {
  const values = ['Billing read', 'billing_read · finance', null, undefined];

  it('needs every word, each in any of the values', () => {
    expect(matchesSearch('read finance', values)).toBe(true);
    expect(matchesSearch('BILLING_READ', values)).toBe(true);
    expect(matchesSearch('read write', values)).toBe(false);
  });

  it('does not let a word span two values', () => {
    expect(matchesSearch('readbilling', values)).toBe(false);
  });

  it('matches everything when the search is blank', () => {
    expect(matchesSearch('   ', [])).toBe(true);
  });

  it('reads numbers as text', () => {
    expect(matchesSearch('42', ['Plan', 42])).toBe(true);
  });
});
