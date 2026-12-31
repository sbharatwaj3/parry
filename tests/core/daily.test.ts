import * as fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { EPOCH, dayIndex, dayKey, dayNumber, isDayKey, keyFromIndex, msToNextDay, streak, weekStart, weekday } from '../../src/core/daily';
import { anyDay } from './helpers';

const TZ = process.env['TZ'];
afterEach(() => {
  if (TZ === undefined) delete process.env['TZ'];
  else process.env['TZ'] = TZ;
});
const add = (d: string, n: number): string => keyFromIndex(dayIndex(d) + n);

describe('days', () => {
  it.each([['2026-12-01', 1], ['2026-12-31', 31], ['2027-01-11', 42], ['2026-01-01', 1]])('%s is Day %i', (d, n) => expect(dayNumber(d)).toBe(n));
  it.each([['2026-12-07', 0], ['2026-12-13', 6], ['2026-12-31', 3], ['2028-02-29', 1]])('%s is weekday %i', (d, n) => expect(weekday(d)).toBe(n));
  it('keys and indexes convert both ways', async () => {
    await fc.assert(fc.property(fc.integer({ min: -20000, max: 60000 }), (i) => {
      expect(dayIndex(keyFromIndex(i))).toBe(i);
      expect(isDayKey(keyFromIndex(i))).toBe(true);
    }));
  });
  it('weeks start on Monday and hold their day', async () => {
    await fc.assert(fc.property(anyDay, (d) => {
      expect(weekday(weekStart(d))).toBe(0);
      expect(dayIndex(d) - dayIndex(weekStart(d))).toBe(weekday(d));
    }));
  });
  it.each(['', '2026-13-01', '2026-02-30', '26-1-1', 'today', 5, null, '__proto__'])('%s is not a day', (v) => expect(isDayKey(v)).toBe(false));
  it('counts down to local midnight', () => {
    expect(msToNextDay(new Date(2026, 11, 31, 23, 59, 59))).toBe(1000);
    expect(msToNextDay(new Date(2026, 11, 31, 0, 0, 0))).toBe(86400000);
  });
});

describe('time zones', () => {
  const at = '2026-12-31T23:30:00Z';
  it.each([['Pacific/Kiritimati', '2027-01-01'], ['Asia/Tokyo', '2027-01-01'], ['UTC', '2026-12-31'], ['America/Los_Angeles', '2026-12-31'], ['Pacific/Pago_Pago', '2026-12-31']])('in %s it is %s', (tz, key) => {
    process.env['TZ'] = tz;
    expect(dayKey(new Date(at))).toBe(key);
  });
  it.each(['America/New_York', 'Europe/London', 'Australia/Lord_Howe', 'America/Sao_Paulo'])('walking a year in %s never skips or repeats a day', (tz) => {
    process.env['TZ'] = tz;
    for (let i = 0; i < 365; i++) {
      const noon = new Date(2027, 0, 1 + i, 12);
      expect(dayIndex(dayKey(noon))).toBe(dayIndex('2027-01-01') + i);
      expect(dayIndex(dayKey(new Date(noon.getTime() + msToNextDay(noon))))).toBe(dayIndex('2027-01-01') + i + 1);
    }
  });
});

describe('streaks', () => {
  const t = '2027-03-10';
  const back = (...n: number[]): string[] => n.map((i) => add(t, -i));
  it.each([
    ['nothing played', [], 0, 0], ['today only', [0], 1, 1], ['three in a row', [0, 1, 2], 3, 3], ['today not played yet', [1, 2, 3], 3, 3],
    ['a missed day', [0, 2, 3, 4], 1, 3], ['two missed days', [2, 3], 0, 2], ['a flight west', [-1, 0, 1], 3, 3],
  ] as [string, number[], number, number][])('%s', (_, days, current, best) => expect(streak(back(...days), t)).toEqual({ current, best }));
  it('run across month ends, leap days and the new year', () => {
    expect(streak(['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01').current).toBe(3);
    expect(streak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01').current).toBe(3);
  });
  it('do not care about order or repeats', async () => {
    await fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 40 }), { maxLength: 60 }), (days) => {
      const keys = days.map((n) => add(t, -n));
      expect(streak([...keys, ...keys].reverse(), t)).toEqual(streak(keys, t));
    }));
  });
  it('the best is never below the current, and playing today never lowers either', async () => {
    await fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 40 }), { maxLength: 40 }), (days) => {
      const keys = days.map((n) => add(t, -n));
      const a = streak(keys, t);
      const b = streak([...keys, t], t);
      expect(a.best).toBeGreaterThanOrEqual(a.current);
      expect(b.current).toBeGreaterThanOrEqual(Math.max(1, a.current));
      expect(b.best).toBeGreaterThanOrEqual(a.best);
    }));
  });
  it('counts one more each day for someone who never misses', () => {
    const played: string[] = [];
    for (let i = 0; i < 100; i++) {
      const d = add(EPOCH, i);
      played.push(d);
      expect(streak(played, d).current).toBe(i + 1);
    }
  });
});
