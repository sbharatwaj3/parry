import { MEDAL_NAME } from '../core/score';
import type { Medal } from '../core/types';

const TONE: Record<Exclude<Medal, 'none'>, [string, string]> = {
  bronze: ['#9c5a2a', '#f3dcc4'], silver: ['#7d8388', '#f4f5f4'], gold: ['#bd8a10', '#fff3cc'], mirror: ['#16130f', '#fbf8f0'],
};

/** Medals differ by shape as well as colour: one, two or three cuts, and a ringed blade for Mirror. */
export function medalSvg(m: Medal, size: number): string {
  const name = MEDAL_NAME[m];
  if (m === 'none') {
    return `<svg class="medal medal-none" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${name}"><circle cx="50" cy="50" r="38" fill="none" stroke="#16130f" stroke-opacity=".28" stroke-width="4" stroke-dasharray="9 8"/></svg>`;
  }
  const [c, l] = TONE[m];
  const rim = 'M50 4C66 2 82 12 90 27c7 14 7 32 0 46-8 15-24 24-41 23C33 97 17 87 9 73 2 59 3 40 10 27 18 13 33 5 50 4Z';
  const cut = (x: number): string => `<path d="M${x - 5} 76 C${x - 1} 58 ${x + 5} 42 ${x + 12} 25 C${x + 9} 44 ${x + 4} 62 ${x + 1} 78Z" fill="${l}"/>`;
  const marks = m === 'bronze' ? cut(47) : m === 'silver' ? cut(38) + cut(56) : m === 'gold' ? cut(29) + cut(47) + cut(65)
    : `<path d="M50 17a33 33 0 1 1-24 10" fill="none" stroke="${l}" stroke-width="6" stroke-linecap="round"/><path d="M27 75C44 60 60 43 76 22 66 47 50 66 32 79Z" fill="#d3291c"/>`;
  return `<svg class="medal medal-${m}" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${name}"><path d="${rim}" fill="${c}"/>${marks}</svg>`;
}

export function medalEl(m: Medal, size: number): HTMLElement {
  const s = document.createElement('span');
  s.className = 'medal-wrap';
  s.innerHTML = medalSvg(m, size);
  return s;
}
