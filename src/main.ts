import './style.css';
import { Pattern } from './core/pattern';
import { AudioEngine } from './game/audio';
import { Runner } from './game/runner';
import type { Action, EnemyKind } from './core/types';

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const audio = new AudioEngine();
const runner = new Runner(canvas, canvas.getContext('2d')!, audio);
const q = new URLSearchParams(location.search);
const keys: Record<string, Action> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'low', Space: 'dodge', KeyA: 'left', KeyD: 'right', KeyS: 'low' };
addEventListener('keydown', (e) => {
  audio.unlock();
  const a = keys[e.code];
  if (a && !e.repeat) runner.press(a, e.timeStamp);
});
addEventListener('resize', () => runner.resize());
const kinds = (q.get('kinds') ?? 'slasher').split(',') as EnemyKind[];
void document.fonts.load('30px "Reggae One"').then(() => {
  runner.start({
    config: { pattern: new Pattern({ seed: 'proto', duration: Infinity, from: Number(q.get('x') ?? 0.2), to: 1, kinds }) },
    theme: (q.get('theme') ?? 'hills') as 'hills', title: 'Proto', ...(q.has('demo') ? { demo: { sigma: Number(q.get('sigma') ?? 0), lapse: Number(q.get('lapse') ?? 0), bait: 0 } } : {}),
  });
});
(globalThis as Record<string, unknown>).runner = runner;
