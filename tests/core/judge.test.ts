import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { GOOD_EARLY_MS, GOOD_LATE_MS, LATE_MS, PERFECT_MS, correctedTime, judge, needFor } from '../../src/core/judge';

describe('judge', () => {
  it.each([
    [0, 'perfect'], [-40, 'perfect'], [40, 'perfect'], [-41, 'good'], [41, 'good'], [-140, 'good'], [110, 'good'],
    [111, 'late'], [165, 'late'], [-141, null], [166, null], [-1000, null], [1000, null],
  ] as const)('a press %i ms from the hit is %s', (d, grade) => expect(judge(d)).toBe(grade));

  it('has a perfect window of 80 ms', () => expect(PERFECT_MS * 2).toBe(80));

  it('never gets better further from the hit', async () => {
    const rank = { perfect: 3, good: 2, late: 1, none: 0 };
    await fc.assert(fc.property(fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: 400 }), fc.constantFrom(-1, 1), (a, b, side) => {
      const [near, far] = a < b ? [a, b] : [b, a];
      expect(rank[judge(near * side) ?? 'none']).toBeGreaterThanOrEqual(rank[judge(far * side) ?? 'none']);
    }));
  });

  it('orders its windows', () => {
    expect(PERFECT_MS).toBeLessThan(GOOD_LATE_MS);
    expect(GOOD_LATE_MS).toBeLessThan(LATE_MS);
    expect(PERFECT_MS).toBeLessThan(GOOD_EARLY_MS);
  });

  it('a positive offset moves a press earlier, a negative one later', async () => {
    await fc.assert(fc.property(fc.integer({ min: 0, max: 90000 }), fc.integer({ min: 1, max: 200 }), (t, o) => {
      expect(correctedTime(t, o)).toBeLessThan(t);
      expect(correctedTime(t, -o)).toBeGreaterThan(t);
      expect(correctedTime(t + o, o)).toBe(t);
    }));
  });

  it('a late player with the right offset is judged as if on time', async () => {
    await fc.assert(fc.property(fc.integer({ min: -200, max: 200 }), fc.integer({ min: -160, max: 160 }), (lag, d) => {
      expect(judge(correctedTime(5000 + d + lag, lag) - 5000)).toBe(judge(d));
    }));
  });

  it.each([['slash', 'left'], ['overhead', 'left'], ['thrust', 'left'], ['arrow', 'left'], ['sweep', 'low']] as const)('%s from the left needs %s', (m, need) => expect(needFor(m, 'left')).toBe(need));
});
