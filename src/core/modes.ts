import { BOSSES } from './campaign';
import { Pattern, type BossDef } from './pattern';
import type { EnemyKind } from './types';

export type Mode = 'daily' | 'archive' | 'campaign' | 'endless' | 'dojo' | 'tutorial' | 'rush';

export function endlessPattern(seed: string): Pattern {
  return new Pattern({ seed: `parry-endless-${seed}`, duration: Infinity, from: 0.05, to: 1.2, climb: 170000 });
}

/** The duel behind the title menu. */
export function demoPattern(seed: string): Pattern {
  return new Pattern({ seed: `parry-demo-${seed}`, duration: Infinity, from: 0.25, to: 0.6, climb: 60000, only: 'right' });
}

export function dojoPattern(kind: EnemyKind | 'mixed', seed: string): Pattern {
  return new Pattern({
    seed: `parry-dojo-${seed}`, duration: Infinity, from: 0.3, to: 0.45, climb: 120000,
    maxFoes: kind === 'mixed' ? 3 : 1,
    ...(kind === 'mixed' ? {} : { kinds: [kind] }),
  });
}

/** Boss rush: the four bosses back to back, one set of hearts. */
export const RUSH: readonly (BossDef & { posture: number; from: number; to: number })[] = [
  { ...BOSSES.heron, posture: 30, from: 0.25, to: 0.4 },
  { ...BOSSES.bell, posture: 40, from: 0.4, to: 0.6 },
  { ...BOSSES.reeds, posture: 50, from: 0.55, to: 0.8 },
  { ...BOSSES.stillwater, posture: 66, from: 0.72, to: 1.05 },
];

export function rushPattern(i: number, seed: string): Pattern {
  const b = RUSH[i];
  if (!b) throw new Error(`No rush boss ${i}`);
  return new Pattern({ seed: `parry-rush-${seed}-${i}`, duration: Infinity, from: b.from, to: b.to, climb: 60000, boss: b });
}

/** The four guided lessons. Each repeats until the player has done it. */
export interface Lesson {
  title: string;
  /** `{left}` and friends are swapped for the player's own keys. */
  text: string;
  touch: string;
  kinds: readonly EnemyKind[];
  goal: number;
  counts: 'sides' | 'low' | 'feint' | 'counter';
  rate: number;
}

export const LESSONS: readonly Lesson[] = [
  {
    title: 'Parry left and right',
    text: 'A red glint warns you. Press {left} or {right} toward the attacker when the red ring meets the black one.',
    touch: 'A red glint warns you. Tap the side the attacker is on when the red ring meets the black one.',
    kinds: ['slasher'], goal: 4, counts: 'sides', rate: 0.62,
  },
  {
    title: 'Block low',
    text: 'Crouched attackers cut at your feet. The mark is a triangle. Press {low}.',
    touch: 'Crouched attackers cut at your feet. The mark is a triangle. Swipe down.',
    kinds: ['sweeper'], goal: 2, counts: 'low', rate: 0.66,
  },
  {
    title: 'Read a feint',
    text: 'A hollow glint is a lie. Do nothing. Wait for the solid red one, then parry.',
    touch: 'A hollow glint is a lie. Do nothing. Wait for the solid red one, then tap.',
    kinds: ['feint'], goal: 2, counts: 'feint', rate: 0.7,
  },
  {
    title: 'Strike back',
    text: 'After a perfect parry a red cut opens on the attacker. Press the same side again to strike.',
    touch: 'After a perfect parry a red cut opens on the attacker. Tap the same side again to strike.',
    kinds: ['slasher', 'heavy'], goal: 2, counts: 'counter', rate: 0.66,
  },
];

export function lessonPattern(i: number, round = 0): Pattern {
  const l = LESSONS[i];
  if (!l) throw new Error(`No lesson ${i}`);
  return new Pattern({ seed: `parry-lesson-${i}-${round}`, duration: Infinity, from: 0, to: 0.02, kinds: l.kinds, maxFoes: 1 });
}
