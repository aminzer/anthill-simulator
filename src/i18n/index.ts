import { en } from './en';
import { ru } from './ru';
import type { Language, Strings } from './strings';

export type { Language, Passage, Strings, Topic } from './strings';

/** The languages on offer, in the order the menu lists them, each under its own name for itself. */
export const LANGUAGES: ReadonlyArray<{ id: Language; name: string }> = [
  { id: 'ru', name: 'Русский' },
  { id: 'en', name: 'English' },
];

export const DICTIONARIES: Record<Language, Strings> = { ru, en };

/** Where the browser keeps the language the user chose. */
export const LANGUAGE_KEY = 'anthill-language';

/** What the page is written in when the browser asks for neither language by name. */
const FALLBACK: Language = 'en';

let language: Language = FALLBACK;
const listeners: Array<() => void> = [];

/** Everything the interface says, in the language in force. */
export function t(): Strings {
  return DICTIONARIES[language];
}

export function currentLanguage(): Language {
  return language;
}

/** Switches the language and tells everyone who asked to hear of it. */
export function setLanguage(next: Language): void {
  if (next === language) return;
  language = next;
  for (const listener of listeners) listener();
}

export function onLanguageChange(listener: () => void): void {
  listeners.push(listener);
}

/** A whole number with the digit grouping of the language in force: 12 345 or 12,345. */
export function n(value: number): string {
  return value.toLocaleString(t().locale);
}

function isLanguage(text: string): text is Language {
  return LANGUAGES.some((entry) => entry.id === text);
}

/**
 * The language to start in: the one chosen on an earlier visit, or else the first of the
 * browser's preferred languages that the interface speaks.
 */
export function pickLanguage(saved: string | null, preferred: readonly string[]): Language {
  if (saved !== null && isLanguage(saved)) return saved;
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLanguage(base)) return base;
  }
  return FALLBACK;
}

/** The attributes of the markup that name a text, and where on the element each text goes. */
export const TEXT_ATTRIBUTES: ReadonlyArray<{ key: string; target: 'text' | 'title' | 'aria-label' }> = [
  { key: 'data-i18n', target: 'text' },
  { key: 'data-i18n-title', target: 'title' },
  { key: 'data-i18n-label', target: 'aria-label' },
];

/** Writes the texts of the page itself — everything the markup names by key — in the language in force. */
export function localizePage(): void {
  const strings = t();
  const html = strings.html as unknown as Record<string, string | undefined>;
  document.documentElement.lang = language;
  document.title = strings.pageTitle;
  for (const { key, target } of TEXT_ATTRIBUTES) {
    for (const node of Array.from(document.querySelectorAll(`[${key}]`))) {
      const name = node.getAttribute(key) ?? '';
      const text = html[name];
      if (text === undefined) throw new Error(`No text for "${name}"`);
      if (target === 'text') node.textContent = text;
      else node.setAttribute(target, text);
    }
  }
}
