/** A whole number with Russian digit grouping: 12 345. */
export function n(value: number): string {
  return value.toLocaleString('ru-RU');
}

/**
 * Picks the Russian word form that goes with a number:
 * 1 муравей (one), 2 муравья (few), 5 муравьёв (many).
 */
export function plural(value: number, one: string, few: string, many: string): string {
  const whole = Math.abs(Math.trunc(value));
  const lastTwo = whole % 100;
  const last = whole % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

/** The number followed by the matching word form: "1 яйцо", "3 яйца", "12 яиц". */
export function count(value: number, one: string, few: string, many: string): string {
  return `${n(value)} ${plural(value, one, few, many)}`;
}
