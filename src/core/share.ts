import { MEDAL_NAME } from './score';
import type { Medal } from './types';

const num = (n: number): string => Math.round(n).toLocaleString('en-US');

/** "Parry Day 42: Gold 8,240, combo 37". Says nothing about the pattern. */
export function shareDaily(day: number, medal: Medal, score: number, combo: number): string {
  return `Parry Day ${day}: ${medal === 'none' ? '' : `${MEDAL_NAME[medal]} `}${num(score)}, combo ${combo}`;
}

export function shareOther(title: string, medal: Medal, score: number, combo: number): string {
  return `Parry ${title}: ${medal === 'none' ? '' : `${MEDAL_NAME[medal]} `}${num(score)}, combo ${combo}`;
}

export function clockText(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
