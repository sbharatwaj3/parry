import { BRASS, INK, PAPER, WHITE, brush, curve, lerp, noise, strokePath, type Pt } from './brush';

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

/** Who a puppet is. Each head is a different animal, so a silhouette alone tells you what is coming. */
export type Head = 'hero' | 'rival' | 'jackal' | 'ox' | 'fox' | 'croc' | 'hoopoe' | 'lion' | 'heron' | 'bell' | 'reed' | 'moon';
export type Weapon = 'katana' | 'short' | 'great' | 'glaive' | 'bow' | 'long';

export interface Look {
  head: Head;
  /** See-through dye of the coat. */
  dye: string;
  /** Second dye, for trim. */
  trim: string;
  weapon: Weapon;
  size: number;
  bulk: number;
  /** Unlockable blade colour for the player. */
  steel?: string;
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

/** Draws one puppet's worth of cut leather: dark hide, dyed windows, punched holes that let the lamp through. */
class Cutter {
  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly at: (q: Pt) => Pt, private readonly s: number) {}

  /** A closed piece of hide with a thin rim of lamp light round it. */
  hide(build: () => void, fill = INK): void {
    const { ctx } = this;
    ctx.beginPath();
    build();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.4 * this.s;
    ctx.strokeStyle = PAPER;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  poly(pts: readonly Pt[], map: (q: Pt) => Pt = this.at): void {
    pts.forEach((q, i) => {
      const r = map(q);
      if (i === 0) this.ctx.moveTo(r[0], r[1]);
      else this.ctx.lineTo(r[0], r[1]);
    });
    this.ctx.closePath();
  }

  limb(pts: readonly Pt[], stops: readonly number[], k = 1): void {
    strokePath(this.ctx, curve(pts.map(this.at), 5), stops.map((w) => w * this.s * k));
  }

  /** A dyed window set into the hide. */
  dye(color: string, build: () => void): void {
    this.ctx.beginPath();
    build();
    this.ctx.fillStyle = color;
    this.ctx.fill();
  }

  /** Round holes along a line. */
  holes(a: Pt, b: Pt, n: number, r: number, map: (q: Pt) => Pt = this.at): void {
    const { ctx } = this;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const p = map(mix(a, b, t));
      ctx.moveTo(p[0] + r * this.s, p[1]);
      ctx.arc(p[0], p[1], r * this.s, 0, Math.PI * 2);
    }
    ctx.fillStyle = WHITE;
    ctx.fill();
  }

  dot(p: Pt, r: number): void {
    this.ctx.moveTo(p[0] + r, p[1]);
    this.ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
  }

  ring(p: Pt, r: number): void {
    this.ctx.beginPath();
    this.dot(p, r);
    this.ctx.lineWidth = r * 0.5;
    this.ctx.strokeStyle = BRASS;
    this.ctx.stroke();
  }

  raw(draw: (ctx: CanvasRenderingContext2D) => void): void {
    draw(this.ctx);
  }

  /** The brass pin that joins two pieces. */
  pin(q: Pt): void {
    const { ctx } = this;
    const p = this.at(q);
    ctx.beginPath();
    ctx.arc(p[0], p[1], 3.5 * this.s, 0, Math.PI * 2);
    ctx.fillStyle = BRASS;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p[0], p[1], 1.3 * this.s, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
  }
}

/** Draw a jointed leather shadow puppet. `boil` only stirs the rods, so a still puppet still feels held. */
export function drawFigure(
  ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, p: Pose, look: Look, boil: number,
): Anchors {
  const s = look.size;
  const k = look.bulk;
  const at = (q: Pt): Pt => [x + dir * q[0] * s, y - q[1] * s];
  const cut = new Cutter(ctx, at, s);

  const hipB: Pt = [p.hip[0] - 7, p.hip[1]];
  const hipF: Pt = [p.hip[0] + 7, p.hip[1]];
  const shB: Pt = [p.chest[0] - 9, p.chest[1] + 4];
  const shF: Pt = [p.chest[0] + 9, p.chest[1] + 4];
  const kneeB = joint(hipB, p.footB, 50, 50, 1);
  const kneeF = joint(hipF, p.footF, 50, 50, 1);
  const elB = joint(shB, p.handB, 34, 36, -1);
  const elF = joint(shF, p.handF, 34, 36, -1);

  // The puppeteer's rods.
  ctx.lineCap = 'round';
  for (const [q, lean] of [[p.chest, -16], [p.handF, 26]] as const) {
    const a = at(q);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(a[0] + dir * (lean + noise(boil + lean) * 3) * s, 150);
    ctx.lineWidth = 2.6 * s;
    ctx.strokeStyle = 'rgba(60,20,18,.38)';
    ctx.stroke();
  }
  ctx.lineCap = 'butt';

  if (look.head === 'croc' || look.head === 'jackal' || look.head === 'fox' || look.head === 'lion') drawTail(cut, p, look);

  const shin = (hip: Pt, knee: Pt, foot: Pt, front: boolean): void => {
    cut.hide(() => cut.limb([knee, foot], [17, 9], k));
    cut.hide(() => {
      // Curled slipper toe.
      cut.limb([[foot[0] - 7, foot[1] + 4], [foot[0] + 10, foot[1] + 3], [foot[0] + 23, foot[1] + 12]], [11, 10, 2]);
    });
    cut.hide(() => cut.limb([hip, knee], [30, 20], k));
    cut.holes(mix(knee, foot, 0.3), mix(knee, foot, 0.78), 3, 1.5);
    if (front) cut.dye(look.trim, () => cut.limb([mix(hip, knee, 0.3), mix(hip, knee, 0.86)], [10, 5], k));
    cut.pin(knee);
  };
  const arm = (sh: Pt, el: Pt, hand: Pt): void => {
    cut.hide(() => cut.limb([el, hand], [13, 8], k));
    cut.hide(() => cut.limb([sh, el], [22, 15], k));
    cut.dye(look.dye, () => cut.limb([mix(sh, el, 0.12), mix(sh, el, 0.85)], [11, 6], k));
    cut.holes(mix(el, hand, 0.25), mix(el, hand, 0.7), 2, 1.5);
    cut.pin(el);
    cut.hide(() => {
      const h = at(hand);
      ctx.moveTo(h[0] + 6.5 * s, h[1]);
      ctx.arc(h[0], h[1], 6.5 * s, 0, Math.PI * 2);
    });
  };

  shin(hipB, kneeB, p.footB, false);
  arm(shB, elB, p.handB);
  if (look.weapon === 'bow') drawBow(ctx, at, p, s);

  // Coat: shoulders to a scalloped hem, in a frame that leans with the spine.
  const ux = p.chest[0] - p.hip[0];
  const uy = p.chest[1] - p.hip[1];
  const n = Math.hypot(ux, uy) || 1;
  const spine = (u: number, v: number): Pt => at([p.hip[0] + ux * u + (uy / n) * v * k, p.hip[1] + uy * u - (ux / n) * v * k]);
  const coat = (g: number): Pt[] => {
    const hem: Pt[] = [];
    for (let i = 0; i <= 8; i++) hem.push(spine(-0.66 * g - (i % 2 ? 0.1 : 0), (-29 + (58 * i) / 8) * g));
    return [spine(1.2, -9 * g), ...[spine(1.06, -22 * g), spine(0.3, -14 * g)], ...hem, spine(0.3, 15 * g), spine(1.06, 22 * g), spine(1.2, 10 * g)];
  };
  const same = (q: Pt): Pt => q;
  shin(hipF, kneeF, p.footF, true);
  cut.hide(() => cut.poly(coat(1), same));
  cut.dye(look.dye, () => cut.poly(coat(0.74), same));
  // Belt, buttons and hem holes.
  cut.dye(INK, () => cut.poly([spine(0.34, -16), spine(0.34, 16), spine(0.14, 17), spine(0.14, -17)], same));
  cut.dye(look.trim, () => cut.poly([spine(0.29, -13), spine(0.29, 13), spine(0.19, 14), spine(0.19, -14)], same));
  cut.holes([0.5, 0], [1, 0], 4, 1.9, (q) => spine(q[0], q[1]));
  cut.holes([-0.5, -18], [-0.5, 18], 5, 1.8, (q) => spine(q[0], q[1]));

  drawHead(cut, at, p, look, s);
  if (look.weapon !== 'bow') drawBlade(ctx, at, p, look, s);
  arm(shF, elF, p.handF);
  cut.pin(shF);

  const len = WEAPON_LENGTH[look.weapon];
  const tip: Pt = look.weapon === 'bow'
    ? [p.handF[0] + 14, p.handF[1]]
    : [p.handF[0] + Math.cos(p.blade) * len, p.handF[1] + Math.sin(p.blade) * len];
  return { hand: at(p.handF), tip: at(tip), hip: at([p.hip[0] - 16, p.hip[1] + 6]), head: at(p.head), chest: at(p.chest) };
}

function drawTail(cut: Cutter, p: Pose, look: Look): void {
  const [x, y] = p.hip;
  if (look.head === 'croc') {
    const spine: Pt[] = [[x - 8, y], [x - 46, y - 22], [x - 92, y - 40], [x - 136, y - 30]];
    cut.hide(() => cut.limb(spine, [30, 25, 15, 1]));
    cut.dye(look.dye, () => cut.limb(spine.map(([a, b]): Pt => [a, b + 1]), [13, 11, 6, 0.5]));
    cut.holes([x - 24, y - 9], [x - 104, y - 38], 7, 1.9);
  } else if (look.head === 'fox') {
    const brush: Pt[] = [[x - 8, y], [x - 46, y + 4], [x - 72, y + 44], [x - 52, y + 84]];
    cut.hide(() => cut.limb(brush, [12, 32, 38, 1]));
    cut.dye(look.trim, () => cut.limb(brush.slice(1), [6, 22, 1]));
  } else {
    const end: Pt = [x - 62, y + 26];
    cut.hide(() => cut.limb([[x - 8, y], [x - 38, y - 16], end], [10, 8, 6]));
    cut.hide(() => cut.limb([end, [end[0] - 12, end[1] + 22]], look.head === 'lion' ? [20, 2] : [13, 1]), look.head === 'lion' ? look.trim : INK);
  }
}

type Shape = readonly Pt[];
/** Head pieces in local units: x forward, y up, about 30 from the centre. */
const HEADS: Record<Exclude<Head, 'rival' | 'reed' | 'lion'>, { back?: Shape; hide: Shape; dye: Shape; eye: Pt }> = {
  hero: {
    back: [[-6, 6], [-34, 12], [-36, 26], [-28, 40], [-12, 50], [6, 52], [22, 44], [14, 18]],
    hide: [[-12, -16], [3, -19], [11, -13], [10, -7], [18, -3], [11, 3], [14, 14], [4, 21], [-10, 19], [-16, 6]],
    dye: [[-6, -10], [2, -13], [6, -5], [5, 8], [-4, 11], [-9, 4]],
    eye: [6, 4],
  },
  jackal: {
    hide: [[-17, -12], [-2, -17], [12, -10], [40, -7], [41, 0], [20, 9], [10, 15], [9, 46], [-2, 18], [-9, 47], [-16, 15], [-21, 2]],
    dye: [[-8, -9], [10, -5], [30, -3], [14, 5], [2, 10], [-11, 7]],
    eye: [7, 5],
  },
  ox: {
    hide: [[-22, -12], [-4, -20], [18, -25], [32, -20], [33, -6], [22, 2], [15, 15], [-8, 19], [-24, 8]],
    dye: [[-12, -8], [4, -13], [18, -17], [24, -10], [10, 2], [-4, 10], [-15, 5]],
    eye: [8, 5],
  },
  fox: {
    hide: [[-12, -15], [4, -17], [38, -9], [15, 6], [13, 36], [2, 15], [-9, 36], [-14, 7], [-36, -4]],
    dye: [[-7, -8], [5, -10], [24, -6], [10, 2], [0, 9], [-9, 3], [-22, -3]],
    eye: [9, 1],
  },
  croc: {
    hide: [[-22, -6], [-18, 13], [-6, 19], [5, 11], [34, 7], [48, 11], [52, 3], [46, -2], [14, -4], [46, -10], [40, -17], [-10, -19]],
    dye: [[-13, -5], [-11, 7], [-3, 10], [6, 4], [36, 2], [8, -1], [-4, -9]],
    eye: [-4, 11],
  },
  hoopoe: {
    back: [[-4, 4], [-44, 10], [-30, 17], [-42, 30], [-24, 27], [-28, 46], [-12, 34], [-8, 54], [2, 34], [14, 46], [10, 10]],
    hide: [[-13, -16], [3, -17], [12, -9], [52, -14], [14, 3], [8, 14], [-6, 17], [-16, 6]],
    dye: [[-6, -9], [3, -11], [9, -4], [4, 8], [-5, 10], [-10, 3]],
    eye: [3, 3],
  },
  heron: {
    back: [[-6, 10], [-50, 22], [-66, 12], [-46, 9], [-58, -4], [-8, 0]],
    hide: [[-9, -44], [7, -42], [6, -16], [14, -6], [66, -10], [16, 7], [6, 17], [-9, 16], [-16, 2], [-10, -16]],
    dye: [[-4, -36], [2, -36], [1, -12], [8, -3], [2, 9], [-6, 8], [-10, 0], [-5, -14]],
    eye: [5, 4],
  },
  bell: {
    back: [[-7, 40], [0, 54], [8, 40]],
    hide: [[-34, -22], [-28, -12], [-24, 16], [-14, 34], [0, 41], [14, 34], [24, 16], [28, -12], [34, -22]],
    dye: [[-20, -12], [-16, 14], [-8, 27], [0, 31], [8, 27], [16, 14], [20, -12]],
    eye: [12, 2],
  },
  moon: {
    back: [[-30, -18], [-58, -6], [-40, 0], [-62, 16], [-38, 16], [-50, 36], [-24, 26]],
    hide: [[6, 50], [-20, 40], [-33, 16], [-31, -10], [-14, -28], [10, -30], [28, -18], [8, -14], [0, -2], [12, 4], [2, 12], [4, 28]],
    dye: [[-7, 36], [-22, 22], [-24, 0], [-12, -17], [4, -21], [-5, -8], [-6, 10], [-5, 24]],
    eye: [-9, 9],
  },
};

function drawHead(cut: Cutter, at: (q: Pt) => Pt, p: Pose, look: Look, s: number): void {
  const [hx, hy] = p.head;
  const lean = Math.atan2(p.head[0] - p.chest[0], p.head[1] - p.chest[1]) * 0.6;
  const z = 1.16;
  const rot = (q: Pt): Pt => at([hx + (q[0] * Math.cos(lean) + q[1] * Math.sin(lean)) * z, hy + 4 + (-q[0] * Math.sin(lean) + q[1] * Math.cos(lean)) * z]);
  const poly = (pts: Shape): void => cut.poly(pts, rot);
  // Neck, so no head floats.
  cut.hide(() => cut.limb([p.chest, p.head], [24, 17]));
  const mane = (out: number, inner: number, n: number): Shape => Array.from({ length: n * 2 }, (_, i): Pt => {
    const a = (i * Math.PI) / n;
    const r = i % 2 ? inner : out;
    return [Math.cos(a) * r - 5, Math.sin(a) * r + 2];
  });
  if (look.head === 'reed') {
    // A sheaf with a mask hung on it.
    for (let i = 0; i < 7; i++) {
      const a = 1.05 + i * 0.25;
      const r = 54 + noise(i * 3) * 12;
      cut.hide(() => poly([[-4, 0], [Math.cos(a) * r, Math.sin(a) * r], [5, 4]]), i % 2 ? look.trim : INK);
    }
    cut.hide(() => poly([[-14, -24], [2, -30], [16, -22], [19, 2], [12, 20], [-6, 22], [-18, 8]]));
    cut.dye(look.dye, () => poly([[-8, -18], [2, -22], [10, -16], [12, 2], [7, 13], [-4, 14], [-11, 5]]));
    cut.dye(WHITE, () => poly([[1, 2], [12, 6], [11, 0]]));
    cut.holes([-3, -10], [9, -12], 4, 1.5, rot);
    return;
  }
  if (look.head === 'lion') {
    cut.hide(() => poly(mane(44, 27, 13)));
    cut.dye(look.trim, () => poly(mane(34, 24, 13)));
    cut.hide(() => poly([[-20, -14], [2, -23], [24, -17], [31, -4], [21, 3], [16, 17], [-4, 23], [-20, 14]]));
    cut.dye(look.dye, () => poly([[-12, -9], [2, -15], [17, -11], [20, -4], [11, 4], [6, 12], [-4, 15], [-13, 8]]));
    cut.dye(WHITE, () => poly([[14, -15], [17, -24], [20, -14]]));
    cut.dye(WHITE, () => poly([[5, 4], [15, 8], [12, 1]]));
    return;
  }
  if (look.head === 'ox') {
    const horn = (pts: Shape): void => cut.hide(() => strokePathOn(cut, pts.map(rot), [15 * s, 11 * s, 1]), look.trim);
    horn([[-10, 14], [-42, 26], [-38, 58]]);
    horn([[8, 14], [38, 30], [30, 60]]);
  }
  const h = HEADS[look.head === 'rival' ? 'hero' : look.head];
  if (h.back) {
    cut.hide(() => poly(h.back!), look.head === 'heron' ? look.trim : INK);
    if (look.head === 'hero' || look.head === 'rival') {
      // The headdress: a fan of dyed rays.
      for (let i = 0; i < 5; i++) {
        const a = 1.15 + i * 0.38;
        const ray = (r: number, off: number): Pt => [-4 + Math.cos(a + off) * r, 12 + Math.sin(a + off) * r];
        cut.dye(i % 2 ? look.trim : look.dye, () => poly([ray(14, 0), ray(32, -0.13), ray(36, 0), ray(32, 0.13)]));
      }
    } else if (look.head === 'hoopoe') {
      for (const q of [[-35, 12], [-33, 27], [-22, 38], [-7, 45]] as const) cut.holes(q, q, 1, 2.6, rot);
    }
  }
  cut.hide(() => poly(h.hide));
  cut.dye(look.dye, () => poly(h.dye));
  const [ex, ey] = h.eye;
  cut.dye(WHITE, () => poly([[ex - 5, ey - 1], [ex, ey + 4], [ex + 7, ey], [ex + 1, ey - 3]]));
  const e = rot([ex + 1, ey]);
  cut.dye(INK, () => cut.dot(e, 1.9 * s));
  if (look.head === 'croc') {
    for (let i = 0; i < 6; i++) cut.dye(WHITE, () => poly([[15 + i * 5.4, -2 + (i % 2) * -4], [18 + i * 5.4, -6 + (i % 2) * 3], [20 + i * 5.4, -2 + (i % 2) * -4]]));
  } else if (look.head === 'fox') {
    // The second face, looking the other way, is blank: this one lies.
    cut.dye(WHITE, () => poly([[-13, -3], [-20, 2], [-25, -2], [-18, -5]]));
  } else if (look.head === 'bell') cut.holes([-25, -17], [25, -17], 8, 2, rot);
  else if (look.head === 'ox') cut.ring(rot([29, -18]), 6 * s);
}

const strokePathOn = (cut: Cutter, pts: readonly Pt[], stops: readonly number[]): void => cut.raw((ctx) => strokePath(ctx, curve(pts, 6), stops));

function drawBlade(ctx: CanvasRenderingContext2D, at: (q: Pt) => Pt, p: Pose, look: Look, s: number): void {
  const len = WEAPON_LENGTH[look.weapon];
  const c = Math.cos(p.blade);
  const n = Math.sin(p.blade);
  const [hx, hy] = p.handF;
  const along = (d: number, off = 0): Pt => at([hx + c * d - n * off, hy + n * d + c * off]);
  ctx.lineJoin = 'round';
  if (look.weapon === 'glaive') {
    brush(ctx, [along(-62), along(len * 0.72)], [6 * s, 6 * s], INK, 0, 1);
    ctx.beginPath();
    strokePath(ctx, curve([along(len * 0.62), along(len * 0.86, -7), along(len + 6, 12)], 5), [8 * s, 20 * s, 1]);
  } else {
    brush(ctx, [along(-20), along(4)], [7 * s, 7 * s], INK, 0, 0);
    // Broad curved blades that read as cut shapes, widest past the middle.
    const w = look.weapon === 'great' ? 24 : look.weapon === 'short' ? 11 : 12;
    const sag = look.weapon === 'great' ? 4 : 9;
    ctx.beginPath();
    strokePath(ctx, curve([along(6), along(len * 0.55, -sag), along(len, 4)], 6), [w * s * 0.55, w * s, w * s * 1.05, 0.6]);
  }
  ctx.lineWidth = 4 * s;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = look.steel ?? WHITE;
  ctx.fill();
  if (look.weapon !== 'glaive') {
    const g = look.weapon === 'great' ? 15 : 10;
    brush(ctx, [along(5, -g), along(5, g)], [6 * s, 6 * s], look.trim, 0, 0);
  }
}

function drawBow(ctx: CanvasRenderingContext2D, at: (q: Pt) => Pt, p: Pose, s: number): void {
  const [hx, hy] = p.handF;
  const pull = Math.max(0, hx - p.handB[0] - 30) / 60;
  const top: Pt = [hx - 16 - 9 * pull, hy + 74];
  const low: Pt = [hx - 16 - 9 * pull, hy - 58];
  ctx.beginPath();
  strokePath(ctx, curve([top, [hx + 4, hy + 34], [hx + 2, hy], [hx + 4, hy - 28], low].map((q) => at(q as Pt)), 5), [3 * s, 9 * s, 9 * s, 9 * s, 3 * s]);
  ctx.lineWidth = 4 * s;
  ctx.strokeStyle = PAPER;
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
