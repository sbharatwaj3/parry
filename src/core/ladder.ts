import { dayIndex, keyFromIndex, weekStart, type DayKey } from './daily';
import { Rng } from './rng';

export interface Rival {
  name: string;
  /** Average daily score. */
  skill: number;
}

/** Computer rivals. They are made up, and the ladder page says so. */
export const RIVALS: readonly Rival[] = [
  { name: 'Moth', skill: 1700 },
  { name: 'Tin Kettle', skill: 2500 },
  { name: 'Barley', skill: 3300 },
  { name: 'Second Crow', skill: 4100 },
  { name: 'Lantern Jo', skill: 4900 },
  { name: 'Wren', skill: 5700 },
  { name: 'Old Gravel', skill: 6500 },
  { name: 'Needle', skill: 7400 },
  { name: 'Quiet Storm', skill: 8300 },
];

export interface LadderRow {
  name: string;
  total: number;
  you: boolean;
  rank: number;
}

export function rivalScore(r: Rival, day: DayKey): number {
  const rng = new Rng(`ladder-${r.name}-${day}`);
  return Math.round(Math.max(200, Math.min(9900, r.skill + rng.gauss() * 700)));
}

/** Standings for the week of `today`, adding one daily duel at a time. */
export function ladder(today: DayKey, best: Readonly<Record<DayKey, number>>, name: string): LadderRow[] {
  const start = dayIndex(weekStart(today));
  const days = Array.from({ length: dayIndex(today) - start + 1 }, (_, i) => keyFromIndex(start + i));
  const rows = RIVALS.map((r) => ({ name: r.name, you: false, total: days.reduce((s, d) => s + rivalScore(r, d), 0) }));
  rows.push({ name, you: true, total: days.reduce((s, d) => s + (best[d] ?? 0), 0) });
  rows.sort((a, b) => b.total - a.total || Number(b.you) - Number(a.you));
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}
