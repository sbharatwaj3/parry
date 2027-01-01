import { describe, expect, it } from 'vitest';
import { NEWCOMER, REGULAR, SKILLED, runHuman, type Human } from '../../src/core/human';
import { dailyPattern, dayIndex, keyFromIndex } from '../../src/core/daily';
import { medalFor } from '../../src/core/score';

const MONDAY = dayIndex('2026-12-28');
const play = (who: Human, days: number[], n: number) => days.flatMap((d) => Array.from({ length: n }, (_, i) => runHuman({ pattern: dailyPattern(keyFromIndex(MONDAY + d)) }, who, `${d}-${i}`)));
const weeks = (day: number, n: number): number[] => Array.from({ length: n }, (_, w) => day + 7 * w);
const medal = (s: ReturnType<typeof runHuman>): string => medalFor(s.score().total, s.tally, true);

describe('the daily for real people', () => {
  it('a skilled player earns the Mirror on about one day in ten', () => {
    const runs = play(SKILLED, Array.from({ length: 84 }, (_, d) => d), 4);
    const rate = runs.filter((s) => medal(s) === 'mirror').length / runs.length;
    expect(rate).toBeGreaterThan(0.05);
    expect(rate).toBeLessThan(0.16);
  });

  it('Sunday is harder than Monday, and neither is hopeless for a regular', () => {
    const lasted = (day: number): number => { const r = play(REGULAR, weeks(day, 12), 6); return r.filter((s) => s.tally.survived).length / r.length; };
    const mon = lasted(0);
    const sun = lasted(6);
    expect(mon).toBeGreaterThan(sun);
    expect(mon).toBeGreaterThan(0.6);
    expect(sun).toBeGreaterThan(0.35);
  });

  it('a newcomer has a fair shot at bronze on a Monday', () => {
    const r = play(NEWCOMER, weeks(0, 12), 8);
    // Three tries a day: a third per try is better than two days in three.
    expect(r.filter((s) => medal(s) !== 'none').length / r.length).toBeGreaterThan(0.33);
  });
});
