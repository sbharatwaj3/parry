import { MIN_TELEGRAPH_MS } from './judge';
import type { Rng } from './rng';
import type { EnemyKind, Move } from './types';

/** One strike in an enemy's string. Times are milliseconds. */
export interface MoveSpec {
  move: Move;
  /** Time since this enemy's previous hit. Ignored for the first strike. */
  gap: number;
  /** How long before the hit the wind-up starts. */
  windup: number;
  /** How long before the hit the real glint shows. */
  lead: number;
  /** Fake glints, in milliseconds before the hit. */
  fakes?: number[];
  /** Cross to the other side before this strike. */
  cross?: boolean;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  /** One line for the dojo and help pages. */
  hint: string;
  lane: 'near' | 'far';
  /** How often it turns up at intensity x (0 calm to about 1.2 frantic). */
  weight(x: number): number;
  string(rng: Rng, x: number): MoveSpec[];
}

/** Glint lead shrinks as the round heats up, but never below the minimum. */
export function leadFor(base: number, x: number): number {
  return Math.max(MIN_TELEGRAPH_MS + 20, Math.round(base * (1.36 - 0.4 * x)));
}

const follow = (lead: number, rng: Rng, x: number): number =>
  Math.round(lead + 70 + rng.range(20, 240 - 130 * Math.min(1, x)));

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  slasher: {
    kind: 'slasher',
    name: 'Jackal',
    hint: 'Short wind-up, one to three cuts. Parry toward its side.',
    lane: 'near',
    weight: (x) => 5 - 2 * x,
    string(rng, x) {
      const lead = leadFor(430, x);
      const cuts = 1 + (rng.chance(0.25 + 0.45 * x) ? 1 : 0) + (rng.chance(0.4 * x) ? 1 : 0);
      return Array.from({ length: cuts }, () => ({
        move: 'slash' as const,
        gap: follow(lead, rng, x),
        windup: lead + 170,
        lead,
      }));
    },
  },
  heavy: {
    kind: 'heavy',
    name: 'Great Ox',
    hint: 'Long horns and a long, slow wind-up. Do not swing until it glints.',
    lane: 'near',
    weight: (x) => 1.6 + 0.4 * x,
    string(rng, x) {
      const lead = leadFor(520, x);
      return [{ move: 'overhead', gap: 0, windup: Math.round(1450 + rng.range(0, 450)), lead }];
    },
  },
  feint: {
    kind: 'feint',
    name: 'Two-Faced Fox',
    hint: 'A hollow glint is a lie. Wait for the solid red one.',
    lane: 'near',
    weight: (x) => 0.7 + 2.4 * x,
    string(rng, x) {
      const lead = leadFor(420, x);
      const first = Math.round(lead + rng.range(360, 560));
      const fakes = [first];
      if (rng.chance(Math.max(0, x - 0.55))) fakes.unshift(first + Math.round(rng.range(320, 440)));
      const list: MoveSpec[] = [
        { move: 'slash', gap: 0, windup: Math.max(...fakes) + 280, lead, fakes },
      ];
      if (rng.chance(0.35 * x)) list.push({ move: 'slash', gap: follow(lead, rng, x), windup: lead + 160, lead });
      return list;
    },
  },
  sweeper: {
    kind: 'sweeper',
    name: 'Crocodile',
    hint: 'Crouches and cuts at the feet. Block low.',
    lane: 'near',
    weight: (x) => 1.5 + 1.2 * x,
    string(rng, x) {
      const lead = leadFor(470, x);
      const n = rng.chance(0.4 * x) ? 2 : 1;
      return Array.from({ length: n }, () => ({
        move: 'sweep' as const,
        gap: follow(lead, rng, x) + 60,
        windup: lead + 330,
        lead,
      }));
    },
  },
  archer: {
    kind: 'archer',
    name: 'Hoopoe',
    hint: 'Shoots from afar. The glint is the arrow leaving the bow. Parry it when it arrives.',
    lane: 'far',
    weight: (x) => 0.9 + 1.5 * x,
    string(rng, x) {
      const lead = leadFor(540, x);
      const n = rng.chance(0.55 * x) ? 2 : 1;
      return Array.from({ length: n }, () => ({
        move: 'arrow' as const,
        gap: lead + Math.round(rng.range(150, 320)),
        windup: lead + 520,
        lead,
      }));
    },
  },
  duelist: {
    kind: 'duelist',
    name: 'Lion',
    hint: 'A mini-boss. Mixes high, low and false glints in long strings.',
    lane: 'near',
    weight: () => 0,
    string(rng, x) {
      return duelistString(rng, x, rng.int(4, 5 + Math.round(2 * x)), { low: 0.28, fake: 0.12 + 0.2 * x, heavy: 0.12, cross: 0.15 + 0.15 * x });
    },
  },
};

export interface Style {
  low: number;
  fake: number;
  heavy: number;
  cross: number;
}

/** A mixed string. Used by the duelist and by every campaign boss. */
export function duelistString(rng: Rng, x: number, count: number, style: Style): MoveSpec[] {
  const out: MoveSpec[] = [];
  for (let i = 0; i < count; i++) {
    const roll = rng.next();
    const cross = i > 0 && rng.chance(style.cross);
    let spec: MoveSpec;
    if (roll < style.low) {
      const lead = leadFor(460, x);
      spec = { move: 'sweep', gap: follow(lead, rng, x) + 80, windup: lead + 200, lead };
    } else if (roll < style.low + style.fake) {
      const lead = leadFor(420, x);
      const fake = Math.round(lead + rng.range(340, 480));
      spec = { move: 'slash', gap: fake + Math.round(rng.range(160, 260)), windup: fake + 140, lead, fakes: [fake] };
    } else if (roll < style.low + style.fake + style.heavy) {
      const lead = leadFor(500, x);
      const windup = Math.round(rng.range(950, 1250));
      spec = { move: 'overhead', gap: windup + 60, windup, lead };
    } else {
      const lead = leadFor(420, x);
      spec = { move: i % 2 === 0 ? 'slash' : 'thrust', gap: follow(lead, rng, x), windup: lead + 160, lead };
    }
    if (cross) {
      spec.cross = true;
      spec.gap = Math.max(spec.gap, spec.lead + 300);
    }
    out.push(spec);
  }
  return out;
}

export const ENEMY_KINDS = Object.keys(ENEMIES) as EnemyKind[];
