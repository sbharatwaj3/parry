import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  FULL_HP, MAX_SCORE, MEDAL_ORDER, betterMedal, emptyTally, endlessScore, isMirror, labelFor, maxParryPoints, medalFor, multiplier,
  parryPoints, perfectRate, roundScore, type Tally,
} from '../../src/core/score';

const n = (max: number): fc.Arbitrary<number> => fc.integer({ min: 0, max });
const anyTally: fc.Arbitrary<Tally> = fc.record({
  perfect: n(400), good: n(400), late: n(50), miss: n(12), dodged: n(50), counters: n(400), whiffs: n(400), bestCombo: n(400),
  points: n(200000), hp: n(FULL_HP), damage: n(200), timeMs: n(900000), survived: fc.boolean(),
});
const clean = (patch: Partial<Tally> = {}): Tally => ({ ...emptyTally(), survived: true, timeMs: 90000, bestCombo: 50, perfect: 80, ...patch });

describe('score', () => {
  it('is a whole number from 0 to 10000 for anything at all', async () => {
    await fc.assert(fc.property(anyTally, n(400), n(300000), (t, attacks, ms) => {
      for (const s of [roundScore(t, attacks, ms).total, endlessScore(t).total]) {
        expect(Number.isInteger(s)).toBe(true);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(MAX_SCORE);
      }
    }), { numRuns: 500 });
  });

  it('gives 0 for doing nothing and 10000 for doing everything', () => {
    expect(roundScore({ ...emptyTally(), damage: 12, hp: 0 }, 80, 90000).total).toBe(0);
    expect(roundScore(clean({ points: maxParryPoints(80), counters: 48 }), 80, 90000).total).toBe(10000);
  });

  it('goes up with more points, counters and time', async () => {
    await fc.assert(fc.property(anyTally, n(5000), n(20), n(9000), (t, p, c, ms) => {
      const more = { ...t, points: t.points + p, counters: t.counters + c, timeMs: t.timeMs + ms };
      expect(roundScore(more, 80, 90000).total).toBeGreaterThanOrEqual(roundScore(t, 80, 90000).total);
      expect(endlessScore(more).total).toBeGreaterThanOrEqual(endlessScore(t).total);
    }));
  });

  it('a perfect is never worth less than a good, whatever the combos', async () => {
    await fc.assert(fc.property(n(300), n(300), (a, b) => {
      expect(parryPoints('perfect', a)).toBeGreaterThanOrEqual(parryPoints('good', b));
    }));
  });

  it('ranks good above late above a miss', () => {
    expect(parryPoints('good', 0)).toBeGreaterThan(parryPoints('late', 0));
    expect(parryPoints('late', 0)).toBeGreaterThan(parryPoints('miss', 0));
    expect(parryPoints('dodged', 50)).toBe(0);
  });

  it('the multiplier climbs from 1 to 2 and stops', () => {
    expect([0, 25, 50, 500, -3].map(multiplier)).toEqual([1, 1.5, 2, 2, 1]);
  });

  it('pays the clean bonus only without damage, and a smaller one for surviving', () => {
    const full = roundScore(clean(), 80, 90000).clean;
    const hurt = roundScore(clean({ damage: 4, hp: 8 }), 80, 90000).clean;
    const dead = roundScore({ ...clean({ damage: 12, hp: 0 }), survived: false }, 80, 90000).clean;
    expect(full).toBe(1500);
    expect(hurt).toBeGreaterThan(0);
    expect(hurt).toBeLessThan(full);
    expect(dead).toBe(0);
  });
});

describe('medals', () => {
  it.each([[0, 'none'], [2499, 'none'], [2500, 'bronze'], [4999, 'bronze'], [5000, 'silver'], [7199, 'silver'], [7200, 'gold'], [10000, 'gold']] as const)('%i points is %s', (s, m) => {
    expect(medalFor(s, emptyTally(), true)).toBe(m);
  });

  it('Mirror needs every condition', () => {
    expect(isMirror(clean())).toBe(true);
    for (const spoil of [{ bestCombo: 49 }, { damage: 1 }, { miss: 1 }, { late: 1 }, { timeMs: 89999 }, { survived: false }]) expect(isMirror(clean(spoil))).toBe(false);
  });

  it('Mirror only ever comes with no hits and a combo of 50', async () => {
    await fc.assert(fc.property(anyTally, n(10000), (t, s) => {
      if (medalFor(s, t, true) !== 'mirror') return;
      expect(t.damage).toBe(0);
      expect(t.miss).toBe(0);
      expect(t.bestCombo).toBeGreaterThanOrEqual(50);
      expect(t.timeMs).toBeGreaterThanOrEqual(90000);
    }), { numRuns: 500 });
  });

  it('Mirror is only given where it is allowed', () => expect(medalFor(9000, clean(), false)).toBe('gold'));

  it('the better of two medals is at least as good as both', async () => {
    const m = fc.constantFrom(...MEDAL_ORDER);
    await fc.assert(fc.property(m, m, (a, b) => {
      const c = MEDAL_ORDER.indexOf(betterMedal(a, b));
      expect(c).toBe(Math.max(MEDAL_ORDER.indexOf(a), MEDAL_ORDER.indexOf(b)));
    }));
  });
});

describe('labels', () => {
  it.each([[9000, 'Untouchable'], [6000, 'Steady blade'], [3500, 'Finding the edge'], [2000, 'Shaken guard'], [200, 'Overwhelmed']])('%i is "%s"', (s, l) => expect(labelFor(s, clean())).toBe(l));
  it('a hit turns Untouchable into Razor calm', () => expect(labelFor(9000, clean({ damage: 1 }))).toBe('Razor calm'));
  it('perfect rate handles an empty record', () => {
    expect(perfectRate({ perfect: 0, good: 0, late: 0, miss: 0 })).toBe(0);
    expect(perfectRate({ perfect: 3, good: 1, late: 0, miss: 0 })).toBe(0.75);
  });
});
