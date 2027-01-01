import { BRASS, INK, PAPER, easeOut } from './brush';

export const TITLE_W = 520;
export const TITLE_H = 190;
const LETTERS = [['P', 58, -0.05], ['A', 152, 0.03], ['R', 256, -0.03], ['R', 366, 0.03], ['Y', 462, -0.05]] as const;

/** The wordmark: five cut-leather letters let down on strings. `u` from 0 to 1 lowers them one by one. */
export function drawTitle(ctx: CanvasRenderingContext2D, w: number, u: number): void {
  const s = w / TITLE_W;
  ctx.save();
  ctx.scale(s, s);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  LETTERS.forEach(([glyph, x, tilt], i) => {
    const k = Math.min(1, Math.max(0, u * 1.9 - i * 0.2));
    if (k <= 0) return;
    const fall = easeOut(k);
    ctx.save();
    ctx.translate(x, -170 * (1 - fall));
    ctx.rotate(tilt + 0.35 * Math.sin(k * 11) * (1 - fall));
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, -200);
    ctx.lineTo(-14, 62);
    ctx.moveTo(14, -200);
    ctx.lineTo(14, 62);
    ctx.stroke();
    ctx.font = '160px Rakkas, serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = PAPER;
    ctx.strokeText(glyph, 0, 168);
    ctx.fillStyle = INK;
    ctx.fillText(glyph, 0, 168);
    // A dyed rim.
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#c9102f';
    ctx.strokeText(glyph, 0, 168);
    for (const d of [-14, 14]) {
      ctx.beginPath();
      ctx.arc(d, 62, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = BRASS;
      ctx.fill();
    }
    ctx.restore();
  });
  ctx.restore();
}
