import { ENEMIES } from './enemies';
import type { Pattern } from './pattern';
import { MEDAL_NAME, MEDAL_SCORE, MIRROR_SLIPS, type Tally } from './score';
import type { Resolution } from './sim';
import type { EnemyKind, Medal } from './types';

export interface Goal {
  /** What to chase next, in one line. */
  text: string;
  /** How far along, 0 to 1. */
  at: number;
  /** Missed it by a whisker. */
  close: boolean;
}

/** The next medal and how far off it was. `mirror` is false where the Mirror cannot be won. */
export function nextGoal(score: number, medal: Medal, t: Tally, mirror: boolean): Goal {
  const next = (['bronze', 'silver', 'gold'] as const).find((m) => score < MEDAL_SCORE[m]);
  if (next && medal !== 'mirror') {
    const need = MEDAL_SCORE[next];
    const short = need - score;
    return { text: `${short.toLocaleString('en-US')} short of ${next}`, at: score / need, close: short <= need * 0.12 };
  }
  if (!mirror || medal === 'mirror') return { text: medal === 'mirror' ? 'Nothing left to win here. Go and show someone.' : `${MEDAL_NAME.gold} is the top prize here`, at: 1, close: false };
  const slips = t.good + t.dodged;
  const hits = t.miss + t.late;
  if (!t.survived || hits > 0) return { text: hits === 1 ? 'One hit away from the Mirror' : 'Mirror next: finish without a scratch', at: 0.9, close: hits === 1 };
  const over = slips - MIRROR_SLIPS;
  return { text: `${over} more perfect ${over === 1 ? 'parry' : 'parries'} for the Mirror`, at: t.perfect / (t.perfect + Math.max(1, over)), close: over <= 4 };
}

const ADVICE: Record<EnemyKind, string> = {
  slasher: 'Its cuts come in quick strings, so stay on that side.',
  heavy: 'It winds up for ages. Wait for the glint, not the swing.',
  feint: 'A hollow star is a lie. Press only on the solid one.',
  sweeper: 'It cuts low: block down.',
  archer: 'Press when the arrow lands, not when it leaves.',
  duelist: 'It switches sides mid-string. Watch the ring, not the blade.',
};

/** Who did the damage, and what to do about it. Null after a clean round. */
export function lesson(pattern: Pattern, results: ReadonlyMap<number, Resolution>): string | null {
  const by = new Map<EnemyKind, number>();
  for (const a of pattern.attacks) {
    if (results.get(a.id)?.outcome !== 'miss') continue;
    const kind = pattern.foes[a.foe]!.kind;
    by.set(kind, (by.get(kind) ?? 0) + 1);
  }
  const worst = [...by].sort((a, b) => b[1] - a[1])[0];
  if (!worst) return null;
  const [kind, n] = worst;
  return `The ${ENEMIES[kind].name} got you ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}. ${ADVICE[kind]}`;
}
