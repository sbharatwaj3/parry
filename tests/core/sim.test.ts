import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { stage, stagePattern } from '../../src/core/campaign';
import { dailyPattern } from '../../src/core/daily';
import { judge } from '../../src/core/judge';
import { dojoPattern, endlessPattern } from '../../src/core/modes';
import { Pattern } from '../../src/core/pattern';
import { FULL_HP, HEART_UNITS } from '../../src/core/score';
import { COUNTER_MS, DODGE_COOLDOWN_MS, FUMBLE_MS, MEND_BLOCKS, MERCY_MS, Sim, WHIFF_LOCK_MS } from '../../src/core/sim';
import type { Action, EnemyKind } from '../../src/core/types';
import { answer, anyDay, anyPresses, perfectRun, playList } from './helpers';

const DAY = '2026-12-09';
const day = (): Pattern => dailyPattern(DAY);
const only = (kind: EnemyKind, seed = 'one'): Pattern => {
  const p = dojoPattern(kind, seed);
  p.ensure(30000);
  return p;
};

describe('same input, same round', () => {
  it('for any seed and any presses', async () => {
    await fc.assert(fc.property(fc.string(), anyPresses(40000), (seed, list) => {
      const run = (): unknown => {
        const { sim, events } = playList({ pattern: endlessPattern(seed) }, list, 41000);
        return { t: sim.tally, s: sim.score(), time: sim.time, events };
      };
      expect(run()).toEqual(run());
    }), { numRuns: 60 });
  });
  it('a recorded round replays exactly', async () => {
    await fc.assert(fc.property(anyDay, anyPresses(90000), fc.integer({ min: -200, max: 200 }), (d, list, offsetMs) => {
      const a = playList({ pattern: dailyPattern(d), offsetMs }, list).sim;
      const b = new Sim({ pattern: dailyPattern(d), offsetMs });
      b.replay(a.presses, Infinity);
      expect(b.tally).toEqual(a.tally);
      expect(b.score()).toEqual(a.score());
      expect(b.presses).toEqual(a.presses);
    }), { numRuns: 60 });
  });
  it('a replay can be fed in pieces', () => {
    const a = perfectRun({ pattern: day() });
    const b = new Sim({ pattern: day() });
    for (let t = 0; t <= 92000; t += 137) b.replay(a.presses, t);
    expect(b.tally).toEqual(a.tally);
  });
});

describe('any round at all', () => {
  it('keeps every number inside its limits', async () => {
    await fc.assert(fc.property(anyDay, anyPresses(90000), (d, list) => {
      const { sim } = playList({ pattern: dailyPattern(d) }, list);
      const t = sim.tally;
      expect(t.hp).toBeGreaterThanOrEqual(0);
      expect(t.hp).toBeLessThanOrEqual(FULL_HP);
      expect(t.survived).toBe(t.hp > 0);
      expect(t.damage).toBeGreaterThanOrEqual(FULL_HP - t.hp);
      expect(t.bestCombo).toBeLessThanOrEqual(t.perfect);
      expect(t.counters).toBeLessThanOrEqual(t.perfect);
      expect(t.whiffs).toBeGreaterThanOrEqual(0);
      const s = sim.score().total;
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(10000);
    }), { numRuns: 80 });
  });
  it('an idle player loses after three hits', () => {
    const { sim, events } = playList({ pattern: day() }, []);
    expect(sim.tally).toMatchObject({ miss: 3, hp: 0, survived: false });
    expect(events.at(-1)).toMatchObject({ type: 'end', survived: false });
  });
  it('mashing every key does not survive', () => {
    const list = Array.from({ length: 900 }, (_, i) => ({ at: i * 100, action: (['left', 'right', 'low'] as Action[])[i % 3]! }));
    expect(playList({ pattern: day() }, list).sim.tally.survived).toBe(false);
  });
  it('does nothing more once it is over', () => {
    const { sim } = playList({ pattern: day() }, []);
    const before = structuredClone(sim.tally);
    sim.press('left', sim.time);
    sim.step();
    expect(sim.tally).toEqual(before);
    expect(sim.drain()).toEqual([]);
  });
});

describe('timing', () => {
  it.each([[0, 'perfect'], [-40, 'perfect'], [-90, 'good'], [70, 'good'], [120, 'late']] as const)('a parry %i ms off counts as %s', (d, grade) => {
    const { sim } = answer(only('heavy'), () => d, {}, 1);
    expect(sim.tally[grade]).toBe(1);
  });
  it('no press is a miss and costs one heart', () => {
    const { sim } = answer(only('heavy'), () => null, {}, 1);
    expect(sim.tally).toMatchObject({ miss: 1, hp: FULL_HP - HEART_UNITS, damage: HEART_UNITS });
  });
  it('a late block costs a quarter heart', () => {
    const { sim } = answer(only('heavy'), () => 120, {}, 1);
    expect(sim.tally).toMatchObject({ late: 1, hp: FULL_HP - 1 });
  });
  it('good and perfect cost nothing', () => {
    for (const d of [0, 70]) expect(answer(only('heavy'), () => d, {}, 1).sim.tally).toMatchObject({ damage: 0, miss: 0, hp: FULL_HP });
  });
  it('the wrong side does not count', () => {
    const p = only('slasher');
    const a = p.attacks[0]!;
    const wrong = a.need === 'left' ? 'right' : 'left';
    expect(playList({ pattern: p }, [{ at: a.impact, action: wrong }], a.impact + 300).sim.tally).toMatchObject({ miss: 1, perfect: 0, whiffs: 1 });
  });
  it('the offset setting moves every judgment by exactly that much', async () => {
    await fc.assert(fc.property(fc.integer({ min: -200, max: 200 }), fc.integer({ min: -115, max: 135 }), (offsetMs, d) => {
      const { sim } = answer(only('heavy'), () => d, { offsetMs }, 1);
      expect(sim.tally[judge(d)!]).toBe(1);
      const r = [...sim.results.values()][0]!;
      expect(r.delta).toBeCloseTo(d);
    }), { numRuns: 150 });
  });
  it('a player who is 100 ms late misses perfects without the offset and lands them with it', () => {
    const lag = 100;
    const play = (offsetMs: number): number => {
      const p = day();
      return playList({ pattern: p, offsetMs }, p.attacks.map((a) => ({ at: a.impact + lag, action: a.need as Action }))).sim.tally.perfect;
    };
    expect(play(0)).toBe(0);
    expect(play(lag)).toBe(day().attacks.length);
  });
  it('perfect never scores less than good, for any mix', async () => {
    await fc.assert(fc.property(anyDay, fc.array(fc.boolean(), { minLength: 130, maxLength: 130 }), (d, coin) => {
      const p = dailyPattern(d);
      const mix = answer(p, (a) => (coin[a.id % 130] ? 0 : 70)).sim.score().total;
      const all = answer(dailyPattern(d), () => 0).sim.score().total;
      expect(all).toBeGreaterThanOrEqual(mix);
    }), { numRuns: 40 });
  });
});

describe('combo', () => {
  it('grows with each perfect', () => {
    const { events } = answer(day(), () => 0, {}, 12);
    expect(events.flatMap((e) => (e.type === 'resolve' ? [e.combo] : []))).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });
  it('a good parry keeps it, neither up nor down', () => {
    const p = day();
    const { events } = answer(p, (a) => (a.id === p.attacks[4]!.id ? 70 : 0), {}, 8);
    expect(events.flatMap((e) => (e.type === 'resolve' ? [e.combo] : []))).toEqual([1, 2, 3, 4, 4, 5, 6, 7]);
  });
  it.each([['late block', 120], ['miss', null]] as const)('a %s breaks it', (_, d) => {
    const p = day();
    const { events } = answer(p, (a) => (a.id === p.attacks[3]!.id ? d : 0), {}, 6);
    expect(events.flatMap((e) => (e.type === 'resolve' ? [e.combo] : []))).toEqual([1, 2, 3, 0, 1, 2]);
  });
  it('swinging at nothing breaks it and leaves you open for a moment', () => {
    const p = only('heavy');
    const a = p.attacks[0]!;
    const t = a.impact + COUNTER_MS + 100;
    const { sim, events } = playList({ pattern: p }, [{ at: a.impact, action: a.need }, { at: t, action: 'low' }], t + 50);
    expect(events.find((e) => e.type === 'whiff')).toMatchObject({ lostCombo: 1 });
    expect(sim.combo).toBe(0);
    expect(sim.lockedUntil).toBe(t + WHIFF_LOCK_MS);
  });
  it('a double tap right after a parry is forgiven', () => {
    const p = only('sweeper');
    const a = p.attacks[0]!;
    const { sim } = playList({ pattern: p }, [{ at: a.impact, action: 'low' }, { at: a.impact + 60, action: 'low' }], a.impact + 200);
    expect(sim.tally.whiffs).toBe(0);
    expect(sim.combo).toBe(1);
  });
});

describe('counters', () => {
  const after = (gap: number, d = 0): Sim => {
    const p = only('heavy');
    const a = p.attacks[0]!;
    return playList({ pattern: p }, [{ at: a.impact + d, action: a.need }, { at: a.impact + d + gap, action: a.need }], a.impact + 1200).sim;
  };
  it('a second press after a perfect parry strikes back', () => expect(after(200).tally.counters).toBe(1));
  it('cuts the attacker down when its string is over', () => expect(after(200).downed.size).toBe(1));
  it('is not possible after the opening closes', () => expect(after(COUNTER_MS + 40).tally).toMatchObject({ counters: 0, whiffs: 1 }));
  it('needs a perfect parry, but trying after a good one is forgiven once', () => expect(after(250, 70).tally).toMatchObject({ counters: 0, whiffs: 0, good: 1 }));
  it('one opening gives one counter', () => {
    const p = only('heavy');
    const a = p.attacks[0]!;
    const list = [0, 150, 300, 450].map((g) => ({ at: a.impact + g, action: a.need as Action }));
    expect(playList({ pattern: p }, list, a.impact + 900).sim.tally.counters).toBe(1);
  });
});

describe('feints', () => {
  it('parrying the fake is a whiff marked as baited', () => {
    const p = only('feint');
    const a = p.attacks[0]!;
    const { events } = playList({ pattern: p }, [{ at: a.fakes[0]! + 100, action: a.need }], a.impact - 150);
    expect(events.find((e) => e.type === 'whiff')).toMatchObject({ baited: true });
  });
  it('a fake never hurts you if you wait', () => {
    const p = only('feint');
    const a = p.attacks[0]!;
    expect(playList({ pattern: p }, [{ at: a.impact, action: a.need }], a.impact + 100).sim.tally).toMatchObject({ perfect: 1, damage: 0 });
  });
  it('there is time to recover from a bait and still parry', () => {
    for (let i = 0; i < 40; i++) {
      const p = only('feint', `r${i}`);
      const a = p.attacks[0]!;
      const { sim } = playList({ pattern: p }, [{ at: a.fakes[0]! + 250, action: a.need }, { at: a.impact, action: a.need }], a.impact + 60);
      expect(sim.tally.perfect).toBe(1);
    }
  });
});

describe('dodge', () => {
  const p = (): Pattern => only('heavy');
  it('avoids the hit but earns nothing', () => {
    const q = p();
    const a = q.attacks[0]!;
    const { sim } = playList({ pattern: q }, [{ at: a.impact - 100, action: 'dodge' }], a.impact + 300);
    expect(sim.tally).toMatchObject({ dodged: 1, damage: 0, points: 0 });
  });
  it('keeps the combo', () => {
    const q = p();
    const [a, b] = q.attacks;
    const { sim } = playList({ pattern: q }, [{ at: a!.impact, action: a!.need }, { at: b!.impact - 100, action: 'dodge' }], b!.impact + 200);
    expect(sim.combo).toBe(1);
  });
  it('cannot be spammed', () => {
    const { events } = playList({ pattern: p() }, Array.from({ length: 40 }, (_, i) => ({ at: i * 50, action: 'dodge' as const })), 2050);
    const times = events.flatMap((e) => (e.type === 'dodge' ? [e.t] : []));
    expect(times.length).toBe(2);
    expect(times[1]! - times[0]!).toBeGreaterThanOrEqual(DODGE_COOLDOWN_MS);
  });
  it('two thumbs landing a little apart is still a dodge, not a whiff', () => {
    const { sim } = playList({ pattern: p() }, [{ at: 500, action: 'left' }, { at: 540, action: 'dodge' }], 700);
    expect(sim.tally.whiffs).toBe(0);
  });
});

describe('hearts and bosses', () => {
  it('safe rounds never end from damage', () => {
    const sim = new Sim({ pattern: only('slasher'), safe: true });
    sim.advance(30000);
    expect(sim.over).toBe(false);
    expect(sim.tally.hp).toBe(FULL_HP);
    expect(sim.tally.miss).toBeGreaterThan(5);
  });
  it('can start with fewer hearts', () => expect(new Sim({ pattern: day(), startHp: 5 }).tally.hp).toBe(5));
  it('a boss falls when its posture is gone', () => {
    const s = stage(5);
    const sim = perfectRun({ pattern: stagePattern(s), bossHp: s.boss!.posture });
    expect(sim.bossHp).toBe(0);
    expect(sim.time).toBeLessThan(s.seconds * 1000);
  });
  it('outlasting a boss without breaking it is a loss', () => {
    const s = stage(5);
    const sim = new Sim({ pattern: stagePattern(s), bossHp: s.boss!.posture, safe: true });
    sim.advance(200000);
    expect(sim.over).toBe(true);
    expect(sim.tally.survived).toBe(false);
  });
  it('a good parry wears a boss down half as much as a perfect one', () => {
    const left = (d: number): number => {
      const { sim } = answer(stagePattern(stage(5)), () => d, { bossHp: 100 }, 3);
      return 100 - sim.bossHp;
    };
    expect(left(0)).toBe(6);
    expect(left(70)).toBe(3);
  });
});

describe('kindness after a slip', () => {
  /** Answer every attack dead on, except those `skip` says to leave. */
  const run = (skip: (i: number) => boolean, startHp = FULL_HP): { sim: Sim; mends: number } => {
    const p = only('slasher', 'mercy');
    const sim = new Sim({ pattern: p, startHp });
    let mends = 0;
    for (const [i, a] of p.attacks.slice(0, 24).entries()) {
      sim.advance(a.impact);
      if (!skip(i)) sim.press(a.need, a.impact);
      sim.step();
      mends += sim.drain().filter((e) => e.type === 'mend').length;
    }
    return { sim, mends };
  };
  it('a second hit inside the mercy time costs nothing', () => {
    const p = only('slasher', 'mercy');
    const sim = new Sim({ pattern: p });
    const close = p.attacks.findIndex((a, i) => i > 0 && a.impact - p.attacks[i - 1]!.impact < MERCY_MS);
    expect(close).toBeGreaterThan(0);
    for (const [i, a] of p.attacks.slice(0, close + 1).entries()) {
      sim.advance(a.impact);
      if (i < close - 1) sim.press(a.need, a.impact);
      sim.step();
    }
    sim.advance(p.attacks[close]!.impact + 400);
    expect(sim.tally.miss).toBe(2);
    expect(sim.tally.hp).toBe(FULL_HP - HEART_UNITS);
  });
  it(`${MEND_BLOCKS} clean blocks relight one lamp, and never more than you began with`, () => {
    const { sim, mends } = run((i) => i === 0);
    expect(mends).toBe(1);
    expect(sim.tally.hp).toBe(FULL_HP);
    expect(run(() => false).mends).toBe(0);
  });
  it('the wrong key is a shorter stumble than swinging at nothing', () => {
    const p = only('slasher', 'mercy');
    const a = p.attacks[0]!;
    const sim = new Sim({ pattern: p });
    sim.advance(a.impact - 100);
    sim.press(a.need === 'left' ? 'right' : 'left', a.impact - 100);
    sim.step();
    expect(sim.lockedUntil).toBe(a.impact - 100 + FUMBLE_MS);
    sim.advance(a.impact);
    sim.press(a.need, a.impact);
    sim.step();
    expect(sim.results.get(a.id)!.outcome).toBe('perfect');
  });
});
