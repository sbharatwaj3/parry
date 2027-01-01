import { Rng } from '../core/rng';
import { BRASS, INK, curve, lerp, noise, strokePath, type Pt } from './brush';

export type Theme = 'hills' | 'bamboo' | 'reeds' | 'rain' | 'tide' | 'pines' | 'storm' | 'hall';
/** One backdrop per weekday, Monday first. */
export const DAY_THEMES: readonly Theme[] = ['hills', 'reeds', 'bamboo', 'rain', 'tide', 'pines', 'storm'];

/** What the lamp behind the cloth is burning: bright centre, body, edge, and the tint of the far scenery. */
const LAMP: Record<Theme, readonly [string, string, string, string]> = {
  hills: ['#ffe9a6', '#f6b443', '#a8431c', '#c9702a'],
  reeds: ['#f9f0b0', '#d9bd4c', '#6f6a1f', '#98902f'],
  bamboo: ['#eef5b5', '#a9c163', '#3f6a33', '#6f9440'],
  rain: ['#dff0e6', '#7fb6b4', '#245a68', '#4f8c92'],
  tide: ['#fbe6c8', '#eb9d7c', '#9a3a52', '#c96a64'],
  pines: ['#f8dcc0', '#d98f86', '#6b2f5c', '#a75d74'],
  storm: ['#ffe0a0', '#ec7f3c', '#7d1524', '#b8402a'],
  hall: ['#fff0bd', '#f2bd57', '#96401d', '#cf8a3a'],
};

/** Height of the cloth swag across the top, in CSS pixels. */
export const swagHeight = (h: number): number => Math.max(22, Math.min(46, h * 0.055));

/**
 * Paint the lit cloth, the cut-leather scenery and the theatre round it, once.
 * `wings` is how much of each side the drapes cover, 0 to 0.5.
 */
export function paintBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, ground: number, scale: number, theme: Theme, wings = 0.045): void {
  const rng = new Rng(`cloth-${theme}`);
  const [core, body, edge, far] = LAMP[theme];
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  // The lamp sits low behind the cloth, so the glow is brightest round the fight.
  const ly = ground - 130 * scale;
  const glow = ctx.createRadialGradient(w / 2, ly, 10 * scale, w / 2, ly, Math.max(w * 0.62, h * 0.72));
  glow.addColorStop(0, core);
  glow.addColorStop(0.42, body);
  glow.addColorStop(1, edge);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  // Weave.
  ctx.lineWidth = 1;
  for (const [step, a] of [[3, 0.035], [4, 0.03]] as const) {
    ctx.strokeStyle = `rgba(90,30,10,${a})`;
    ctx.beginPath();
    for (let q = 0; q < (step === 3 ? w : h); q += step) {
      if (step === 3) { ctx.moveTo(q, 0); ctx.lineTo(q, h); } else { ctx.moveTo(0, q); ctx.lineTo(w, q); }
    }
    ctx.stroke();
  }
  ctx.save();
  scenery(ctx, w, ground + 6 * scale, scale, theme, rng, far);
  ctx.restore();
  stageBoard(ctx, w, h, ground + 7 * scale);
  for (const side of [0, 1] as const) drape(ctx, w, h, wings * w, side);
  swag(ctx, w, swagHeight(h));
}

/** Foot of the stage: dark timber with brass studs. */
function stageBoard(ctx: CanvasRenderingContext2D, w: number, h: number, y: number): void {
  const g = ctx.createLinearGradient(0, y, 0, h);
  g.addColorStop(0, '#5a1f1a');
  g.addColorStop(0.1, '#3a1016');
  g.addColorStop(1, '#22060e');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, w, h - y);
  ctx.fillStyle = BRASS;
  ctx.fillRect(0, y, w, 2.5);
  for (let x = 14; x < w; x += 28) {
    ctx.beginPath();
    ctx.arc(x, y + 11, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drape(ctx: CanvasRenderingContext2D, w: number, h: number, wide: number, side: 0 | 1): void {
  const fold = 26;
  const x = (u: number): number => (side ? w - u : u);
  ctx.beginPath();
  ctx.moveTo(x(0), 0);
  ctx.lineTo(x(wide + 10), 0);
  ctx.quadraticCurveTo(x(wide * 0.94), h * 0.5, x(wide + 4), h);
  ctx.lineTo(x(0), h);
  ctx.closePath();
  ctx.save();
  ctx.fillStyle = '#7a0f26';
  ctx.fill();
  ctx.clip();
  for (let u = 0; u < wide + fold; u += fold) {
    const g = ctx.createLinearGradient(x(u), 0, x(u + fold), 0);
    g.addColorStop(0, 'rgba(25,2,10,.62)');
    g.addColorStop(0.45, 'rgba(190,30,55,.34)');
    g.addColorStop(1, 'rgba(25,2,10,.5)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x(u), x(u + fold)), 0, fold, h);
  }
  ctx.restore();
}

function swag(ctx: CanvasRenderingContext2D, w: number, deep: number): void {
  const n = Math.max(3, Math.round(w / 130));
  const each = w / n;
  for (let i = 0; i < n; i++) {
    const x = i * each;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, deep * 0.5);
    ctx.quadraticCurveTo(x + each / 2, deep * 1.55, x + each, deep * 0.5);
    ctx.lineTo(x + each, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, 0, deep * 1.1);
    g.addColorStop(0, '#4a0718');
    g.addColorStop(1, '#a3152f');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = BRASS;
    ctx.beginPath();
    ctx.moveTo(x, deep * 0.5);
    ctx.quadraticCurveTo(x + each / 2, deep * 1.55, x + each, deep * 0.5);
    ctx.stroke();
    if (i > 0) {
      ctx.fillStyle = BRASS;
      ctx.beginPath();
      ctx.arc(x, deep * 0.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - 1.5, deep * 0.5, 3, deep * 0.34);
    }
  }
}

type Cut = (color: string, build: () => void) => void;

/** Flat cut-leather set pieces. Far ones are tinted, near ones stand at the sides and are punched with holes. */
function scenery(ctx: CanvasRenderingContext2D, w: number, g: number, s: number, theme: Theme, rng: Rng, far: string): void {
  const near = 'rgba(40,10,18,.82)';
  const cut: Cut = (color, build) => {
    ctx.beginPath();
    build();
    ctx.fillStyle = color;
    ctx.fill();
  };
  const punch = (x: number, y: number, r: number): void => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,232,170,.8)';
    ctx.fill();
  };
  const disc = (u: number, v: number, r: number): void => {
    ctx.globalAlpha = 0.5;
    cut('#fff4cf', () => ctx.arc(w * u, g - v * s, r * s, 0, Math.PI * 2));
    ctx.globalAlpha = 1;
  };
  const range = (top: number, steps: number, alpha: number, jag: number): void => {
    ctx.globalAlpha = alpha;
    cut(far, () => {
      ctx.moveTo(0, g);
      for (let i = 0; i <= steps; i++) ctx.lineTo((w * i) / steps, g - top * s * (0.45 + 0.55 * Math.abs(noise(i * jag + top))) * (i % 2 ? 0.66 : 1));
      ctx.lineTo(w, g);
      ctx.closePath();
    });
    ctx.globalAlpha = 1;
  };
  /** A set piece at each side of the screen. `d` points inward. */
  const sides = (draw: (x: number, d: 1 | -1) => void): void => {
    draw(w * 0.06, 1);
    draw(w * 0.94, -1);
  };
  switch (theme) {
    case 'hills':
      disc(0.5, 190, 150);
      range(190, 9, 0.5, 3.7);
      range(95, 14, 0.6, 2.1);
      sides((x, d) => pavilion(ctx, punch, x + d * 20 * s, g, s, near));
      break;
    case 'reeds':
      disc(0.32, 240, 80);
      range(70, 16, 0.5, 1.9);
      for (let i = 0; i < 46; i++) {
        const u = rng.next();
        const x = (u < 0.5 ? u * 0.5 : 1 - (1 - u) * 0.5) * w;
        const top = rng.range(90, 260) * s;
        const lean = rng.range(-26, 26) * s;
        cut(near, () => strokePath(ctx, curve([[x, g], [x + lean * 0.3, g - top * 0.6], [x + lean, g - top]]), [5 * s, 3 * s, 2 * s]));
        cut(near, () => ctx.ellipse(x + lean, g - top, 5 * s, 19 * s, lean * 0.006, 0, Math.PI * 2));
      }
      break;
    case 'bamboo':
      range(120, 7, 0.4, 5.3);
      for (const u of [0.04, 0.11, 0.19, 0.25, 0.76, 0.82, 0.9, 0.97]) {
        const x = w * u;
        for (let y = g, k = 0; y > -40; k++) {
          const seg = (74 + 18 * noise(u * 90 + k)) * s;
          cut(near, () => ctx.roundRect(x - 9 * s, y - seg + 4 * s, 18 * s, seg - 4 * s, 5 * s));
          punch(x, y - seg * 0.5, 2.4 * s);
          if (k % 2) for (const d of [1, -1]) cut(near, () => strokePath(ctx, curve([[x + d * 8 * s, y - seg], [x + d * 40 * s, y - seg - 12 * s], [x + d * 76 * s, y - seg + 18 * s]]), [2, 14 * s, 0.5]));
          y -= seg;
        }
      }
      break;
    case 'rain':
      range(170, 8, 0.5, 4.4);
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 90; i++) {
        const x = rng.range(0, 1.1) * w;
        const y = rng.range(0, 0.94) * g;
        cut('#f2fff4', () => strokePath(ctx, [[x, y], [x - 12 * s, y + 46 * s]], [0.5, 2.4 * s, 0.5]));
      }
      ctx.globalAlpha = 1;
      sides((x, d) => pavilion(ctx, punch, x + d * 20 * s, g, s, near));
      break;
    case 'tide':
      disc(0.68, 205, 92);
      for (let r = 2; r >= 0; r--) {
        const y = g - (16 + r * 34) * s;
        const each = (88 + r * 14) * s;
        ctx.globalAlpha = r === 0 ? 0.9 : 0.5;
        for (let x = -each * (r % 2 ? 0.5 : 0.1); x < w + each; x += each) {
          if (r === 0 && Math.abs(x / w - 0.5) < 0.3) continue;
          cut(r === 0 ? near : far, () => {
            ctx.moveTo(x - each * 0.6, g);
            ctx.quadraticCurveTo(x - each * 0.3, y - 34 * s, x + each * 0.22, y - 20 * s);
            ctx.quadraticCurveTo(x + each * 0.44, y - 8 * s, x + each * 0.24, y + 2 * s);
            ctx.quadraticCurveTo(x + each * 0.14, y - 8 * s, x + each * 0.02, y);
            ctx.quadraticCurveTo(x + each * 0.1, g - 6 * s, x + each * 0.6, g);
            ctx.closePath();
          });
          if (r === 0) for (let k = 0; k < 4; k++) punch(x - each * 0.28 + k * 10 * s, y - 2 * s - k * 4 * s, 2.3 * s);
        }
      }
      ctx.globalAlpha = 1;
      break;
    case 'pines':
      disc(0.4, 220, 110);
      range(110, 12, 0.5, 2.9);
      for (const [u, tall] of [[0.05, 360], [0.15, 270], [0.86, 290], [0.95, 390]] as const) {
        const x = w * u;
        cut(near, () => {
          ctx.moveTo(x, g - tall * s);
          ctx.bezierCurveTo(x + 52 * s, g - tall * 0.55 * s, x + 46 * s, g - 50 * s, x + 7 * s, g - 30 * s);
          ctx.lineTo(x + 7 * s, g);
          ctx.lineTo(x - 7 * s, g);
          ctx.lineTo(x - 7 * s, g - 30 * s);
          ctx.bezierCurveTo(x - 46 * s, g - 50 * s, x - 52 * s, g - tall * 0.55 * s, x, g - tall * s);
        });
        for (let k = 0; k < 7; k++) for (const d of [-1, 0, 1]) if (d === 0 || k > 1) punch(x + d * (6 + k * 3) * s, g - (tall * 0.84 - k * tall * 0.11) * s, 2.5 * s);
      }
      break;
    case 'storm':
      range(200, 10, 0.55, 3.1);
      for (let i = 0; i < 7; i++) cloud(ctx, lerp(0.06, 0.94, i / 6) * w, (0.14 + 0.1 * Math.abs(noise(i * 5))) * g + 30 * s, (0.75 + 0.3 * Math.abs(noise(i))) * s, near);
      for (const u of [0.2, 0.79]) {
        const x = w * u;
        const y = g * 0.27;
        cut('#fff6d8', () => {
          ([[0, 0], [30, 0], [12, 56], [34, 52], [-16, 160], [0, 82], [-22, 88]] as const).forEach(([a, b], i) => (i ? ctx.lineTo(x + a * s, y + b * s) : ctx.moveTo(x + a * s, y + b * s)));
          ctx.closePath();
        });
      }
      break;
    case 'hall':
      disc(0.5, 175, 170);
      for (const u of [0.09, 0.24, 0.76, 0.91]) {
        const x = w * u;
        cut(near, () => ctx.rect(x - 13 * s, 0, 26 * s, g));
        cut(near, () => ctx.rect(x - 24 * s, g - 24 * s, 48 * s, 24 * s));
        for (let y = g - 50 * s; y > 40; y -= 32 * s) punch(x, y, 3 * s);
      }
      for (const [a, b] of [[0.09, 0.24], [0.76, 0.91]] as const) {
        cut(near, () => {
          const top = g - 300 * s;
          ctx.moveTo(w * a, top - 60 * s);
          ctx.lineTo(w * b, top - 60 * s);
          ctx.lineTo(w * b, top + 50 * s);
          ctx.quadraticCurveTo(w * b, top, w * ((a + b) / 2), top - 24 * s);
          ctx.quadraticCurveTo(w * a, top, w * a, top + 50 * s);
          ctx.closePath();
        });
      }
      break;
  }
  ctx.fillStyle = INK;
}

function poly(ctx: CanvasRenderingContext2D, pts: readonly Pt[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.fill();
}

function pavilion(ctx: CanvasRenderingContext2D, punch: (x: number, y: number, r: number) => void, x: number, g: number, s: number, color: string): void {
  let wide = 92;
  let y = g;
  for (let k = 0; k < 3; k++) {
    const tall = (62 - k * 8) * s;
    const half = wide * 0.62 * s;
    const r = y - tall;
    const e = wide * s;
    ctx.fillStyle = color;
    poly(ctx, [[x - half, y], [x + half, y], [x + half, r], [x - half, r]]);
    poly(ctx, [[x - e * 1.12, r + 7 * s], [x - e * 0.9, r - 5 * s], [x - e * 0.4, r - 27 * s], [x + e * 0.4, r - 27 * s], [x + e * 0.9, r - 5 * s], [x + e * 1.12, r + 7 * s]]);
    for (const d of [-0.6, 0, 0.6]) for (const v of [0.3, 0.55]) punch(x + d * half, y - tall * v, 3.4 * s);
    y = r - 24 * s;
    wide *= 0.74;
  }
  ctx.fillStyle = color;
  poly(ctx, [[x - 5 * s, y], [x, y - 44 * s], [x + 5 * s, y]]);
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  ctx.beginPath();
  for (const [dx, dy, r] of [[-62, 4, 20], [-34, -12, 28], [4, -20, 34], [42, -8, 27], [68, 6, 18]] as const) {
    ctx.moveTo(x + dx * s + r * s, y + dy * s);
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
  }
  ctx.rect(x - 66 * s, y, 136 * s, 24 * s);
  ctx.fillStyle = color;
  ctx.fill();
  // Scroll cuts.
  ctx.strokeStyle = 'rgba(255,232,170,.75)';
  ctx.lineWidth = 3.4 * s;
  for (const [dx, dy, r] of [[-34, -10, 14], [4, -16, 18], [42, -6, 13]] as const) {
    ctx.beginPath();
    ctx.arc(x + dx * s, y + dy * s, r * s, -2.6, 1.9);
    ctx.stroke();
  }
}
