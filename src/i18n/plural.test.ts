import { describe, expect, it } from 'vitest';
import { pluralEn, pluralRu } from './plural';

const ant = (value: number): string => pluralRu(value, 'муравей', 'муравья', 'муравьёв');

describe('Russian plurals', () => {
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

describe('English plurals', () => {
  it('uses the singular for 1 only', () => {
    expect(pluralEn(1, 'ant', 'ants')).toBe('ant');
    for (const value of [0, 2, 11, 21, 101]) expect(pluralEn(value, 'ant', 'ants')).toBe('ants');
  });
});
