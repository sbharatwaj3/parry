export interface Weighted {
  t: number;
  weight: number;
}

/** The stretch of a round most worth watching again. */
export function bestMoment(log: readonly Weighted[], span = 2400): { from: number; to: number } | null {
  let best: { from: number; to: number } | null = null;
  let top = 0;
  for (let i = 0; i < log.length; i++) {
    const start = log[i]!.t;
    let sum = 0;
    let end = start;
    for (let j = i; j < log.length && log[j]!.t <= start + span; j++) {
      sum += log[j]!.weight;
      if (log[j]!.weight > 0) end = log[j]!.t;
      if (sum > top) {
        top = sum;
        best = { from: Math.max(0, start - 650), to: end + 700 };
      }
    }
  }
  return best;
}
