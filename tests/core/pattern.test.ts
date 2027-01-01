import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { STAGES, stagePattern } from '../../src/core/campaign';
import { WEEKDAY_NAMES, dailyPattern, keyFromIndex, dayIndex } from '../../src/core/daily';
import { ENEMIES, ENEMY_KINDS, leadFor } from '../../src/core/enemies';
import { MIN_GAP_MS, MIN_TELEGRAPH_MS } from '../../src/core/judge';
import { LESSONS, RUSH, dojoPattern, endlessPattern, lessonPattern, rushPattern, demoPattern } from '../../src/core/modes';
import { Pattern, pace } from '../../src/core/pattern';
import { Rng } from '../../src/core/rng';
import type { EnemyKind } from '../../src/core/types';
import { anyDay, perfectRun } from './helpers';

/** The fairness rules every pattern in the game has to keep. */
function fair(p: Pattern): void {
  expect(p.attacks.length).toBeGreaterThan(0);
  p.attacks.forEach((a, i) => {
    expect(a.impact - a.glint).toBeGreaterThanOrEqual(MIN_TELEGRAPH_MS);
    expect(a.windup).toBeLessThan(a.glint);
    expect(a.windup).toBeGreaterThanOrEqual(0);
    expect(a.need).toBe(a.move === 'sweep' ? 'low' : a.side);
    for (const f of a.fakes) {
      expect(f).toBeGreaterThanOrEqual(a.windup);
      // A fake must be over before the real one shows, or it cannot be read.
      expect(a.glint - f).toBeGreaterThanOrEqual(300);
    }
    const next = p.attacks[i + 1];
    if (next) expect(next.impact - a.impact).toBeGreaterThanOrEqual(MIN_GAP_MS);
  });
  for (const f of p.foes) {
    expect(f.enter).toBeGreaterThanOrEqual(0);
    expect(f.attacks.length).toBeGreaterThan(0);
  }
}
const upTo = (p: Pattern, ms: number): Pattern => {
  p.ensure(ms);
  return p;
};

describe('fair patterns', () => {
  it('every daily duel for ten years follows the rules', async () => {
    await fc.assert(fc.property(anyDay, (d) => fair(dailyPattern(d))), { numRuns: 150 });
  });
  it.each(STAGES.map((s) => [s.n, s] as const))('stage %i follows the rules', (_, s) => fair(stagePattern(s)));
  it.each(RUSH.map((b, i) => [b.name, i] as const))('rush boss %s follows the rules', (_, i) => fair(upTo(rushPattern(i, 'x'), 120000)));
  it.each(LESSONS.map((l, i) => [l.title, i] as const))('lesson "%s" follows the rules', (_, i) => fair(upTo(lessonPattern(i), 60000)));
  it.each([...ENEMY_KINDS, 'mixed'] as (EnemyKind | 'mixed')[])('dojo %s follows the rules', (k) => fair(upTo(dojoPattern(k, 's'), 90000)));
  it('endless follows the rules for six minutes', async () => {
    await fc.assert(fc.property(fc.string(), (s) => fair(upTo(endlessPattern(s), 360000))), { numRuns: 12 });
  });
});

describe('a perfect player', () => {
  it('clears any daily with no hits, no whiffs, 10000 points', async () => {
    await fc.assert(fc.property(anyDay, (d) => {
      const { tally, score } = ((s) => ({ tally: s.tally, score: s.score() }))(perfectRun({ pattern: dailyPattern(d) }));
      expect(tally).toMatchObject({ survived: true, damage: 0, miss: 0, late: 0, good: 0, whiffs: 0 });
      expect(score.total).toBe(10000);
    }), { numRuns: 60 });
  });
  it.each(STAGES.map((s) => [s.n, s] as const))('clears stage %i untouched', (_, s) => {
    const sim = perfectRun({ pattern: stagePattern(s), ...(s.boss ? { bossHp: s.boss.posture } : {}) });
    expect(sim.tally.survived).toBe(true);
    expect(sim.tally.damage).toBe(0);
  });
  it.each(RUSH.map((b, i) => [b.name, i] as const))('breaks %s in boss rush', (_, i) => {
    const sim = perfectRun({ pattern: rushPattern(i, 'r'), bossHp: RUSH[i]!.posture });
    expect(sim.tally).toMatchObject({ survived: true, damage: 0 });
  });
  it('is still standing after five minutes of Endless', () => {
    const p = endlessPattern('long');
    const sim = perfectRun({ pattern: p });
    expect(sim.time).toBeGreaterThanOrEqual(300000);
    expect(sim.tally.damage).toBe(0);
  });
});

describe('building a pattern', () => {
  it('the same date gives the same duel', async () => {
    await fc.assert(fc.property(anyDay, (d) => {
      expect(dailyPattern(d).foes).toEqual(dailyPattern(d).foes);
    }), { numRuns: 30 });
  });
  it('different dates give different duels', () => {
    const seen = new Set(Array.from({ length: 60 }, (_, i) => JSON.stringify(dailyPattern(keyFromIndex(dayIndex('2026-12-01') + i)).attacks.map((a) => a.impact))));
    expect(seen.size).toBe(60);
  });
  it('does not depend on how it is asked for', async () => {
    await fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 9000 }), { minLength: 5, maxLength: 30 }), (steps) => {
      const a = endlessPattern('chunks');
      let t = 0;
      for (const s of steps) a.ensure((t += s));
      const b = endlessPattern('chunks');
      b.ensure(t);
      expect(a.attacks).toEqual(b.attacks);
    }), { numRuns: 40 });
  });
  it('keeps attacks in order and ids unique', () => {
    const p = upTo(endlessPattern('ids'), 120000);
    expect(new Set(p.attacks.map((a) => a.id)).size).toBe(p.attacks.length);
    expect(p.attacks.map((a) => a.impact)).toEqual(p.attacks.map((a) => a.impact).sort((x, y) => x - y));
  });
  it('gives the first hit time to be seen', async () => {
    await fc.assert(fc.property(anyDay, (d) => { expect(dailyPattern(d).attacks[0]!.impact).toBeGreaterThanOrEqual(1900); }), { numRuns: 40 });
  });
  it('a daily ends with exactly one marked final strike, and it is the last', async () => {
    await fc.assert(fc.property(anyDay, (d) => {
      const list = dailyPattern(d).attacks;
      expect(list.filter((a) => a.final)).toEqual([list[list.length - 1]]);
      expect(list[list.length - 1]!.impact).toBeLessThan(90000);
    }), { numRuns: 60 });
  });
  it('every daily brings a duelist', async () => {
    await fc.assert(fc.property(anyDay, (d) => { expect(dailyPattern(d).foes.some((f) => f.kind === 'duelist')).toBe(true); }), { numRuns: 60 });
  });
  it('a dojo with one enemy brings only that enemy', () => {
    for (const k of ENEMY_KINDS) expect(new Set(upTo(dojoPattern(k, 'o'), 60000).foes.map((f) => f.kind))).toEqual(new Set([k]));
  });
  it('the title demo shows off both sides of the stage', () => {
    const p = upTo(demoPattern('2026-12-31'), 120000);
    fair(p);
    expect(new Set(p.attacks.map((a) => a.side))).toEqual(new Set(['left', 'right']));
  });
  it('bosses fight alone', () => {
    const p = stagePattern(STAGES[19]!);
    expect(new Set(p.foes.map((f) => f.boss))).toEqual(new Set(['Stillwater']));
    p.foes.forEach((f, i) => {
      if (i > 0) expect(f.attacks[0]!.impact).toBeGreaterThan(p.foes[i - 1]!.attacks.at(-1)!.impact);
    });
  });
});

describe('difficulty', () => {
  const mean = (f: (d: string) => number, w: number): number => {
    const first = dayIndex('2026-12-07') + w;
    let s = 0;
    for (let i = 0; i < 30; i++) s += f(keyFromIndex(first + i * 7));
    return s / 30;
  };
  const hits = WEEKDAY_NAMES.map((_, w) => mean((d) => dailyPattern(d).attacks.length, w));
  it('Sunday has more attacks than Monday', () => expect(hits[6]!).toBeGreaterThan(hits[0]! * 1.1));
  it('the second half of the week is harder than the first', () => expect(hits[4]! + hits[5]! + hits[6]!).toBeGreaterThan(hits[0]! + hits[1]! + hits[2]!));
  it('Sunday lies more than Monday', () => {
    const fakes = (d: string): number => dailyPattern(d).attacks.reduce((s, a) => s + a.fakes.length, 0);
    expect(mean(fakes, 6)).toBeGreaterThan(mean(fakes, 0));
  });
  it('each round speeds up', () => {
    let early = 0;
    let late = 0;
    for (let i = 0; i < 40; i++) {
      for (const a of dailyPattern(keyFromIndex(dayIndex('2026-12-07') + i)).attacks) {
        if (a.impact < 30000) early++;
        else if (a.impact >= 55000 && a.impact < 85000) late++;
      }
    }
    expect(late).toBeGreaterThan(early * 1.2);
  });
  it('pace only rises, and never past the fair gap', async () => {
    await fc.assert(fc.property(fc.double({ min: 0, max: 2, noNaN: true }), fc.double({ min: 0, max: 2, noNaN: true }), (a, b) => {
      const [lo, hi] = a < b ? [pace(a), pace(b)] : [pace(b), pace(a)];
      expect(hi.rate).toBeGreaterThanOrEqual(lo.rate);
      expect(hi.crowd).toBeGreaterThanOrEqual(lo.crowd);
      expect(hi.gap).toBeLessThanOrEqual(lo.gap);
      expect(hi.gap).toBeGreaterThanOrEqual(MIN_GAP_MS);
    }));
  });
  it('the glint never gets shorter than the minimum', async () => {
    await fc.assert(fc.property(fc.integer({ min: 0, max: 900 }), fc.double({ min: 0, max: 5, noNaN: true }), (b, x) => { expect(leadFor(b, x)).toBeGreaterThanOrEqual(MIN_TELEGRAPH_MS); }));
  });
});

describe('enemies', () => {
  const strings = (k: EnemyKind, x: number): ReturnType<typeof ENEMIES.slasher.string>[] => {
    const rng = new Rng(`test-${k}`);
    return Array.from({ length: 300 }, () => ENEMIES[k].string(rng, x));
  };
  it('Quick Slasher makes one to three quick slashes', () => {
    const all = strings('slasher', 0.9);
    expect(new Set(all.map((s) => s.length))).toEqual(new Set([1, 2, 3]));
    expect(all.flat().every((m) => m.move === 'slash' && m.windup < 800)).toBe(true);
  });
  it('Heavy Overhead makes one blow with a long wind-up', () => {
    expect(strings('heavy', 0.5).every((s) => s.length === 1 && s[0]!.move === 'overhead' && s[0]!.windup >= 1400)).toBe(true);
  });
  it('Feint always lies first, then strikes for real', () => {
    for (const s of strings('feint', 0.9)) {
      expect(s[0]!.fakes!.length).toBeGreaterThanOrEqual(1);
      expect(Math.min(...s[0]!.fakes!)).toBeGreaterThan(s[0]!.lead);
    }
  });
  it('Feint sometimes lies twice when it is fast', () => {
    expect(strings('feint', 1.1).some((s) => s[0]!.fakes!.length === 2)).toBe(true);
    expect(strings('feint', 0.3).every((s) => s[0]!.fakes!.length === 1)).toBe(true);
  });
  it('Low Sweeper only sweeps', () => expect(strings('sweeper', 0.9).flat().every((m) => m.move === 'sweep')).toBe(true));
  it('Archer only shoots, from far away', () => {
    expect(strings('archer', 0.9).flat().every((m) => m.move === 'arrow')).toBe(true);
    expect(ENEMIES.archer.lane).toBe('far');
  });
  it('Duelist mixes high, low and false in long strings', () => {
    const all = strings('duelist', 0.8);
    expect(all.every((s) => s.length >= 4)).toBe(true);
    expect(new Set(all.flat().map((m) => m.move))).toEqual(new Set(['slash', 'thrust', 'sweep', 'overhead']));
    expect(all.flat().some((m) => m.fakes)).toBe(true);
    expect(all.flat().some((m) => m.cross)).toBe(true);
  });
  it.each(ENEMY_KINDS)('%s has a name and a hint', (k) => {
    expect(ENEMIES[k].name.length).toBeGreaterThan(3);
    expect(ENEMIES[k].hint).toMatch(/\.$/);
    expect(ENEMIES[k].kind).toBe(k);
  });
});
