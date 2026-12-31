import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEYS, HISTORY_MAX, SAVE_VERSION, beginDaily, betterRun, calibrate, cleanName, dailyStreak, medalCounts, newSave, parseSave,
  record, remap, triesLeft, writeSave, type Finished, type KeyAction, type Run, type Save,
} from '../../src/core/save';
import { MEDAL_ORDER, emptyTally } from '../../src/core/score';
import type { Mode } from '../../src/core/modes';
import { anyDay } from './helpers';

const n = (max: number): fc.Arbitrary<number> => fc.integer({ min: 0, max });
const anyRun: fc.Arbitrary<Run> = fc.record({ score: n(10000), medal: fc.constantFrom(...MEDAL_ORDER), combo: n(200), perfect: n(200), damage: n(40) });
const anyFinish: fc.Arbitrary<Finished> = fc.record({
  mode: fc.constantFrom<Mode>('daily', 'archive', 'campaign', 'endless', 'rush', 'dojo', 'tutorial'),
  run: anyRun, day: anyDay, stage: fc.integer({ min: 1, max: 20 }), cleared: fc.boolean(), bosses: n(4), ms: n(600000),
}).map(({ ms, ...f }) => ({ ...f, title: 'x', at: '2026-12-31T10:00:00.000Z', tally: { ...emptyTally(), timeMs: ms, perfect: f.run.perfect, bestCombo: f.run.combo } }));
const play = (list: Finished[], from = newSave()): Save => list.reduce((s, f) => record(s, f).save, from);
const daily = (day: string, run: Partial<Run> = {}): Finished => ({
  mode: 'daily', title: 'd', day, at: '2026-12-31T10:00:00.000Z', tally: emptyTally(), run: { score: 5000, medal: 'silver', combo: 10, perfect: 10, damage: 0, ...run },
});

describe('saves', () => {
  it('a fresh one loads as itself', () => expect(parseSave(writeSave(newSave()))).toEqual({ status: 'ok', save: newSave() }));
  it('no save at all is new', () => expect(parseSave(null).status).toBe('new'));
  it('anything the game can produce round trips', async () => {
    await fc.assert(fc.property(fc.array(anyFinish, { maxLength: 30 }), (list) => {
      const s = play(list);
      expect(parseSave(writeSave(s))).toEqual({ status: 'ok', save: s });
    }), { numRuns: 80 });
  });
  it.each([['{', 'broken'], ['null', 'broken'], ['[]', 'broken'], ['{}', 'broken'], ['{"version":"3"}', 'broken'], ['{"version":0}', 'broken'], ['{"version":3}', 'broken'], ['{"version":99}', 'newer']])('%s is %s', (text, status) => {
    const r = parseSave(text);
    expect(r.status).toBe(status);
    expect(r.save.version).toBe(SAVE_VERSION);
  });
  it('never throws, and always hands back a save that loads', async () => {
    await fc.assert(fc.property(fc.oneof(fc.string(), fc.json(), fc.jsonValue().map((v) => JSON.stringify({ ...newSave(), daily: v, settings: v, ghost: v, history: v }))), (text) => {
      const r = parseSave(text);
      expect(parseSave(writeSave(r.save))).toEqual({ status: 'ok', save: r.save });
    }), { numRuns: 300 });
  });
  it('keeps the good parts of a damaged save', () => {
    const s = play([daily('2026-12-30')]);
    const r = parseSave(JSON.stringify({ ...s, settings: 'oops' }));
    expect(r.status).toBe('broken');
    expect(r.save.daily).toEqual(s.daily);
    expect(r.save.settings).toEqual(newSave().settings);
  });
});

describe('migrations', () => {
  it('version 1 keeps the name, the best score and the sound choice', () => {
    const r = parseSave(JSON.stringify({ version: 1, name: 'Ash', best: 4321, sound: false }));
    expect(r.status).toBe('migrated');
    expect(r.save.profile.name).toBe('Ash');
    expect(r.save.totals.bestScore).toBe(4321);
    expect(r.save.settings.sound).toBe(false);
  });
  it('version 2 keeps its days, sash and silence', () => {
    const r = parseSave(JSON.stringify({ version: 2, profile: { name: 'Bo', sash: 'moss' }, settings: { sound: true, music: false }, days: { '2026-12-02': 6000, junk: 5 } }));
    expect(r.save.profile).toMatchObject({ name: 'Bo', sash: 'moss' });
    expect(r.save.settings.music).toBe(0);
    expect(Object.keys(r.save.daily)).toEqual(['2026-12-02']);
    expect(r.save.totals.bestScore).toBe(6000);
    expect(dailyStreak(r.save, '2026-12-02').current).toBe(1);
  });
  it('migrated saves then load as current, from any old contents', async () => {
    await fc.assert(fc.property(fc.constantFrom(1, 2), fc.string(), fc.jsonValue(), (version, name, v) => {
      const r = parseSave(JSON.stringify({ version, name, best: v, profile: v, settings: v, days: v }));
      expect(r.status).toBe('migrated');
      expect(parseSave(writeSave(r.save))).toEqual({ status: 'ok', save: r.save });
    }));
  });
});

describe('records only improve', () => {
  const rank = (r: { medal: Run['medal'] } | null | undefined): number => (r ? MEDAL_ORDER.indexOf(r.medal) : -1);
  it('after any round, in any mode', async () => {
    await fc.assert(fc.property(fc.array(anyFinish, { maxLength: 15 }), anyFinish, (list, last) => {
      const a = play(list);
      const b = record(a, last).save;
      for (const d of Object.keys(a.daily)) {
        expect(b.daily[d]!.best!.score).toBeGreaterThanOrEqual(a.daily[d]!.best!.score);
        expect(rank(b.daily[d]!.best)).toBeGreaterThanOrEqual(rank(a.daily[d]!.best));
      }
      for (const d of Object.keys(a.archive)) expect(b.archive[d]!.score).toBeGreaterThanOrEqual(a.archive[d]!.score);
      for (const k of Object.keys(a.campaign).map(Number)) {
        expect(b.campaign[k]!.score).toBeGreaterThanOrEqual(a.campaign[k]!.score);
        expect(rank(b.campaign[k])).toBeGreaterThanOrEqual(rank(a.campaign[k]));
      }
      for (const k of ['bestMs', 'bestScore', 'bestCombo'] as const) expect(b.endless[k]).toBeGreaterThanOrEqual(a.endless[k]);
      expect(b.rush.bosses).toBeGreaterThanOrEqual(a.rush.bosses);
      if (a.rush.bosses === 4) expect(b.rush.bestMs).toBeLessThanOrEqual(a.rush.bestMs);
      for (const k of Object.keys(a.totals) as (keyof Save['totals'])[]) expect(b.totals[k]).toBeGreaterThanOrEqual(a.totals[k]);
    }), { numRuns: 200 });
  });
  it('the better of two runs keeps the best of each', async () => {
    await fc.assert(fc.property(anyRun, anyRun, (a, b) => {
      const c = betterRun(a, b);
      expect(c.score).toBe(Math.max(a.score, b.score));
      expect(c.combo).toBe(Math.max(a.combo, b.combo));
      expect(rank(c)).toBe(Math.max(rank(a), rank(b)));
    }));
  });
  it('practice leaves no trace', () => {
    for (const mode of ['dojo', 'tutorial'] as const) expect(record(newSave(), { ...daily('2026-12-30'), mode })).toEqual({ save: newSave(), newBest: false });
  });
  it('a stage counts only when it is cleared', () => {
    const f: Finished = { ...daily('2026-12-30'), mode: 'campaign', stage: 3, cleared: false };
    expect(record(newSave(), f).save.campaign).toEqual({});
    expect(record(newSave(), { ...f, cleared: true }).save.campaign[3]).toEqual({ score: 5000, medal: 'silver' });
  });
  it('archive rounds do not touch the streak', () => {
    const s = record(newSave(), { ...daily('2026-12-30'), mode: 'archive' }).save;
    expect(dailyStreak(s, '2026-12-31').best).toBe(0);
  });
  it('says when a score is a new best', () => {
    const s = play([daily('2026-12-30')]);
    expect(record(s, daily('2026-12-30', { score: 5001 })).newBest).toBe(true);
    expect(record(s, daily('2026-12-30', { score: 5000 })).newBest).toBe(false);
  });
  it('the ghost is only replaced by a better run', () => {
    const g = (k: number): Finished['ghost'] => ({ day: '2026-12-30', offsetMs: k, presses: [] });
    const s = record(newSave(), { ...daily('2026-12-30'), ghost: g(1)! }).save;
    expect(record(s, { ...daily('2026-12-30', { score: 10 }), ghost: g(2)! }).save.ghost!.offsetMs).toBe(1);
    expect(record(s, { ...daily('2026-12-30', { score: 9000 }), ghost: g(3)! }).save.ghost!.offsetMs).toBe(3);
  });
  it('history is newest first and has a limit', () => {
    const s = play(Array.from({ length: 80 }, (_, i) => daily('2026-12-30', { score: i })));
    expect(s.history.length).toBe(HISTORY_MAX);
    expect(s.history[0]!.score).toBe(79);
  });
  it('one medal is counted per duel, not per try', () => {
    const s = play([daily('2026-12-30'), daily('2026-12-30', { medal: 'gold' }), { ...daily('2026-12-30', { medal: 'bronze' }), mode: 'archive' }]);
    expect(medalCounts(s)).toEqual({ bronze: 0, silver: 0, gold: 1, mirror: 0 });
  });
});

describe('daily tries', () => {
  it('there are three, and a fourth is refused', () => {
    let s = newSave();
    for (const left of [2, 1, 0, 0]) {
      s = beginDaily(s, '2026-12-31');
      expect(triesLeft(s, '2026-12-31')).toBe(left);
    }
    expect(triesLeft(s, '2027-01-01')).toBe(3);
  });
  it('starting a try does not count as a played day until it ends', () => {
    expect(dailyStreak(beginDaily(newSave(), '2026-12-31'), '2026-12-31').current).toBe(0);
  });
});

describe('keys', () => {
  it('any set of changes leaves every action with a key of its own', async () => {
    const code = fc.constantFrom('ArrowLeft', 'ArrowRight', 'ArrowDown', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyP', 'KeyJ', 'KeyK', 'Escape');
    const act = fc.constantFrom<KeyAction>('left', 'right', 'low', 'dodge', 'pause');
    await fc.assert(fc.property(fc.array(fc.tuple(act, code), { maxLength: 25 }), (list) => {
      let k = structuredClone(DEFAULT_KEYS);
      for (const [a, c] of list) {
        k = remap(k, a, c);
        expect(k[a][0]).toBe(c);
        const all = Object.values(k).flat();
        expect(new Set(all).size).toBe(all.length);
        expect(Object.values(k).every((l) => l.length > 0)).toBe(true);
      }
      const s = newSave();
      s.settings.keys = k;
      expect(parseSave(writeSave(s)).save.settings.keys).toEqual(k);
    }), { numRuns: 300 });
  });
});

describe('calibration', () => {
  it('finds a steady lag and ignores a few wild taps', () => {
    expect(calibrate([80, 82, 78, 81, 79, 80, 80, 81, 79, 80, 300, -300])!.offsetMs).toBe(80);
    expect(calibrate([-40, -42, -38, -41, -39, -40])!.offsetMs).toBe(-40);
  });
  it('refuses too few or too scattered taps', () => {
    expect(calibrate([1, 2, 3])).toBeNull();
    expect(calibrate([-300, 300, -250, 250, -200, 200, 280, -280])).toBeNull();
  });
  it('stays within the limit', () => expect(calibrate(Array.from({ length: 12 }, () => 340))!.offsetMs).toBe(200));
});

describe('names', () => {
  it.each([['  Ink  Fox ', 'Ink Fox'], ['', 'Wanderer'], [null, 'Wanderer'], ['a\u0000b\u202e', 'ab'], ['12345678901234567890', '1234567890123456']])('%j becomes %s', (v, out) => expect(cleanName(v)).toBe(out));
});
