import { HEARTS, HEART_UNITS, multiplier } from '../core/score';
import type { Sim } from '../core/sim';
import { INK, PAPER, RED, clamp01, easeOut, noise, strokePath, type Pt } from './brush';

export interface HudState {
  /** Shown score, eased toward the real one. */
  score: number;
  combo: number;
  comboAt: number;
  brokenAt: number;
  broken: number;
  hurtAt: number;
  now: number;
  title: string;
  /** Ghost of the best daily run: score so far. */
  ghost: number | null;
  showScore: boolean;
  bossName: string | null;
  calm: boolean;
}

export const newHud = (title: string): HudState => ({
  score: 0, combo: 0, comboAt: -1e9, brokenAt: -1e9, broken: 0, hurtAt: -1e9, now: 0, title, ghost: null, showScore: true, bossName: null, calm: false,
});

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, font = '"Reggae One", serif'): void {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = PAPER;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function heartPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.9, y - r * 1.25, x, y - r * 0.45);
  ctx.bezierCurveTo(x + r * 0.9, y - r * 1.25, x + r * 1.7, y - r * 0.1, x, y + r);
  ctx.closePath();
}

export function drawHud(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim, hud: HudState): void {
  const small = w < 560;
  const pad = small ? 14 : 24;
  const top = small ? 20 : 26;

  // Progress: one brush stroke drawn across the top of the page.
  if (sim.pattern.finite && sim.bossMax === 0) {
    const u = clamp01(sim.time / sim.endTime);
    bar(ctx, 0, 5, w, 3, 'rgba(22,19,15,0.16)', 1);
    if (u > 0.005) bar(ctx, 0, 5, w * u, 7, INK, 2);
  }

  // Hearts, filled in quarters.
  const r = small ? 11 : 14;
  const hurt = clamp01(1 - (hud.now - hud.hurtAt) / 380);
  for (let i = 0; i < HEARTS; i++) {
    const x = pad + r + i * r * 2.75 + (hud.calm ? 0 : noise(hud.now / 30 + i) * 5 * hurt);
    const y = top + r;
    const fill = clamp01((sim.tally.hp - i * HEART_UNITS) / HEART_UNITS);
    heartPath(ctx, x, y, r);
    ctx.lineWidth = 7;
    ctx.strokeStyle = PAPER;
    ctx.stroke();
    ctx.fillStyle = 'rgba(22,19,15,0.13)';
    ctx.fill();
    if (fill > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - r * 2, y + r - r * 2.05 * fill, r * 4, r * 2.1 * fill);
      ctx.clip();
      heartPath(ctx, x, y, r);
      ctx.fillStyle = RED;
      ctx.fill();
      ctx.restore();
    }
    heartPath(ctx, x, y, r);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  if (hud.showScore) {
    const y = top + r * 2 + (small ? 26 : 34);
    text(ctx, Math.round(hud.score).toLocaleString('en-US'), pad, y, small ? 23 : 30, INK, 'left');
    if (hud.ghost !== null) {
      const d = Math.round(hud.score - hud.ghost);
      text(ctx, `${d >= 0 ? '+' : ''}${d.toLocaleString('en-US')} vs your best`, pad, y + (small ? 18 : 22), small ? 12 : 14, d >= 0 ? INK : RED, 'left', '"Zen Kaku", sans-serif');
    }
  }

  // Combo counter: big, centred, and it kicks on every parry.
  const cx = w / 2;
  const cy = small ? Math.min(150, h * 0.19) : Math.min(112, h * 0.17);
  if (hud.combo >= 2) {
    const since = hud.now - hud.comboAt;
    const kick = hud.calm ? 1 : 1 + 0.5 * (1 - easeOut(since / 150));
    const size = (small ? 58 : 82) + Math.min(34, hud.combo * 0.7);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(hud.calm ? 0 : -0.05 * (1 - easeOut(since / 220)));
    ctx.scale(kick, kick);
    text(ctx, String(hud.combo), 0, size * 0.34, size, hud.combo >= 50 ? RED : INK, 'center');
    ctx.restore();
    if (multiplier(hud.combo) >= 1.05) text(ctx, `×${multiplier(hud.combo).toFixed(1)}`, cx, cy + size * 0.34 + (small ? 24 : 30), small ? 18 : 23, hud.combo >= 50 ? RED : INK, 'center');
  } else if (hud.broken >= 5 && hud.now - hud.brokenAt < 700) {
    const u = (hud.now - hud.brokenAt) / 700;
    ctx.save();
    ctx.globalAlpha = 1 - u;
    text(ctx, String(hud.broken), cx, cy + 20 + 40 * u * u, small ? 50 : 62, 'rgba(22,19,15,0.6)', 'center');
    ctx.restore();
  }

  if (sim.bossMax > 0 && hud.bossName) {
    const bw = Math.min(440, w * 0.62);
    const y = h - (small ? 58 : 44);
    const u = sim.bossHp / sim.bossMax;
    text(ctx, hud.bossName, cx, y - 13, small ? 18 : 22, INK, 'center');
    bar(ctx, cx - bw / 2, y, bw, 13, 'rgba(22,19,15,0.18)', 3);
    if (u > 0.01) bar(ctx, cx - bw / 2, y, bw * u, 12, INK, 4);
  }
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, thick: number, color: string, seed: number): void {
  const pts: Pt[] = [];
  const n = 24;
  for (let i = 0; i <= n; i++) pts.push([x + (w * i) / n, y]);
  ctx.beginPath();
  strokePath(ctx, pts, [thick, thick, thick * 0.9, thick * 0.4], thick * 0.12, seed);
  ctx.fillStyle = color;
  ctx.fill();
}
