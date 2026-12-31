import { INK, PAPER, WHITE, brush, curve, lerp, noise, strokePath, type Pt } from './brush';

/** A pose in local units: x forward, y up from the ground, about 200 tall. */
export interface Pose {
  hip: Pt;
  chest: Pt;
  head: Pt;
  handF: Pt;
  handB: Pt;
  footF: Pt;
  footB: Pt;
  /** Blade angle in radians. 0 points forward, positive tilts up. */
  blade: number;
}

const D = Math.PI / 180;
const pose = (hip: Pt, chest: Pt, head: Pt, handF: Pt, handB: Pt, footF: Pt, footB: Pt, blade: number): Pose => ({
  hip, chest, head, handF, handB, footF, footB, blade: blade * D,
});

export const POSES = {
  guard: pose([-4, 92], [4, 146], [12, 183], [44, 122], [30, 112], [34, 0], [-40, 0], 58),
  run: pose([0, 90], [24, 138], [42, 170], [-6, 104], [-14, 98], [52, 6], [-58, 22], 172),
  slashWind: pose([-14, 90], [-14, 144], [2, 180], [-10, 208], [-24, 200], [30, 0], [-52, 0], 128),
  slashHit: pose([22, 80], [44, 128], [60, 160], [90, 112], [72, 108], [72, 0], [-54, 0], -12),
  overWind: pose([-8, 94], [-12, 150], [0, 186], [-8, 224], [-22, 214], [32, 0], [-44, 0], 112),
  overHit: pose([20, 74], [48, 112], [68, 138], [88, 78], [72, 80], [66, 0], [-56, 0], -34),
  sweepWind: pose([-10, 58], [2, 98], [20, 126], [-44, 62], [-32, 66], [44, 0], [-62, 0], 196),
  sweepHit: pose([14, 54], [38, 88], [58, 114], [84, 38], [66, 44], [66, 0], [-66, 0], -14),
  thrustWind: pose([-18, 86], [-12, 138], [4, 174], [-30, 128], [-42, 120], [32, 0], [-58, 0], 4),
  thrustHit: pose([30, 78], [54, 124], [70, 156], [104, 128], [30, 112], [82, 0], [-60, 0], 2),
  bowIdle: pose([0, 92], [2, 146], [10, 183], [40, 118], [14, 108], [28, 0], [-34, 0], 80),
  bowDraw: pose([-4, 90], [-4, 146], [8, 183], [58, 150], [-22, 154], [36, 0], [-44, 0], 90),
  bowLoose: pose([-4, 90], [-6, 146], [6, 183], [60, 150], [-48, 160], [36, 0], [-44, 0], 90),
  stagger: pose([-26, 84], [-46, 134], [-58, 168], [-34, 188], [-70, 170], [22, 8], [-56, 0], 118),
  blocked: pose([4, 86], [14, 138], [26, 172], [52, 146], [38, 138], [50, 0], [-48, 0], 66),
  hurt: pose([-18, 84], [-34, 130], [-28, 164], [4, 96], [-24, 88], [26, 0], [-50, 0], -40),
  fallen: pose([-30, 26], [-72, 34], [-104, 30], [-50, 14], [-88, 10], [30, 6], [14, 0], -170),
  ready: pose([-4, 90], [2, 145], [10, 182], [40, 112], [24, 104], [36, 0], [-42, 0], 40),
  parryHigh: pose([6, 84], [18, 136], [20, 172], [58, 146], [38, 150], [52, 0], [-52, 0], 74),
  parryLow: pose([0, 56], [18, 98], [28, 132], [52, 58], [34, 66], [54, 0], [-56, 0], -46),
  strikeWind: pose([-10, 82], [-8, 134], [4, 170], [-30, 122], [-42, 116], [40, 0], [-54, 0], 186),
  strike: pose([32, 74], [58, 118], [72, 150], [102, 150], [30, 112], [88, 0], [-62, 0], 34),
  dodge: pose([-30, 66], [-22, 116], [-6, 150], [4, 92], [-14, 86], [26, 4], [-66, 10], 20),
  sheathe: pose([-2, 92], [0, 148], [6, 186], [18, 104], [-14, 102], [20, 0], [-28, 0], 200),
  kneel: pose([-8, 44], [4, 92], [16, 124], [34, 60], [22, 62], [38, 0], [-46, 0], -70),
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

const mix = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

export function blend(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return {
    hip: mix(a.hip, b.hip, t), chest: mix(a.chest, b.chest, t), head: mix(a.head, b.head, t),
    handF: mix(a.handF, b.handF, t), handB: mix(a.handB, b.handB, t),
    footF: mix(a.footF, b.footF, t), footB: mix(a.footB, b.footB, t), blade: lerp(a.blade, b.blade, t),
  };
}

export type Hat = 'cone' | 'topknot' | 'hood' | 'horned' | 'wrap' | 'mask' | 'crest';
export type Weapon = 'katana' | 'short' | 'great' | 'glaive' | 'bow' | 'long';

export interface Look {
  body: string;
  edge: string;
  hat: Hat;
  weapon: Weapon;
  size: number;
  bulk: number;
  sash?: string;
  /** Unlockable blade colour for the player. */
  steel?: string;
  /** White marks painted on black robes. */
  marks?: number;
}

export const WEAPON_LENGTH: Record<Weapon, number> = { katana: 104, short: 78, great: 128, glaive: 138, bow: 0, long: 122 };

export interface Anchors {
  hand: Pt;
  tip: Pt;
  hip: Pt;
  head: Pt;
  chest: Pt;
}

function joint(a: Pt, b: Pt, upper: number, lower: number, bend: number): Pt {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.min(Math.hypot(dx, dy) || 1, upper + lower - 0.5);
  const base = Math.atan2(dy, dx);
  const c = (upper * upper + d * d - lower * lower) / (2 * upper * d);
  const ang = Math.acos(Math.max(-1, Math.min(1, c)));
  return [a[0] + Math.cos(base + bend * ang) * upper, a[1] + Math.sin(base + bend * ang) * upper];
}

/**
 * Draw an ink figure. Each layer gets an outline in the contrast colour first,
 * so white-on-black and black-on-white both read against the paper.
 */
export function drawFigure(
  ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, p: Pose, look: Look, boil: number,
): Anchors {
  const s = look.size;
  const k = look.bulk;
  const at = (q: Pt): Pt => [x + dir * q[0] * s, y - q[1] * s];
  const line = Math.max(2.2, 3.4 * s);
  const seed = boil * 13;

  const layer = (build: () => void): void => {
    ctx.beginPath();
    build();
    ctx.lineJoin = 'round';
    ctx.lineWidth = line * 2;
    ctx.strokeStyle = look.edge;
    ctx.stroke();
    ctx.fillStyle = look.body;
    ctx.fill();
  };
  const limb = (pts: Pt[], stops: number[], rough: number, sd: number): void =>
    strokePath(ctx, curve(pts.map(at), 4), stops.map((w) => w * s * k), rough * s, seed + sd);

  const hipB: Pt = [p.hip[0] - 7, p.hip[1]];
  const hipF: Pt = [p.hip[0] + 7, p.hip[1]];
  const shB: Pt = [p.chest[0] - 9, p.chest[1] + 4];
  const shF: Pt = [p.chest[0] + 9, p.chest[1] + 4];
  const kneeB = joint(hipB, p.footB, 50, 50, 1);
  const kneeF = joint(hipF, p.footF, 50, 50, 1);
  const elB = joint(shB, p.handB, 34, 36, -1);
  const elF = joint(shF, p.handF, 34, 36, -1);

  // Back arm and leg.
  layer(() => {
    limb([hipB, kneeB, p.footB], [34, 38, 28, 13], 0.9, 1);
    limb([p.footB, [p.footB[0] + 17, p.footB[1] + 1]], [11, 6], 0, 2);
    limb([shB, elB, p.handB], [22, 24, 20, 11], 0.8, 3);
  });
  if (look.weapon === 'bow') drawBow(ctx, at, p, look, s);
  // Torso, front leg and skirt.
  layer(() => {
    limb([hipF, kneeF, p.footF], [38, 44, 34, 14], 0.9, 4);
    limb([p.footF, [p.footF[0] + 19, p.footF[1] + 1]], [12, 6], 0, 5);
    limb([[p.hip[0] - 2, p.hip[1] - 12], p.hip, p.chest, [p.chest[0] + 3, p.chest[1] + 16]], [46, 38, 46, 44, 20], 0.8, 6);
  });
  // Folds and marks in the contrast colour.
  const fold = (a: Pt, b: Pt, w: number): void => brush(ctx, [at(a), at([(a[0] + b[0]) / 2 + 2, (a[1] + b[1]) / 2]), at(b)], [w * s, w * s * 0.8, 0.4], look.edge, 0.3, seed);
  fold([p.chest[0] + 11, p.chest[1] + 14], [p.hip[0] - 6, p.hip[1] + 16], 3.2);
  fold([hipF[0] + 2, hipF[1] - 10], [lerp(kneeF[0], p.footF[0], 0.55) + 2, lerp(kneeF[1], p.footF[1], 0.55)], 2.6);
  fold([hipB[0], hipB[1] - 14], [lerp(kneeB[0], p.footB[0], 0.5) - 3, lerp(kneeB[1], p.footB[1], 0.5)], 2.4);
  for (let i = 0; i < (look.marks ?? 0); i++) {
    const u = 0.25 + i * 0.28;
    fold([lerp(p.hip[0], p.chest[0], u) - 17, lerp(p.hip[1], p.chest[1], u) + 4], [lerp(p.hip[0], p.chest[0], u) + 4, lerp(p.hip[1], p.chest[1], u) - 3], 4);
  }
  if (look.sash) {
    brush(ctx, [at([p.hip[0] - 21 * k, p.hip[1] + 9]), at([p.hip[0], p.hip[1] + 4]), at([p.hip[0] + 21 * k, p.hip[1] + 10])], [13 * s, 14 * s, 11 * s], look.sash, 0.5, seed + 3);
  }
  drawHead(ctx, at, p, look, layer, s, seed);
  if (look.weapon !== 'bow') drawBlade(ctx, at, p, look, s);
  // Front arm over the grip.
  layer(() => {
    limb([shF, elF, p.handF], [24, 26, 22, 12], 0.8, 7);
  });
  ctx.beginPath();
  const h = at(p.handF);
  ctx.arc(h[0], h[1], 6 * s, 0, Math.PI * 2);
  ctx.fillStyle = look.body;
  ctx.fill();
  ctx.lineWidth = line * 0.8;
  ctx.strokeStyle = look.edge;
  ctx.stroke();

  const len = WEAPON_LENGTH[look.weapon];
  const tip: Pt = look.weapon === 'bow'
    ? [p.handF[0] + 14, p.handF[1]]
    : [p.handF[0] + Math.cos(p.blade) * len, p.handF[1] + Math.sin(p.blade) * len];
  return { hand: h, tip: at(tip), hip: at([p.hip[0] - 16, p.hip[1] + 6]), head: at(p.head), chest: at(p.chest) };
}

function drawHead(ctx: CanvasRenderingContext2D, at: (q: Pt) => Pt, p: Pose, look: Look, layer: (b: () => void) => void, s: number, seed: number): void {
  const [hx, hy] = p.head;
  const lean = Math.atan2(p.head[0] - p.chest[0], p.head[1] - p.chest[1]) * 0.6;
  const rot = (px: number, py: number): Pt => at([hx + px * Math.cos(lean) + py * Math.sin(lean), hy - px * Math.sin(lean) + py * Math.cos(lean)]);
  const poly = (pts: Pt[]): void => {
    pts.forEach((q, i) => {
      const r = rot(q[0], q[1]);
      if (i === 0) ctx.moveTo(r[0], r[1]);
      else ctx.lineTo(r[0], r[1]);
    });
    ctx.closePath();
  };
  layer(() => {
    const c = rot(0, 0);
    ctx.moveTo(c[0] + 14 * s, c[1]);
    ctx.ellipse(c[0], c[1], 14 * s, 16.5 * s, 0, 0, Math.PI * 2);
    if (look.hat === 'hood') poly([[-22, -18], [-20, 10], [-6, 24], [10, 19], [16, 6], [10, -18]]);
  });
  switch (look.hat) {
    case 'topknot': {
      // Hair, then the knot.
      ctx.beginPath();
      poly([[-15, -4], [-15, 9], [-7, 17], [6, 17], [14, 8], [6, 8], [-2, 5], [-6, -6]]);
      poly([[-9, 15], [-19, 25], [-15, 31], [-5, 27], [-2, 18]]);
      ctx.fillStyle = INK;
      ctx.fill();
      break;
    }
    case 'cone':
      layer(() => poly([[-35, 0], [-2, 28], [3, 28], [35, 0], [16, 5], [-16, 5]]));
      break;
    case 'horned':
      layer(() => poly([[-18, 2], [-24, 30], [-10, 17], [8, 17], [20, 31], [18, 2], [0, 8]]));
      break;
    case 'wrap':
      brush(ctx, [rot(-15, 5), rot(0, 8), rot(15, 5)], [6 * s, 7 * s, 6 * s], look.edge, 0.3, seed);
      brush(ctx, [rot(-14, 5), rot(-30, 4), rot(-46, -4)], [6 * s, 7 * s, 2 * s], look.body, 0.6, seed + 4);
      break;
    case 'crest':
      layer(() => poly([[-16, 4], [-30, 26], [-14, 22], [-8, 40], [2, 22], [12, 26], [15, 6]]));
      break;
    default:
      break;
  }
  if (look.hat === 'mask' || look.hat === 'crest') {
    ctx.beginPath();
    poly([[2, 12], [15, 9], [16, -4], [9, -15], [2, -12]]);
    ctx.fillStyle = WHITE;
    ctx.fill();
    brush(ctx, [rot(6, 3), rot(14, 1)], [3 * s, 2 * s], INK, 0, 0);
  } else if (look.body === INK) {
    // One pale eye slit keeps black heads readable.
    brush(ctx, [rot(4, 1), rot(13, look.hat === 'hood' ? -1 : 0)], [2.6 * s, 1.4 * s], WHITE, 0, 0);
  } else {
    brush(ctx, [rot(6, 1), rot(12, 0)], [2.6 * s, 1.6 * s], INK, 0, 0);
  }
}

function drawBlade(ctx: CanvasRenderingContext2D, at: (q: Pt) => Pt, p: Pose, look: Look, s: number): void {
  const len = WEAPON_LENGTH[look.weapon];
  const c = Math.cos(p.blade);
  const n = Math.sin(p.blade);
  const [hx, hy] = p.handF;
  const along = (d: number, off = 0): Pt => at([hx + c * d - n * off, hy + n * d + c * off]);
  if (look.weapon === 'glaive') {
    brush(ctx, [along(-62), along(len * 0.72)], [6 * s, 6 * s], INK, 0.3, 1);
    ctx.beginPath();
    strokePath(ctx, curve([along(len * 0.66), along(len * 0.86, -4), along(len + 6, 8)], 5), [7 * s, 13 * s, 1], 0, 0);
  } else {
    brush(ctx, [along(-20), along(4)], [6 * s, 6 * s], INK, 0, 0);
    const w = look.weapon === 'great' ? 17 : look.weapon === 'short' ? 7.5 : 7;
    const sag = look.weapon === 'great' ? 2 : 6;
    ctx.beginPath();
    strokePath(ctx, curve([along(6), along(len * 0.55, -sag), along(len, 0)], 6), [w * s, w * s, w * s * 0.9, 0.6], 0, 0);
  }
  ctx.lineJoin = 'miter';
  ctx.lineWidth = 3.4 * s;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = look.steel ?? WHITE;
  ctx.fill();
  if (look.weapon !== 'glaive') {
    const g = look.weapon === 'great' ? 13 : 8;
    brush(ctx, [along(5, -g), along(5, g)], [5 * s, 5 * s], INK, 0, 0);
  }
}

function drawBow(ctx: CanvasRenderingContext2D, at: (q: Pt) => Pt, p: Pose, look: Look, s: number): void {
  const [hx, hy] = p.handF;
  const pull = Math.max(0, hx - p.handB[0] - 30) / 60;
  const top: Pt = [hx - 16 - 9 * pull, hy + 74];
  const low: Pt = [hx - 16 - 9 * pull, hy - 58];
  ctx.beginPath();
  strokePath(ctx, curve([top, [hx + 4, hy + 34], [hx + 2, hy], [hx + 4, hy - 28], low].map((q) => at(q as Pt)), 5), [3 * s, 8 * s, 8 * s, 8 * s, 3 * s], 0.3 * s, 2);
  ctx.lineWidth = 4 * s;
  ctx.strokeStyle = look.edge;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fill();
  const mid: Pt = pull > 0.4 ? p.handB : [hx - 16, hy + 6];
  ctx.beginPath();
  for (const q of [top, mid, low]) {
    const r = at(q);
    if (q === top) ctx.moveTo(r[0], r[1]);
    else ctx.lineTo(r[0], r[1]);
  }
  ctx.lineWidth = 1.8 * s;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

/** A cloth ribbon that trails and swings. */
export class Ribbon {
  private pts: [number, number, number, number][] = [];

  constructor(private readonly n = 8, private readonly seg = 11) {}

  update(x: number, y: number, dt: number, wind: number, t: number): void {
    if (this.pts.length === 0) {
      for (let i = 0; i < this.n; i++) this.pts.push([x + wind * i * this.seg, y + i, x + wind * i * this.seg, y + i]);
    }
    const f = Math.min(dt, 0.034);
    for (let i = 1; i < this.n; i++) {
      const p = this.pts[i]!;
      const vx = (p[0] - p[2]) * 0.9;
      const vy = (p[1] - p[3]) * 0.9;
      p[2] = p[0];
      p[3] = p[1];
      p[0] += vx + wind * (900 + 420 * Math.sin(t * 5 + i * 0.8)) * f * f;
      p[1] += vy + (560 + 380 * Math.sin(t * 7 + i)) * f * f;
    }
    this.pts[0]![0] = x;
    this.pts[0]![1] = y;
    for (let k = 0; k < 3; k++) {
      for (let i = 1; i < this.n; i++) {
        const a = this.pts[i - 1]!;
        const b = this.pts[i]!;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const d = Math.hypot(dx, dy) || 1;
        const m = (d - this.seg) / d;
        b[0] -= dx * m;
        b[1] -= dy * m;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, color: string, width: number): void {
    if (this.pts.length === 0) return;
    ctx.beginPath();
    strokePath(ctx, curve(this.pts.map((p) => [p[0], p[1]] as const), 3), [width, width * 1.1, width * 0.8, width * 0.25], 0.4, 1);
    ctx.lineWidth = 3;
    ctx.strokeStyle = PAPER;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
  }

  shift(dx: number): void {
    for (const p of this.pts) p[2] -= dx;
  }
}

export const boilFrame = (ms: number): number => Math.floor(ms / 130) % 4;
export const tremble = (t: number, amount: number): number => noise(Math.floor(t / 28)) * amount;
