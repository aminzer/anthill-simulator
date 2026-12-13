import { describe, expect, it } from 'vitest';
import PAGE from '../../index.html?raw';
import { ANT_STATE_COUNT } from '../sim/ant';
import { CELL_INFO } from '../sim/world';
import { DICTIONARIES, LANGUAGES, pickLanguage, TEXT_ATTRIBUTES } from './index';
import type { Strings } from './strings';

const ALL: Array<[string, Strings]> = LANGUAGES.map(({ id }) => [id, DICTIONARIES[id]]);

/** Every key the page names a text by. */
function keysInPage(): Set<string> {
  const keys = new Set<string>();
  for (const { key } of TEXT_ATTRIBUTES) {
    for (const match of PAGE.matchAll(new RegExp(`\\s${key}="([^"]*)"`, 'g'))) keys.add(match[1]);
  }
  return keys;
}

/** Every text in a dictionary, with the path that leads to it. Functions are called with sample figures. */
function texts(value: unknown, path: string, out: Array<[string, string]> = []): Array<[string, string]> {
  if (typeof value === 'string') out.push([path, value]);
  else if (typeof value === 'function') texts((value as (...args: number[]) => unknown)(2, 3, 4, 5, 6), `${path}()`, out);
  else if (Array.isArray(value)) value.forEach((item, index) => texts(item, `${path}[${index}]`, out));
  else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) texts(item, `${path}.${key}`, out);
  }
  return out;
}

/** The shape of a dictionary: which texts it has, whatever they say. */
function shape(strings: Strings): string[] {
  return texts(strings, '').map(([path]) => path);
}

describe('choosing a language', () => {
  it('keeps the one chosen on an earlier visit, whatever the browser asks for', () => {
    expect(pickLanguage('ru', ['en-US'])).toBe('ru');
    expect(pickLanguage('en', ['ru-RU'])).toBe('en');
  });

  it('starts in Russian when the browser lists Russian anywhere', () => {
    expect(pickLanguage(null, ['ru-RU', 'en'])).toBe('ru');
    expect(pickLanguage(null, ['en-US', 'ru'])).toBe('ru');
    expect(pickLanguage(null, ['de-DE', 'en', 'RU'])).toBe('ru');
  });

  it('starts in English for every other browser', () => {
    expect(pickLanguage(null, [])).toBe('en');
    expect(pickLanguage(null, ['en-GB'])).toBe('en');
    expect(pickLanguage(null, ['de', 'fr-CA'])).toBe('en');
    expect(pickLanguage('klingon', ['ja'])).toBe('en');
  });
});

describe('the texts of the page', () => {
  it('names at least the texts of the toolbar and the menu', () => {
    expect(keysInPage().size).toBeGreaterThan(50);
  });

  it.each(ALL)('are all there in %s, with none left over', (_id, strings) => {
    expect([...keysInPage()].sort()).toEqual(Object.keys(strings.html).sort());
  });
});

describe('the dictionaries', () => {
  it('hold the same texts in every language', () => {
    const [first, ...rest] = ALL;
    for (const [, strings] of rest) expect(shape(strings)).toEqual(shape(first[1]));
  });

  it.each(ALL)('leave nothing empty in %s', (_id, strings) => {
    for (const [path, text] of texts(strings, '')) expect(text.trim(), path).not.toBe('');
  });

  it.each(ALL)('name every ant state and every kind of cell in %s', (_id, strings) => {
    expect(strings.inspector.ant.states).toHaveLength(ANT_STATE_COUNT);
    expect(strings.cells).toHaveLength(CELL_INFO.length);
  });

  it('keep Russian out of English, and write Russian in Cyrillic', () => {
    for (const [path, text] of texts(DICTIONARIES.en, '')) expect(text, path).not.toMatch(/[а-яё]/i);
    for (const [path, text] of texts(DICTIONARIES.ru.guide, '')) {
      if (!path.endsWith('.id')) expect(text, path).toMatch(/[а-яё]/i);
    }
  });
});

describe('the guide', () => {
  it('has the same chapters and the same kind of passage at each place in every language', () => {
    const outline = (strings: Strings): string[] =>
      strings.guide.topics.map(
        (topic) => `${topic.id}:${topic.body.map((passage) => (typeof passage === 'string' ? 'p' : 't')).join('')}`,
      );
    const [first, ...rest] = ALL;
    for (const [, strings] of rest) expect(outline(strings)).toEqual(outline(first[1]));
  });
});

describe('numbers and counts', () => {
  const { ru, en } = DICTIONARIES;

  it('group thousands the way each language does', () => {
    expect(ru.colony.foodStored(12_345).replace(/\s/g, ' ')).toBe('12 345 в запасе');
    expect(en.colony.foodStored(12_345)).toBe('12,345 in store');
  });

  it('put the right word form after a number', () => {
    expect(ru.count.eggs(1)).toBe('1 яйцо');
    expect(ru.count.eggs(3)).toBe('3 яйца');
    expect(ru.count.eggs(12)).toBe('12 яиц');
    expect(en.count.eggs(1)).toBe('1 egg');
    expect(en.count.eggs(12)).toBe('12 eggs');
    expect(en.count.larvae(1)).toBe('1 larva');
    expect(en.count.larvae(2)).toBe('2 larvae');
  });

  it('write a span of game time without the parts that are zero', () => {
    expect(ru.time.span(0, 40)).toBe('40 мин');
    expect(ru.time.span(2, 0)).toBe('2 ч');
    expect(en.time.span(2, 30)).toBe('2 h 30 min');
  });
});
