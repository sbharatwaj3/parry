export type Pt = readonly [number, number];

/** Colours of the paper world. Red is the only accent. */
export const INK = '#16130f';
export const PAPER = '#e8e2d3';
export const WHITE = '#fbf8f0';
export const RED = '#d3291c';

/** Cheap repeatable noise, -1 to 1. */
export function noise(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3;
export const easeIn = (t: number): number => clamp01(t) ** 3;
export const easeInOut = (t: number): number => {
  const k = clamp01(t);
  return k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
};

/** Points along a smooth curve through a list of points. */
export function curve(pts: readonly Pt[], per = 5): Pt[] {
  if (pts.length < 3) return [...pts];
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

/** Width along a stroke, from a few evenly spaced stops. */
export function widthAt(stops: readonly number[], t: number): number {
  const x = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return lerp(stops[i]!, stops[i + 1]!, x - i);
}

/** Add a brush stroke with a changing width and slightly rough edges to the current path. */
export function strokePath(ctx: CanvasRenderingContext2D, line: readonly Pt[], stops: readonly number[], rough = 0, seed = 0): void {
  const n = line.length;
  if (n < 2) return;
  const lx: number[] = [];
  const ly: number[] = [];
  const rx: number[] = [];
  const ry: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(n - 1, i + 1)]!;
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const w = widthAt(stops, i / (n - 1)) / 2;
    const p = line[i]!;
    const j1 = w + rough * noise(seed + i * 1.7);
    const j2 = w + rough * noise(seed + 50 + i * 2.3);
    lx.push(p[0] - dy * j1);
    ly.push(p[1] + dx * j1);
    rx.push(p[0] + dy * j2);
    ry.push(p[1] - dx * j2);
  }
  // Round the edge through the midpoints so a few samples still look like a wet brush.
  ctx.moveTo(lx[0]!, ly[0]!);
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(lx[i]!, ly[i]!, (lx[i]! + lx[i + 1]!) / 2, (ly[i]! + ly[i + 1]!) / 2);
  ctx.lineTo(lx[n - 1]!, ly[n - 1]!);
  ctx.lineTo(rx[n - 1]!, ry[n - 1]!);
  for (let i = n - 2; i > 0; i--) ctx.quadraticCurveTo(rx[i]!, ry[i]!, (rx[i]! + rx[i - 1]!) / 2, (ry[i]! + ry[i - 1]!) / 2);
  ctx.lineTo(rx[0]!, ry[0]!);
  ctx.closePath();
}

export function brush(ctx: CanvasRenderingContext2D, pts: readonly Pt[], stops: readonly number[], color: string, rough = 1, seed = 0): void {
  ctx.beginPath();
  strokePath(ctx, curve(pts), stops, rough, seed);
  ctx.fillStyle = color;
  ctx.fill();
}

/** A crescent slash. Angles in radians, clockwise on screen. */
export function crescent(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a0: number, a1: number, width: number, color: string, squash = 1): void {
  const n = 18;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n);
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r * squash;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let i = n; i >= 0; i--) {
    const t = i / n;
    const a = lerp(a0, a1, t);
    const inner = r - width * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.08)) * (0.35 + 0.65 * t);
    ctx.lineTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner * squash);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Star with sharp points. `points` of 4 gives a glint. */
export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, points: number, rot = 0, rough = 0, seed = 0): void {
  for (let i = 0; i < points * 2; i++) {
    const r = (i % 2 === 0 ? outer : inner) * (1 + rough * noise(seed + i * 3.1));
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** A ring drawn with one sweep of the brush: thick start, dry end. */
export function enso(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, width: number, color: string, start = -1.2, squash = 1): void {
  const n = 40;
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = start + (i / n) * Math.PI * 1.94;
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * squash]);
  }
  ctx.beginPath();
  strokePath(ctx, pts, [width * 0.1, width * 0.95, width, width * 0.8, width * 0.5, width * 0.05], width * 0.06, 4);
  ctx.fillStyle = color;
  ctx.fill();
}

export interface Splat {
  path: Path2D;
}

/** Ink splatter: one ragged blot, thrown droplets and thin tails. */
export function makeSplat(seed: number, dir: number): Splat {
  const path = new Path2D();
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const spike = noise(seed + i * 5.7) > 0.45 ? 1.5 : 1;
    const r = 26 * spike * (1 + 0.3 * noise(seed + i * 1.3));
    const px = Math.cos(a) * r + dir * 6;
    const py = Math.sin(a) * r * 0.85;
    if (i === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  path.closePath();
  for (let i = 0; i < 22; i++) {
    const a = noise(seed + i * 9.1) * 1.25 + (dir < 0 ? Math.PI : 0);
    const d = 34 + 105 * Math.abs(noise(seed + i * 4.3)) ** 1.4;
    const s = 1.2 + 6.5 * (1 - d / 150) * Math.abs(noise(seed + i * 7.9));
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d * 0.8;
    const tail = 1 + 2.4 * Math.abs(noise(seed + i * 2.2));
    path.moveTo(px + s, py);
    path.ellipse(px, py, s * tail, s, a, 0, Math.PI * 2);
  }
  return { path };
}
