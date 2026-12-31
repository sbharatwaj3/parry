import { Rng } from '../core/rng';
import { INK, PAPER, enso, noise, strokePath, curve, type Pt } from './brush';

export type Theme = 'hills' | 'bamboo' | 'reeds' | 'rain' | 'tide' | 'pines' | 'storm' | 'hall';
/** One backdrop per weekday, Monday first. */
export const DAY_THEMES: readonly Theme[] = ['hills', 'reeds', 'bamboo', 'rain', 'tide', 'pines', 'storm'];

const wash = (a: number): string => `rgba(38,34,30,${a})`;

/** Paint the paper and scenery once. The game then only copies this picture. */
export function paintBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, ground: number, scale: number, theme: Theme): void {
  const rng = new Rng(`paper-${theme}`);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  // Uneven tone, like handmade paper.
  for (let i = 0; i < 14; i++) {
    const x = rng.range(0, w);
    const y = rng.range(0, h);
    const r = rng.range(0.2, 0.55) * Math.max(w, h);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = rng.chance(0.5) ? '255,252,242' : '176,164,138';
    g.addColorStop(0, `rgba(${c},0.13)`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  scenery(ctx, w, ground, scale, theme, rng);
  // Ground: a wide dry stroke with split bristles.
  for (let i = 0; i < 9; i++) {
    const y = ground + (6 + i * 3.4 + rng.range(-2, 2)) * scale;
    const x0 = rng.range(-0.05, 0.12) * w;
    const x1 = w * rng.range(0.86, 1.05);
    const pts: Pt[] = [];
    for (let k = 0; k <= 12; k++) pts.push([x0 + ((x1 - x0) * k) / 12, y + noise(i * 7 + k) * 2.2 * scale]);
    ctx.beginPath();
    strokePath(ctx, pts, [1, 5 * scale, 6 * scale, 4 * scale, 0.5], 1.4 * scale, i);
    ctx.fillStyle = wash(i < 2 ? 0.5 : 0.16);
    ctx.fill();
  }
  // Fibres.
  ctx.lineWidth = Math.max(0.6, 0.7 * scale);
  for (let i = 0; i < 240; i++) {
    const x = rng.range(0, w);
    const y = rng.range(0, h);
    const a = rng.range(0, Math.PI);
    const l = rng.range(4, 20) * scale;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rng.range(-3, 3), y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.strokeStyle = rng.chance(0.5) ? 'rgba(255,253,245,0.4)' : 'rgba(110,96,70,0.13)';
    ctx.stroke();
  }
}

function ridge(ctx: CanvasRenderingContext2D, w: number, base: number, height: number, alpha: number, rng: Rng, peaks: number): void {
  const pts: Pt[] = [];
  const phase = rng.range(0, 100);
  const n = 60;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const big = Math.abs(Math.sin(u * Math.PI * peaks + phase)) ** 1.6;
    pts.push([u * w, base - height * (0.2 + 0.7 * big + 0.1 * noise(phase + i))]);
  }
  const g = ctx.createLinearGradient(0, base - height, 0, base);
  g.addColorStop(0, wash(alpha));
  g.addColorStop(1, wash(0));
  ctx.beginPath();
  ctx.moveTo(0, base);
  for (const p of pts) ctx.lineTo(p[0], p[1]);
  ctx.lineTo(w, base);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
}

function scenery(ctx: CanvasRenderingContext2D, w: number, g: number, s: number, theme: Theme, rng: Rng): void {
  const moon = (u: number, v: number, r: number): void => enso(ctx, w * u, g - v * s, r * s, 17 * s, wash(0.13), rng.range(-2, 0));
  switch (theme) {
    case 'hills':
      moon(0.5, 262, 150);
      ridge(ctx, w, g, 250 * s, 0.13, rng, 2.2);
      ridge(ctx, w, g, 150 * s, 0.18, rng, 3.1);
      break;
    case 'reeds':
      moon(0.3, 300, 96);
      ridge(ctx, w, g, 110 * s, 0.13, rng, 1.4);
      for (let i = 0; i < 80; i++) {
        const x = rng.range(0, w);
        const near = Math.abs(x / w - 0.5) < 0.2 ? 0.4 : 1;
        const hgt = rng.range(60, 230) * s * near;
        const bend = rng.range(10, 60) * s;
        ctx.beginPath();
        strokePath(ctx, curve([[x, g + 6 * s], [x + bend * 0.2, g - hgt * 0.6], [x + bend, g - hgt]]), [4 * s, 2.6 * s, 0.5], 0, i);
        ctx.fillStyle = wash(rng.range(0.07, 0.22));
        ctx.fill();
      }
      break;
    case 'bamboo':
      for (let i = 0; i < 15; i++) {
        let x = rng.range(-0.02, 1.02) * w;
        if (Math.abs(x / w - 0.5) < 0.14) x += w * 0.2;
        const wide = rng.range(9, 24) * s;
        const a = rng.range(0.06, 0.2);
        const lean = rng.range(-30, 30) * s;
        let y = g + 4 * s;
        let part = 0;
        while (y > -20) {
          const seg = rng.range(80, 130) * s;
          const u = part * 0.12;
          ctx.beginPath();
          strokePath(ctx, [[x + lean * u, y], [x + lean * (u + 0.12), y - seg + 6 * s]], [wide * 1.1, wide * 0.92, wide * 1.1], 0.6 * s, i + part);
          ctx.fillStyle = wash(a);
          ctx.fill();
          y -= seg;
          part++;
        }
        for (let l = 0; l < 7; l++) {
          const lx = x + lean * 0.5;
          const ly = rng.range(0, g * 0.55);
          const d = rng.chance(0.5) ? 1 : -1;
          ctx.beginPath();
          strokePath(ctx, curve([[lx, ly], [lx + d * 34 * s, ly + 8 * s], [lx + d * 66 * s, ly + 34 * s]]), [1, 9 * s, 0.4], 0, l);
          ctx.fillStyle = wash(a + 0.05);
          ctx.fill();
        }
      }
      break;
    case 'rain':
      ridge(ctx, w, g, 220 * s, 0.14, rng, 1.7);
      for (let i = 0; i < 120; i++) {
        const x = rng.range(-0.1, 1.1) * w;
        const y = rng.range(-0.1, 0.9) * g;
        const l = rng.range(30, 120) * s;
        ctx.beginPath();
        strokePath(ctx, [[x, y], [x - l * 0.28, y + l]], [0.5, 2.2 * s, 0.4], 0, i);
        ctx.fillStyle = wash(rng.range(0.07, 0.2));
        ctx.fill();
      }
      break;
    case 'tide':
      moon(0.68, 270, 110);
      for (let r = 0; r < 7; r++) {
        const y = g - (18 + r * 21) * s;
        for (let x = rng.range(-90, 0) * s; x < w; x += rng.range(110, 210) * s) {
          const wid = rng.range(70, 150) * s;
          ctx.beginPath();
          strokePath(ctx, curve([[x, y], [x + wid * 0.35, y - 14 * s], [x + wid * 0.7, y], [x + wid, y - 5 * s]]), [0.6, 6 * s, 3 * s, 0.4], 0.5, r);
          ctx.fillStyle = wash(0.2 - r * 0.02);
          ctx.fill();
        }
      }
      break;
    case 'pines':
      moon(0.4, 290, 120);
      ridge(ctx, w, g, 160 * s, 0.14, rng, 2.4);
      for (const u of [0.05, 0.17, 0.84, 0.96]) {
        const x = w * u;
        const lean = rng.range(-40, 40) * s;
        const top = g - rng.range(300, 430) * s;
        ctx.beginPath();
        strokePath(ctx, curve([[x, g + 5 * s], [x + lean, g - 150 * s], [x + lean * 0.3, top]]), [26 * s, 15 * s, 5 * s], 2 * s, 1);
        ctx.fillStyle = wash(0.24);
        ctx.fill();
        for (let k = 0; k < 6; k++) {
          const y = top + k * 46 * s;
          const half = (44 + k * 13) * s;
          const cx = x + lean * 0.5 + rng.range(-24, 24) * s;
          ctx.beginPath();
          strokePath(ctx, curve([[cx - half, y + 12 * s], [cx, y - 9 * s], [cx + half, y + 14 * s]]), [2, 26 * s, 24 * s, 2], 5 * s, k * 3);
          ctx.fillStyle = wash(0.17);
          ctx.fill();
        }
      }
      break;
    case 'storm':
      ridge(ctx, w, g, 260 * s, 0.17, rng, 2.8);
      for (let i = 0; i < 9; i++) {
        const y = rng.range(0.02, 0.4) * g;
        const x = rng.range(-0.2, 0.9) * w;
        const l = rng.range(0.25, 0.7) * w;
        ctx.beginPath();
        strokePath(ctx, curve([[x, y], [x + l * 0.4, y + 26 * s], [x + l * 0.7, y - 14 * s], [x + l, y + 10 * s]]), [2, 46 * s, 30 * s, 1], 7 * s, i);
        ctx.fillStyle = wash(0.075);
        ctx.fill();
      }
      for (const u of [0.18, 0.8]) {
        ctx.beginPath();
        strokePath(ctx, [[w * u, 0], [w * u - 26 * s, g * 0.16], [w * u + 14 * s, g * 0.2], [w * u - 30 * s, g * 0.42]], [9 * s, 6 * s, 5 * s, 0.4], 1, 5);
        ctx.fillStyle = wash(0.3);
        ctx.fill();
      }
      break;
    case 'hall':
      enso(ctx, w * 0.5, g - 190 * s, 205 * s, 30 * s, wash(0.12), -1.9);
      for (const u of [0.08, 0.26, 0.74, 0.92]) {
        ctx.beginPath();
        strokePath(ctx, [[w * u, -10], [w * u, g + 4 * s]], [18 * s, 16 * s, 19 * s], 1.2 * s, 2);
        ctx.fillStyle = wash(0.13);
        ctx.fill();
      }
      ctx.fillStyle = wash(0.16);
      ctx.fillRect(0, Math.max(0, g - 430 * s), w, 13 * s);
      break;
  }
  ctx.fillStyle = INK;
}
