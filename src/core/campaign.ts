import { Pattern, type BossDef, type PatternOptions } from './pattern';
import type { EnemyKind, Medal } from './types';

export interface Stage {
  n: number;
  name: string;
  /** One line shown on the stage card. */
  note: string;
  seconds: number;
  from: number;
  to: number;
  kinds: readonly EnemyKind[];
  boss?: BossDef & { posture: number };
}

const S: EnemyKind = 'slasher';
const H: EnemyKind = 'heavy';
const F: EnemyKind = 'feint';
const L: EnemyKind = 'sweeper';
const A: EnemyKind = 'archer';
const D: EnemyKind = 'duelist';

export const BOSSES = {
  heron: { name: 'Pale Heron', strikes: [3, 4], posture: 48, style: { low: 0.14, fake: 0, heavy: 0.16, cross: 0 } },
  bell: { name: 'Ashen Bell', strikes: [3, 5], posture: 64, style: { low: 0.34, fake: 0.06, heavy: 0.34, cross: 0.1 } },
  reeds: { name: 'Hollow Reed', strikes: [4, 6], posture: 82, style: { low: 0.2, fake: 0.36, heavy: 0.08, cross: 0.3 } },
  stillwater: { name: 'Stillwater', strikes: [5, 8], posture: 150, style: { low: 0.27, fake: 0.24, heavy: 0.13, cross: 0.36 } },
} as const satisfies Record<string, BossDef & { posture: number }>;

export const STAGES: readonly Stage[] = [
  { n: 1, name: 'First Lamp', note: 'Jackals, one at a time.', seconds: 24, from: 0, to: 0.05, kinds: [S] },
  { n: 2, name: 'The Long Breath', note: 'The Ox winds up slowly. Wait.', seconds: 32, from: 0.02, to: 0.14, kinds: [S, H] },
  { n: 3, name: 'Cut Grass', note: 'Crocodiles cut low.', seconds: 34, from: 0.05, to: 0.2, kinds: [S, L] },
  { n: 4, name: 'Two Doors', note: 'All three so far, from both sides.', seconds: 38, from: 0.1, to: 0.28, kinds: [S, H, L] },
  { n: 5, name: 'Pale Heron', note: 'Boss. Break their posture before time runs out.', seconds: 80, from: 0.14, to: 0.36, kinds: [D], boss: BOSSES.heron },
  { n: 6, name: 'False Dawn', note: 'Hollow glints are lies.', seconds: 42, from: 0.16, to: 0.36, kinds: [S, F] },
  { n: 7, name: 'String Song', note: 'The Hoopoe shoots from afar.', seconds: 44, from: 0.18, to: 0.42, kinds: [S, A] },
  { n: 8, name: 'Mud and Sky', note: 'High, low, high.', seconds: 46, from: 0.24, to: 0.5, kinds: [H, L, A] },
  { n: 9, name: 'The Liar\'s Bridge', note: 'Foxes in a crowd.', seconds: 50, from: 0.26, to: 0.52, kinds: [S, F, L] },
  { n: 10, name: 'Ashen Bell', note: 'Boss. Heavy blows and low sweeps.', seconds: 90, from: 0.32, to: 0.6, kinds: [D], boss: BOSSES.bell },
  { n: 11, name: 'Rain of Reeds', note: 'Arrows over everything.', seconds: 52, from: 0.33, to: 0.62, kinds: [A, S, F] },
  { n: 12, name: 'Iron Orchard', note: 'Oxen hide the quick ones.', seconds: 54, from: 0.42, to: 0.7, kinds: [H, S, A] },
  { n: 13, name: 'Undertow', note: 'Crocodiles and liars.', seconds: 56, from: 0.44, to: 0.74, kinds: [L, F, S] },
  { n: 14, name: 'Five Lanterns', note: 'Everyone at once.', seconds: 60, from: 0.44, to: 0.7, kinds: [S, H, F, L, A] },
  { n: 15, name: 'Hollow Reed', note: 'Boss. Half of what you see is false.', seconds: 100, from: 0.58, to: 0.88, kinds: [D], boss: BOSSES.reeds },
  { n: 16, name: 'Broken Weather', note: 'Fast from the first step.', seconds: 54, from: 0.32, to: 0.52, kinds: [S, F, A] },
  { n: 17, name: 'The Narrow Stair', note: 'Low cuts in quick strings.', seconds: 62, from: 0.64, to: 0.94, kinds: [L, S, H] },
  { n: 18, name: 'Thousand Threads', note: 'Arrows and lies.', seconds: 60, from: 0.54, to: 0.8, kinds: [A, F, L] },
  { n: 19, name: 'Last Light', note: 'The whole company.', seconds: 66, from: 0.64, to: 0.94, kinds: [S, H, F, L, A] },
  { n: 20, name: 'Stillwater', note: 'Final boss. Everything you have learned.', seconds: 120, from: 0.95, to: 1.25, kinds: [D], boss: BOSSES.stillwater },
];

export function stage(n: number): Stage {
  const s = STAGES[n - 1];
  if (!s) throw new Error(`No stage ${n}`);
  return s;
}

export function stageOptions(s: Stage): PatternOptions {
  const base: PatternOptions = { seed: `parry-stage-${s.n}`, duration: s.seconds * 1000, from: s.from, to: s.to, kinds: s.kinds };
  return s.boss ? { ...base, boss: s.boss } : { ...base, finale: true };
}

export const stagePattern = (s: Stage): Pattern => new Pattern(stageOptions(s));

export type CampaignProgress = Record<number, { medal: Medal; score: number }>;

/** A stage opens when the one before it is cleared. */
export function unlocked(n: number, p: CampaignProgress): boolean {
  return n === 1 || p[n - 1] !== undefined;
}

export function clearedCount(p: CampaignProgress): number {
  return STAGES.filter((s) => p[s.n] !== undefined).length;
}

/** First stage not cleared yet, or null when all are done. */
export function nextStage(p: CampaignProgress): number | null {
  return STAGES.find((s) => p[s.n] === undefined)?.n ?? null;
}
