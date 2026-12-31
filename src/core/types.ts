export type Side = 'left' | 'right';
export type Parry = 'left' | 'right' | 'low';
export type Action = Parry | 'dodge';
export type Move = 'slash' | 'overhead' | 'sweep' | 'arrow' | 'thrust';
export type EnemyKind = 'slasher' | 'heavy' | 'feint' | 'sweeper' | 'archer' | 'duelist';
export type Grade = 'perfect' | 'good' | 'late' | 'miss';
export type Outcome = Grade | 'dodged';

export interface Attack {
  readonly id: number;
  readonly foe: number;
  /** Position in the foe's own string, from 0. */
  readonly index: number;
  readonly side: Side;
  readonly move: Move;
  readonly need: Parry;
  /** All times are whole milliseconds of round time. */
  readonly windup: number;
  readonly glint: number;
  readonly impact: number;
  /** Fake glints. They look hollow and nothing follows them. */
  readonly fakes: readonly number[];
  readonly final: boolean;
}

export interface Foe {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly side: Side;
  readonly enter: number;
  readonly leave: number;
  readonly attacks: readonly Attack[];
  readonly boss: string | null;
}

export type Medal = 'none' | 'bronze' | 'silver' | 'gold' | 'mirror';
