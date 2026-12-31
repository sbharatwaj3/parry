import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { STAGES, clearedCount, nextStage, stage, unlocked } from '../../src/core/campaign';
import { GameClock } from '../../src/core/clock';
import { RIVALS, ladder } from '../../src/core/ladder';
import { bestMoment } from '../../src/core/moment';
import { Rng } from '../../src/core/rng';
import { clockText, shareDaily, shareOther } from '../../src/core/share';
import { BLADES, SASHES, chosen, isOpen } from '../../src/core/unlocks';
import { VS_LIVES, VS_QUICK, VS_WINDUP, Versus, type Seat, type VsAction } from '../../src/core/versus';

describe('campaign', () => {
  it('has 20 stages with a boss every fifth', () => {
    expect(STAGES.map((s) => s.n)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(STAGES.filter((s) => s.boss).map((s) => s.n)).toEqual([5, 10, 15, 20]);
  });
  it('opens one stage at a time', () => {
    const p = { 1: { medal: 'gold', score: 1 }, 2: { medal: 'none', score: 1 } } as const;
    expect([1, 2, 3, 4].map((n) => unlocked(n, p))).toEqual([true, true, true, false]);
    expect(nextStage(p)).toBe(3);
    expect(clearedCount(p)).toBe(2);
    expect(nextStage(Object.fromEntries(STAGES.map((s) => [s.n, p[1]])))).toBeNull();
  });
  it('has no stage 0 or 21', () => {
    expect(() => stage(0)).toThrow();
    expect(() => stage(21)).toThrow();
  });
});

describe('sharing', () => {
  it('matches the promised text', () => expect(shareDaily(42, 'gold', 8240, 37)).toBe('Parry Day 42: Gold 8,240, combo 37'));
  it('leaves out a medal that was not won', () => expect(shareDaily(3, 'none', 900, 2)).toBe('Parry Day 3: 900, combo 2'));
  it('names other modes', () => expect(shareOther('Stage 7', 'silver', 6100, 20)).toBe('Parry Stage 7: Silver 6,100, combo 20'));
  it.each([[0, '0:00'], [59999, '0:59'], [60000, '1:00'], [605000, '10:05']])('%i ms reads %s', (ms, t) => expect(clockText(ms)).toBe(t));
});

describe('round clock', () => {
  it('runs at its rate', () => {
    const c = new GameClock(1000, 0, 0.5);
    expect(c.at(1200)).toBe(100);
  });
  it('a hit-stop holds time, then lets go', () => {
    const c = new GameClock(0);
    c.freeze(100, 80);
    expect(c.at(150)).toBe(100);
    expect(c.frozen(150)).toBe(true);
    expect(c.at(200)).toBe(120);
  });
  it('a press stamped before a hit-stop still lands where it was', () => {
    const c = new GameClock(0);
    c.freeze(100, 80);
    expect(c.at(90)).toBe(90);
  });
  it('pause stops everything until resume', () => {
    const c = new GameClock(0);
    c.pause(500);
    expect(c.at(9000)).toBe(500);
    c.resume(9000);
    expect(c.at(9010)).toBe(510);
  });
  it('never runs backwards, whatever happens to it', async () => {
    const op = fc.record({ kind: fc.constantFrom('freeze', 'rate', 'pause', 'resume', 'wait'), dt: fc.integer({ min: 0, max: 300 }), v: fc.integer({ min: 1, max: 200 }) });
    await fc.assert(fc.property(fc.array(op, { maxLength: 60 }), (ops) => {
      const c = new GameClock(0);
      let wall = 0;
      let last = 0;
      for (const o of ops) {
        wall += o.dt;
        if (o.kind === 'freeze') c.freeze(wall, o.v);
        else if (o.kind === 'rate') c.setRate(wall, o.v / 100);
        else if (o.kind === 'pause') c.pause(wall);
        else if (o.kind === 'resume') c.resume(wall);
        const t = c.at(wall);
        expect(t).toBeGreaterThanOrEqual(last - 1e-6);
        last = t;
      }
    }), { numRuns: 300 });
  });
});

describe('best moment', () => {
  it('is nothing for an empty round', () => expect(bestMoment([])).toBeNull());
  it('finds the busiest stretch', () => {
    const m = bestMoment([{ t: 1000, weight: 1 }, { t: 30000, weight: 2 }, { t: 30800, weight: 3 }, { t: 31500, weight: 2 }, { t: 60000, weight: 4 }])!;
    expect(m.from).toBeLessThan(30000);
    expect(m.to).toBeGreaterThan(31500);
    expect(m.to).toBeLessThan(33000);
  });
});

describe('unlocks', () => {
  const none = { bronze: 0, silver: 0, gold: 0, mirror: 0 };
  it('some are free from the start', () => {
    expect(SASHES.filter((s) => isOpen(s, none)).length).toBe(4);
    expect(BLADES.filter((s) => isOpen(s, none)).length).toBe(1);
  });
  it('medals open the rest, and more medals never close one', async () => {
    const c = fc.record({ bronze: fc.nat(9), silver: fc.nat(9), gold: fc.nat(9), mirror: fc.nat(2) });
    await fc.assert(fc.property(c, c, (a, b) => {
      const more = { bronze: a.bronze + b.bronze, silver: a.silver + b.silver, gold: a.gold + b.gold, mirror: a.mirror + b.mirror };
      for (const i of [...SASHES, ...BLADES]) if (isOpen(i, a)) expect(isOpen(i, more)).toBe(true);
    }));
    expect([...SASHES, ...BLADES].every((i) => isOpen(i, { bronze: 9, silver: 9, gold: 9, mirror: 1 }))).toBe(true);
  });
  it('a locked or unknown choice falls back to the first', () => {
    expect(chosen(SASHES, 'night', none).id).toBe('vermilion');
    expect(chosen(SASHES, 'nope', none).id).toBe('vermilion');
    expect(chosen(SASHES, 'moss', none).id).toBe('moss');
  });
});

describe('ladder', () => {
  it('has nine rivals and you, in order', () => {
    const rows = ladder('2026-12-31', { '2026-12-31': 9000, '2026-12-28': 9000 }, 'Me');
    expect(rows.length).toBe(RIVALS.length + 1);
    expect(rows.find((r) => r.you)!.total).toBe(18000);
    rows.forEach((r, i) => {
      expect(r.rank).toBe(i + 1);
      if (i) expect(r.total).toBeLessThanOrEqual(rows[i - 1]!.total);
    });
  });
  it('starts over every Monday', () => expect(ladder('2027-01-04', { '2027-01-03': 9000 }, 'Me').find((r) => r.you)!.total).toBe(0));
  it('is the same every time you look', () => expect(ladder('2026-12-31', {}, 'a')).toEqual(ladder('2026-12-31', {}, 'a')));
});

describe('random numbers', () => {
  it('stay in range and repeat for the same seed', async () => {
    await fc.assert(fc.property(fc.oneof(fc.string(), fc.integer()), (seed) => {
      const a = new Rng(seed);
      const b = new Rng(seed);
      for (let i = 0; i < 20; i++) {
        const v = a.next();
        expect(v).toBe(b.next());
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(1);
        const k = a.int(3, 7);
        expect(k).toBe(b.int(3, 7));
        expect(k >= 3 && k <= 7).toBe(true);
      }
    }));
  });
});

describe('two players', () => {
  const run = (list: [number, Seat, VsAction][], until: number): Versus => {
    const v = new Versus();
    for (const [t, seat, a] of list) {
      v.advance(t);
      v.press(seat, a, t);
    }
    v.advance(until);
    return v;
  };
  it('a strike nobody answers lands', () => expect(run([[0, 0, 'high']], 2000).fighters[1].lives).toBe(VS_LIVES - 1));
  it('a guard at the right height and time stops it', () => {
    const v = run([[0, 0, 'high'], [VS_WINDUP, 1, 'guardHigh']], 2000);
    expect(v.fighters[1]).toMatchObject({ lives: VS_LIVES, perfects: 1 });
  });
  it('the wrong height does not', () => expect(run([[0, 0, 'low'], [VS_WINDUP, 1, 'guardHigh']], 2000).fighters[1].lives).toBe(VS_LIVES - 1));
  it('striking again before the glint is a feint', () => {
    const v = run([[0, 0, 'high'], [150, 0, 'high']], 2000);
    expect(v.fighters[1].lives).toBe(VS_LIVES);
    expect(v.drain().map((e) => e.type)).toContain('feint');
  });
  it('a perfect parry makes the next strike quicker', () => {
    const v = run([[0, 0, 'high'], [VS_WINDUP, 1, 'guardHigh'], [VS_WINDUP + 100, 1, 'low']], VS_WINDUP + 120);
    const s = v.fighters[1].strike!;
    expect(s.impact - s.start).toBe(VS_QUICK);
  });
  it('first to five wins, and it is fair to both seats', () => {
    for (const seat of [0, 1] as const) {
      const v = run(Array.from({ length: 10 }, (_, i) => [i * 1300, seat, 'high'] as [number, Seat, VsAction]), 14000);
      expect(v.over).toBe(true);
      expect(v.fighters[seat].lives).toBe(VS_LIVES);
      expect(v.drain().at(-1)).toEqual({ type: 'win', seat });
    }
  });
  it('always ends or keeps lives in range for any presses', async () => {
    const press = fc.tuple(fc.integer({ min: 0, max: 400 }), fc.constantFrom<Seat>(0, 1), fc.constantFrom<VsAction>('high', 'low', 'guardHigh', 'guardLow'));
    await fc.assert(fc.property(fc.array(press, { maxLength: 120 }), (list) => {
      let t = 0;
      const v = run(list.map(([d, s, a]) => [(t += d), s, a]), t + 3000);
      for (const f of v.fighters) {
        expect(f.lives).toBeGreaterThanOrEqual(0);
        expect(f.lives).toBeLessThanOrEqual(VS_LIVES);
      }
      expect(v.over).toBe(v.fighters.some((f) => f.lives === 0));
    }));
  });
});
