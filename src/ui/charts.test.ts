import { describe, expect, it } from 'vitest';
import { niceStep } from './charts';

describe('axis steps', () => {
  it('rounds up to 1, 2 or 5 times a power of ten', () => {
    expect(niceStep(0.3)).toBe(1);
    expect(niceStep(1)).toBe(1);
    expect(niceStep(1.4)).toBe(2);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(73)).toBe(100);
    expect(niceStep(140)).toBe(200);
    expect(niceStep(480)).toBe(500);
    expect(niceStep(733)).toBe(1000);
  });
});
