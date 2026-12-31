interface Segment {
  /** Wall time in ms when this segment starts running. */
  wall: number;
  game: number;
  rate: number;
}

/**
 * Turns wall time (the audio clock, in ms) into round time. Handles hit-stop,
 * slow motion and pause. Recent history is kept so that a key press stamped a
 * few milliseconds ago is still placed exactly.
 */
export class GameClock {
  private segs: Segment[];
  private pausedAt: number | null = null;
  private baseRate: number;

  constructor(wall: number, game = 0, rate = 1) {
    this.segs = [{ wall, game, rate }];
    this.baseRate = rate;
  }

  get paused(): boolean {
    return this.pausedAt !== null;
  }

  get rate(): number {
    return this.last().rate;
  }

  at(wall: number): number {
    if (this.pausedAt !== null) wall = Math.min(wall, this.pausedAt);
    for (let i = this.segs.length - 1; i >= 0; i--) {
      const s = this.segs[i]!;
      if (wall >= s.wall) {
        const next = this.segs[i + 1];
        const v = s.game + (wall - s.wall) * s.rate;
        return next ? Math.min(v, next.game) : v;
      }
    }
    const first = this.segs[0]!;
    return first.game + (wall - first.wall) * first.rate;
  }

  /** True while a hit-stop holds the round still. */
  frozen(wall: number): boolean {
    return wall < this.last().wall;
  }

  /** Hold round time still for `ms` of wall time. */
  freeze(wall: number, ms: number): void {
    const game = this.at(wall);
    const until = Math.max(wall + ms, this.last().wall);
    this.push({ wall, game, rate: 0 }, wall);
    this.push({ wall: until, game, rate: this.baseRate }, until);
  }

  setRate(wall: number, rate: number): void {
    this.baseRate = rate;
    const last = this.last();
    if (last.wall > wall) last.rate = rate;
    else if (last.rate !== rate) this.push({ wall, game: this.at(wall), rate }, wall);
  }

  pause(wall: number): void {
    if (this.pausedAt === null) this.pausedAt = wall;
  }

  resume(wall: number): void {
    if (this.pausedAt === null) return;
    const game = this.at(this.pausedAt);
    this.pausedAt = null;
    this.segs = [{ wall, game, rate: this.baseRate }];
  }

  private last(): Segment {
    return this.segs[this.segs.length - 1]!;
  }

  private push(s: Segment, wall: number): void {
    this.segs = this.segs.filter((q) => q.wall < wall);
    this.segs.push(s);
    if (this.segs.length > 12) this.segs.shift();
  }
}
