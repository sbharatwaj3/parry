import { describe, expect, it } from 'vitest';
import { dojoPattern } from '../../src/core/modes';
import { lesson, nextGoal } from '../../src/core/goal';
import { emptyTally, type Tally } from '../../src/core/score';
import type { Resolution } from '../../src/core/sim';

const t = (o: Partial<Tally> = {}): Tally => ({ ...emptyTally(), survived: true, perfect: 60, ...o });

describe('next goal', () => {
  it.each([
    [1900, 'none', {}, '100 short of bronze', true],
    [300, 'none', {}, '1,700 short of bronze', false],
    [4990, 'bronze', {}, '10 short of silver', true],
    [9000, 'gold', { miss: 1 }, 'One hit away from the Mirror', true],
    [9000, 'gold', { good: 6 }, '2 more perfect parries for the Mirror', true],
    [9000, 'gold', { good: 5 }, '1 more perfect parry for the Mirror', true],
  ] as const)('%i points, %s', (score, medal, tally, text, close) => {
    expect(nextGoal(score, medal, t(tally), true)).toMatchObject({ text, close });
  });
  it('never promises a Mirror where there is none', () => expect(nextGoal(9000, 'gold', t(), false).text).not.toMatch(/Mirror/));
  it('keeps the bar inside its track', () => {
    for (const s of [0, 1999, 2000, 4999, 7499, 10000]) {
      const g = nextGoal(s, s < 2000 ? 'none' : s < 5000 ? 'bronze' : s < 7500 ? 'silver' : 'gold', t(), true);
      expect(g.at).toBeGreaterThanOrEqual(0);
      expect(g.at).toBeLessThanOrEqual(1);
    }
  });
});

describe('what went wrong', () => {
  it('names the foe and what to do, or says nothing after a clean round', () => {
    const p = dojoPattern('sweeper', 'x');
    p.ensure(20000);
    const miss: Resolution = { outcome: 'miss', t: 0, delta: 0 };
    expect(lesson(p, new Map())).toBeNull();
    expect(lesson(p, new Map(p.attacks.slice(0, 2).map((a) => [a.id, miss])))).toBe('The Crocodile got you twice. It cuts low: block down.');
  });
});
