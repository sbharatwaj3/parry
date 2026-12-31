import { Pattern, type PatternOptions } from './pattern';

/** Calendar day in the player's own time zone, as YYYY-MM-DD. */
export type DayKey = string;

/** Day 1 of the daily duel. */
export const EPOCH: DayKey = '2026-12-01';
export const TRIES = 3;
export const ROUND_MS = 90000;

const DAY_MS = 86400000;

export function dayKey(d: Date): DayKey {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days since 1970. Uses the calendar date only, so clock changes cannot shift it. */
export function dayIndex(key: DayKey): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / DAY_MS);
}

export function keyFromIndex(index: number): DayKey {
  return new Date(index * DAY_MS).toISOString().slice(0, 10);
}

export function isDayKey(v: unknown): v is DayKey {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && keyFromIndex(dayIndex(v)) === v;
}

/** "Day 42". Days before the first one clamp to 1. */
export function dayNumber(key: DayKey): number {
  return Math.max(1, dayIndex(key) - dayIndex(EPOCH) + 1);
}

/** 0 for Monday up to 6 for Sunday. */
export function weekday(key: DayKey): number {
  return (((dayIndex(key) + 3) % 7) + 7) % 7;
}

export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const WEEKDAY_MOOD = ['Still water', 'Light wind', 'Rustling reeds', 'Hard rain', 'Rising tide', 'Thunder', 'The storm'] as const;

export function dailyOptions(key: DayKey): PatternOptions {
  const w = weekday(key) / 6;
  return {
    seed: `parry-daily-${key}`,
    duration: ROUND_MS,
    from: 0.02 + 0.36 * w,
    to: 0.55 + 0.55 * w,
    duelists: w < 0.45 ? [0.6] : [0.42, 0.78],
    finale: true,
  };
}

export function dailyPattern(key: DayKey): Pattern {
  return new Pattern(dailyOptions(key));
}

/** Milliseconds until the next local midnight. */
export function msToNextDay(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

/** The Monday that starts this day's week. */
export function weekStart(key: DayKey): DayKey {
  return keyFromIndex(dayIndex(key) - weekday(key));
}

export interface Streak {
  current: number;
  best: number;
}

/**
 * Streak from the set of days played. Today not being played yet does not
 * break it. Flying across time zones can repeat or skip back a day, which is
 * harmless because only calendar dates are compared.
 */
export function streak(played: Iterable<DayKey>, today: DayKey): Streak {
  const days = [...new Set([...played].map(dayIndex))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = NaN;
  const lengthAt = new Map<number, number>();
  for (const d of days) {
    run = d === prev + 1 ? run + 1 : 1;
    prev = d;
    lengthAt.set(d, run);
    best = Math.max(best, run);
  }
  const t = dayIndex(today);
  // A trip west can make "today" earlier than the last day played.
  const last = days[days.length - 1];
  const anchor = last !== undefined && last === t + 1 ? last : t;
  return { current: lengthAt.get(anchor) ?? lengthAt.get(anchor - 1) ?? 0, best };
}
