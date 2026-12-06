/**
 * Picks the Russian word form that goes with a number:
 * 1 муравей (one), 2 муравья (few), 5 муравьёв (many).
 */
export function pluralRu(value: number, one: string, few: string, many: string): string {
  const whole = Math.abs(Math.trunc(value));
  const lastTwo = whole % 100;
  const last = whole % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

/** Picks the English word form that goes with a number: 1 ant, but 0 ants, 2 ants. */
export function pluralEn(value: number, one: string, other: string): string {
  return Math.abs(value) === 1 ? one : other;
}
