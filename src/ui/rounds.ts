import { stage, stagePattern } from '../core/campaign';
import { WEEKDAY_NAMES, dailyPattern, dayNumber, weekday, type DayKey } from '../core/daily';
import { ENEMIES } from '../core/enemies';
import { RUSH, dojoPattern, endlessPattern, lessonPattern, rushPattern, type Mode } from '../core/modes';
import type { Pattern } from '../core/pattern';
import type { EnemyKind } from '../core/types';
import { DAY_THEMES, type Theme } from '../render/backdrop';

/** Everything needed to start, restart or replay a round. */
export interface Round {
  mode: Mode;
  title: string;
  theme: Theme;
  pattern(): Pattern;
  bossHp?: number;
  bossName?: string;
  day?: DayKey;
  stage?: number;
  rate?: number;
  kind?: EnemyKind | 'mixed';
  /** Boss rush: which boss, and the seed shared by all four. */
  rush?: { i: number; seed: string };
  safe?: boolean;
  lesson?: number;
}

export const dailyRound = (day: DayKey): Round => ({
  mode: 'daily', title: `Day ${dayNumber(day)}`, theme: DAY_THEMES[weekday(day)]!, day, pattern: () => dailyPattern(day),
});

export const archiveRound = (day: DayKey): Round => ({ ...dailyRound(day), mode: 'archive', title: `Day ${dayNumber(day)}, ${WEEKDAY_NAMES[weekday(day)]!}` });

export function stageRound(n: number): Round {
  const s = stage(n);
  const themes: Theme[] = ['hills', 'reeds', 'bamboo', 'tide', 'hall', 'pines', 'rain', 'reeds', 'tide', 'hall', 'rain', 'pines', 'tide', 'bamboo', 'hall', 'storm', 'hills', 'reeds', 'storm', 'hall'];
  return {
    mode: 'campaign', title: `Stage ${n}: ${s.name}`, theme: themes[n - 1]!, stage: n, pattern: () => stagePattern(s),
    ...(s.boss ? { bossHp: s.boss.posture, bossName: s.boss.name } : {}),
  };
}

export const endlessRound = (seed: string): Round => ({ mode: 'endless', title: 'Endless', theme: 'storm', pattern: () => endlessPattern(seed) });

export const dojoRound = (kind: EnemyKind | 'mixed', rate: number, seed: string): Round => ({
  mode: 'dojo', title: kind === 'mixed' ? 'Dojo: Everyone' : `Dojo: ${ENEMIES[kind].name}`, theme: 'hall', kind, rate, safe: true, pattern: () => dojoPattern(kind, seed),
});

export function rushRound(i: number, seed: string): Round {
  const b = RUSH[i]!;
  return { mode: 'rush', title: 'Boss Rush', theme: 'hall', pattern: () => rushPattern(i, seed), bossHp: b.posture, bossName: `${i + 1} of 4: ${b.name}`, rush: { i, seed } };
}

export const lessonRound = (i: number): Round => ({ mode: 'tutorial', title: 'Tutorial', theme: 'hall', safe: true, lesson: i, pattern: () => lessonPattern(i) });
