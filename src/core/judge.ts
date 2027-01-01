import type { Grade, Move, Parry, Side } from './types';

/** Fixed step of the round timeline. */
export const STEP_MS = 5;

/** A perfect parry is within 40 ms either side of the hit: an 80 ms window. */
export const PERFECT_MS = 40;
export const GOOD_EARLY_MS = 140;
export const GOOD_LATE_MS = 110;
/** After the good window the blade still gets through a little: chip damage. */
export const LATE_MS = 165;

/** Every glint leads its hit by at least this long. */
export const MIN_TELEGRAPH_MS = 340;
/** Any two hits are at least this far apart, so two hands can always do it. */
export const MIN_GAP_MS = 250;

/**
 * Grade a press. `delta` is press time minus hit time, so negative is early.
 * Returns null when the press is not close enough to count for this attack.
 */
export function judge(delta: number): Exclude<Grade, 'miss'> | null {
  if (Math.abs(delta) <= PERFECT_MS) return 'perfect';
  if (delta >= -GOOD_EARLY_MS && delta <= GOOD_LATE_MS) return 'good';
  if (delta > GOOD_LATE_MS && delta <= LATE_MS) return 'late';
  return null;
}

/** The press time after the player's calibration is taken off. */
export function correctedTime(rawTime: number, offsetMs: number): number {
  return rawTime - offsetMs;
}

export function needFor(move: Move, side: Side): Parry {
  return move === 'sweep' ? 'low' : side;
}
