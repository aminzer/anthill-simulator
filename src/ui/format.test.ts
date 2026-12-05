import { describe, expect, it } from 'vitest';
import { count, n, plural } from './format';

const ant = (value: number): string => plural(value, 'муравей', 'муравья', 'муравьёв');

describe('plural', () => {
  it('uses the singular for 1, 21, 101 but not for 11', () => {
    for (const value of [1, 21, 31, 101, 1001]) expect(ant(value)).toBe('муравей');
    expect(ant(11)).toBe('муравьёв');
    expect(ant(111)).toBe('муравьёв');
  });

  it('uses the "few" form for 2 to 4, except in the teens', () => {
    for (const value of [2, 3, 4, 22, 34, 102]) expect(ant(value)).toBe('муравья');
    for (const value of [12, 13, 14, 112, 214]) expect(ant(value)).toBe('муравьёв');
  });

  it('uses the "many" form for everything else', () => {
    for (const value of [0, 5, 9, 10, 15, 20, 25, 100, 1000]) expect(ant(value)).toBe('муравьёв');
  });
});

describe('count', () => {
  it('puts the number in front of the right form', () => {
    expect(count(1, 'яйцо', 'яйца', 'яиц')).toBe('1 яйцо');
    expect(count(3, 'яйцо', 'яйца', 'яиц')).toBe('3 яйца');
    expect(count(12, 'яйцо', 'яйца', 'яиц')).toBe('12 яиц');
  });
});

describe('n', () => {
  it('groups thousands with a space, not a comma', () => {
    const text = n(12_345);
    expect(text).not.toContain(',');
    expect(text.replace(/\s/g, '')).toBe('12345');
    expect(n(999)).toBe('999');
  });
});
