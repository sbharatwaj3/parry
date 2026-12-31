import { INK, RED, curve, easeInOut, noise, strokePath, type Pt } from './brush';

/** Hand-set brush strokes for the word PARRY. Each letter sits in a 100 by 120 box. */
const P: Pt[][] = [[[24, 6], [21, 60], [15, 124]], [[2, 22], [42, 0], [88, 18], [74, 56], [22, 72]]];
const LETTERS: { x: number; strokes: Pt[][] }[] = [
  { x: 0, strokes: P },
  { x: 92, strokes: [[[56, 2], [34, 62], [0, 122]], [[52, 4], [70, 58], [104, 118]], [[18, 84], [52, 74], [86, 78]]] },
  { x: 196, strokes: [...P, [[40, 66], [66, 92], [108, 122]]] },
  { x: 296, strokes: [...P, [[40, 66], [66, 92], [112, 126]]] },
  { x: 398, strokes: [[[2, 8], [28, 36], [50, 62]], [[104, -8], [74, 40], [50, 74], [30, 134]]] },
];
export const TITLE_W = 520;
export const TITLE_H = 168;

/** Draw the title. `u` from 0 to 1 writes it on stroke by stroke. */
export function drawTitle(ctx: CanvasRenderingContext2D, w: number, u: number): void {
  const s = w / TITLE_W;
  ctx.save();
  ctx.scale(s, s);
  ctx.translate(8, 22);
  const all = LETTERS.flatMap((l) => l.strokes.map((q) => q.map(([x, y]): Pt => [x + l.x, y])));
  const n = all.length;
  all.forEach((pts, i) => {
    const k = Math.min(1, Math.max(0, u * (n + 5) - i));
    if (k > 0) paint(ctx, pts, k, 24, INK, i);
  });
  const cut = Math.min(1, Math.max(0, u * (n + 5) - n - 2));
  if (cut > 0) paint(ctx, [[-6, 156], [150, 118], [330, 74], [512, 8]], easeInOut(cut), 11, RED, 40);
  ctx.restore();
}

function paint(ctx: CanvasRenderingContext2D, pts: Pt[], k: number, width: number, color: string, seed: number): void {
  const line = curve(pts, 14);
  const part = line.slice(0, Math.max(2, Math.ceil(line.length * k)));
  ctx.beginPath();
  strokePath(ctx, part, [width * 0.75, width * 1.08, width * 0.95, width * 0.72, width * 0.3], width * 0.05, seed);
  ctx.fillStyle = color;
  ctx.fill();
  // Dry bristles: thin gaps that open near the end of the stroke.
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let b = 0; b < 5; b++) {
    const off = noise(seed * 3 + b) * width * 0.34;
    const from = Math.floor(part.length * (0.45 + 0.35 * Math.abs(noise(seed + b * 7))));
    const seg = part.slice(from).map(([x, y]): Pt => [x + off * 0.7, y + off * 0.7]);
    if (seg.length < 3) continue;
    ctx.beginPath();
    strokePath(ctx, seg, [0.3, width * 0.07, width * 0.11], 0.3, b);
    ctx.fill();
  }
  ctx.restore();
}
