import { FULL_COMBO, HEARTS, HEART_UNITS, MEDAL_NAME, MEDAL_ORDER, MEDAL_SCORE, multiplier } from '../core/score';
import { MEND_BLOCKS, type Sim } from '../core/sim';
import { swagHeight } from './backdrop';
import { BRASS, INK, RED, clamp01, easeOut, lerp, noise, starPath } from './brush';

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

const CREAM = '#ffe7ac';

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, font = 'Rakkas, serif'): void {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** An oil lamp. The flame is the heart: it burns down in quarters and goes out. */
function lamp(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: number, flick: number): void {
  if (fill > 0) {
    const g = ctx.createRadialGradient(x, y - r, 0, x, y - r, r * 3.2);
    g.addColorStop(0, `rgba(255,205,100,${0.3 + 0.25 * fill})`);
    g.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 3.2, y - r * 4.2, r * 6.4, r * 6.4);
    const t = r * (0.85 + 1.15 * fill);
    for (const [k, c] of [[1, '#f0812a'], [0.58, '#fff1b8']] as const) {
      ctx.beginPath();
      ctx.moveTo(x + flick * r * 0.22, y - t * 1.35 * k - r * 0.1);
      ctx.quadraticCurveTo(x + r * 0.95 * k, y - t * 0.35 * k, x, y);
      ctx.quadraticCurveTo(x - r * 0.95 * k, y - t * 0.35 * k, x + flick * r * 0.22, y - t * 1.35 * k - r * 0.1);
      ctx.fillStyle = c;
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.moveTo(x - r * 1.3, y);
  ctx.lineTo(x + r * 1.3, y);
  ctx.quadraticCurveTo(x + r * 1.0, y + r * 0.95, x + r * 0.35, y + r);
  ctx.lineTo(x + r * 0.6, y + r * 1.35);
  ctx.lineTo(x - r * 0.6, y + r * 1.35);
  ctx.lineTo(x - r * 0.35, y + r);
  ctx.quadraticCurveTo(x - r * 1.0, y + r * 0.95, x - r * 1.3, y);
  ctx.closePath();
  ctx.fillStyle = fill > 0 ? BRASS : '#6b4630';
  ctx.fill();
}

/** Combo plaque on two strings, hung from the swag. */
function plaque(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, top: number, n: number, kick: number, swing: number): void {
  ctx.save();
  ctx.translate(x, top);
  ctx.rotate(swing);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const d of [-1, 1]) {
    ctx.moveTo(d * r * 0.3, 0);
    ctx.lineTo(d * r * 0.62, y - top - r * 0.72);
  }
  ctx.stroke();
  ctx.translate(0, y - top);
  ctx.scale(kick, kick);
  const full = n >= FULL_COMBO;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = full ? RED : INK;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = BRASS;
  ctx.stroke();
  // One stud lights for every five in the chain.
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84, r * 0.055 + 1, 0, Math.PI * 2);
    ctx.fillStyle = n >= (i + 1) * 5 ? '#fff1b8' : 'rgba(255,231,172,.2)';
    ctx.fill();
  }
  const size = r * (n > 99 ? 0.82 : 1.06);
  text(ctx, String(n), 0, size * 0.31, size, CREAM, 'center');
  ctx.restore();
}

export function drawHud(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim, hud: HudState): void {
  const short = h < 520;
  const small = w < 560 || short;
  const pad = small ? 20 : Math.max(44, w * 0.055);
  const top = swagHeight(h);
  const cx = w / 2;

  // Losing lamps darkens the whole theatre.
  const dim = 1 - clamp01(sim.tally.hp / (HEARTS * HEART_UNITS));
  if (dim > 0) {
    const g = ctx.createRadialGradient(cx, h * 0.55, Math.min(w, h) * 0.3, cx, h * 0.55, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(35,4,14,0)');
    g.addColorStop(1, `rgba(35,4,14,${0.72 * dim})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // The round is a day on stage: a sun on a rod crosses from left to right.
  if (sim.pattern.finite && sim.bossMax === 0) {
    const u = clamp01(sim.time / sim.endTime);
    const x0 = small && !short ? 34 : w * 0.16;
    const x1 = small ? w - 150 : w * 0.84;
    const y = (q: number): number => top + (small ? 26 : 30) - Math.sin(q * Math.PI) * (small ? 6 : 10);
    ctx.fillStyle = 'rgba(40,10,18,.38)';
    for (let i = 0; i <= 24; i++) {
      ctx.beginPath();
      ctx.arc(lerp(x0, x1, i / 24), y(i / 24), i / 24 <= u ? 2.6 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const sx = lerp(x0, x1, u);
    const r = small ? 9 : 12;
    ctx.beginPath();
    starPath(ctx, sx, y(u), r * 1.7, r * 1.1, 12, hud.calm ? 0 : u * 9);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, y(u), r * 0.82, 0, Math.PI * 2);
    ctx.fillStyle = '#fff1b8';
    ctx.fill();
  }

  // Lamps on the foot of the stage.
  const r = small ? 11 : 15;
  const foot = h - (small ? 44 : Math.min(62, h * 0.075));
  const hurt = clamp01(1 - (hud.now - hud.hurtAt) / 380);
  for (let i = 0; i < HEARTS; i++) {
    const x = pad + r + i * r * 3.1 + (hud.calm ? 0 : noise(hud.now / 30 + i) * 5 * hurt);
    lamp(ctx, x, foot, r, clamp01((sim.tally.hp - i * HEART_UNITS) / HEART_UNITS), hud.calm ? 0 : noise(Math.floor(hud.now / 110) + i * 7));
  }
  // Clean blocks toward relighting one.
  if (sim.tally.hp > 0 && sim.steady > 0) {
    for (let i = 0; i < MEND_BLOCKS; i++) {
      ctx.beginPath();
      ctx.arc(pad + i * r * 0.9, foot + r * 2.15, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = i < sim.steady ? '#ffd873' : 'rgba(255,231,172,.25)';
      ctx.fill();
    }
  }

  if (hud.showScore) {
    const x = w - pad;
    text(ctx, Math.round(hud.score).toLocaleString('en-US'), x, foot + 8, small ? 27 : 38, CREAM, 'right');
    const d = hud.ghost === null ? 0 : Math.round(hud.score - hud.ghost);
    const next = MEDAL_ORDER.find((m): m is 'bronze' | 'silver' | 'gold' => m in MEDAL_SCORE && hud.score < MEDAL_SCORE[m as 'gold']);
    const line = hud.ghost !== null ? `${d >= 0 ? '+' : ''}${d.toLocaleString('en-US')} vs your best`
      : next && sim.pattern.finite && sim.bossMax === 0 ? `${MEDAL_NAME[next]} at ${MEDAL_SCORE[next].toLocaleString('en-US')}` : '';
    if (line) text(ctx, line, x, foot + (small ? 24 : 30), small ? 13 : 16, d < 0 ? '#ff9d86' : '#d9a983', 'right', '"Alegreya Sans", sans-serif');
  }

  const boss = sim.bossMax > 0 && hud.bossName;
  if (boss) {
    const bw = Math.min(440, w * 0.56);
    const y = top + (small ? 38 : 42);
    const u = sim.bossHp / sim.bossMax;
    text(ctx, hud.bossName!, cx, y - 9, small ? 20 : 25, INK, 'center');
    ctx.fillStyle = INK;
    ctx.fillRect(cx - bw / 2 - 3, y, bw + 6, 15);
    ctx.fillStyle = RED;
    ctx.fillRect(cx - bw / 2, y + 3, bw * u, 9);
    ctx.fillStyle = BRASS;
    for (const q of [0.25, 0.5, 0.75]) ctx.fillRect(cx - bw / 2 + bw * q - 1, y, 2, 15);
  }

  // Combo plaque: it kicks on every parry and swings as it settles.
  const size = (small ? 32 : 44) + Math.min(12, hud.combo * 0.24);
  const cy = top + (small ? (short ? 62 : 86) : 92) + (boss && !short ? 34 : 0);
  // On a phone held sideways the middle belongs to the hero's head.
  const px = short ? w * 0.09 : cx;
  if (hud.combo >= 2) {
    const since = hud.now - hud.comboAt;
    const kick = hud.calm ? 1 : 1 + 0.32 * (1 - easeOut(since / 160));
    const swing = hud.calm ? 0 : 0.14 * Math.sin(since / 90) * Math.exp(-since / 260);
    plaque(ctx, px, cy, size, boss && !short ? top + 57 : top * 0.9, hud.combo, kick, swing);
    if (multiplier(hud.combo) >= 1.05) text(ctx, `×${multiplier(hud.combo).toFixed(1)}`, px + size + 12, cy + 9, small ? 20 : 26, INK, 'left');
  } else if (hud.broken >= 5 && hud.now - hud.brokenAt < 700) {
    const u = (hud.now - hud.brokenAt) / 700;
    ctx.save();
    ctx.globalAlpha = 1 - u;
    plaque(ctx, px, cy + 130 * u * u, size, cy + 130 * u * u - size, hud.broken, 1, u * 0.9);
    ctx.restore();
  }
}
