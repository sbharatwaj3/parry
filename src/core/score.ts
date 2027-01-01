import type { Medal, Outcome } from './types';

export const MAX_SCORE = 10000;
export const HEARTS = 3;
/** A heart is four units. A late block chips one unit, a miss takes a heart. */
export const HEART_UNITS = 4;
export const FULL_HP = HEARTS * HEART_UNITS;
export const CHIP_UNITS = 1;
/** The combo where the multiplier tops out. */
export const FULL_COMBO = 50;
/** Mirror forgives this many parries that were good instead of perfect. */
export const MIRROR_SLIPS = 4;

const BASE: Record<Outcome, number> = { perfect: 100, good: 50, late: 10, miss: 0, dodged: 0 };

/** 1.0 at no combo up to 2.0 at a combo of 50. */
export function multiplier(combo: number): number {
  return 1 + Math.min(Math.max(combo, 0), FULL_COMBO) / FULL_COMBO;
}

/** Points for one attack. `combo` is the chain after this attack is counted. */
export function parryPoints(outcome: Outcome, combo: number): number {
  return BASE[outcome] * multiplier(combo);
}

/** Points for a flawless run of n attacks. */
export function maxParryPoints(n: number): number {
  let sum = 0;
  for (let i = 1; i <= n; i++) sum += parryPoints('perfect', i);
  return sum;
}

export interface Tally {
  perfect: number;
  good: number;
  late: number;
  miss: number;
  dodged: number;
  counters: number;
  whiffs: number;
  bestCombo: number;
  /** Sum of parryPoints. */
  points: number;
  hp: number;
  /** Total damage taken in heart units. */
  damage: number;
  timeMs: number;
  survived: boolean;
}

export function emptyTally(): Tally {
  return {
    perfect: 0, good: 0, late: 0, miss: 0, dodged: 0, counters: 0, whiffs: 0,
    bestCombo: 0, points: 0, hp: FULL_HP, damage: 0, timeMs: 0, survived: false,
  };
}

export interface ScoreParts {
  parries: number;
  counters: number;
  clean: number;
  time: number;
  total: number;
}

const PART = { parries: 6500, counters: 1500, clean: 1500, time: 500 } as const;
const share = (value: number, of: number): number => (of <= 0 ? 0 : Math.min(1, Math.max(0, value / of)));

/** Score for a round with a known number of attacks. Always 0 to 10000. */
export function roundScore(t: Tally, attacks: number, durationMs: number): ScoreParts {
  const parries = Math.round(PART.parries * share(t.points, maxParryPoints(attacks)));
  const counters = Math.round(PART.counters * share(t.counters, Math.ceil(attacks * 0.6)));
  // The clean bonus only counts for the part of the round you lasted.
  const lasted = share(t.timeMs, durationMs);
  const clean = Math.round(PART.clean * (t.damage === 0 ? lasted : t.survived ? 0.55 * share(t.hp, FULL_HP) : 0));
  const time = Math.round(PART.time * lasted);
  return { parries, counters, clean, time, total: Math.min(MAX_SCORE, parries + counters + clean + time) };
}

/** Endless has no fixed length, so points ease toward 10000 and never pass it. */
export function endlessScore(t: Tally): ScoreParts {
  const curve = (v: number, k: number): number => 1 - Math.exp(-v / k);
  const parries = Math.round(PART.parries * curve(t.points, 26000));
  const counters = Math.round(PART.counters * curve(t.counters, 80));
  const clean = 0;
  const time = Math.round((PART.time + PART.clean) * curve(t.timeMs, 150000));
  return { parries, counters, clean, time, total: Math.min(MAX_SCORE, parries + counters + clean + time) };
}

export const MEDAL_ORDER: readonly Medal[] = ['none', 'bronze', 'silver', 'gold', 'mirror'];
export const MEDAL_SCORE = { bronze: 2000, silver: 5000, gold: 7200 } as const;
export const MEDAL_NAME: Record<Medal, string> = {
  none: 'No medal', bronze: 'Bronze', silver: 'Silver', gold: 'Gold', mirror: 'Mirror',
};

export function medalFor(score: number, t: Tally, mirrorAllowed: boolean): Medal {
  if (mirrorAllowed && isMirror(t)) return 'mirror';
  if (score >= MEDAL_SCORE.gold) return 'gold';
  if (score >= MEDAL_SCORE.silver) return 'silver';
  if (score >= MEDAL_SCORE.bronze) return 'bronze';
  return 'none';
}

/** 90 seconds, not a scratch, and nearly every parry perfect. Measured at about one day in ten for a skilled player. */
export function isMirror(t: Tally): boolean {
  return t.survived && t.timeMs >= 90000 && t.damage === 0 && t.miss === 0 && t.late === 0 && t.perfect >= 40 && t.good + t.dodged <= MIRROR_SLIPS;
}

export function betterMedal(a: Medal, b: Medal): Medal {
  return MEDAL_ORDER.indexOf(a) >= MEDAL_ORDER.indexOf(b) ? a : b;
}

export function labelFor(score: number, t: Tally): string {
  if (t.survived && t.damage === 0 && score >= 7200) return 'Untouchable';
  if (score >= 7200) return 'Razor calm';
  if (score >= 5000) return 'Steady blade';
  if (score >= 3000) return 'Finding the edge';
  if (score >= 1500) return 'Shaken guard';
  return 'Overwhelmed';
}

export function perfectRate(t: { perfect: number; good: number; late: number; miss: number }): number {
  const n = t.perfect + t.good + t.late + t.miss;
  return n === 0 ? 0 : t.perfect / n;
}
