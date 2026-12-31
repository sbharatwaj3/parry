import { GameClock } from '../../core/clock';
import { VS_LIVES, Versus, type Seat, type VsAction } from '../../core/versus';
import { INK, RED } from '../../render/brush';
import { page, type App, type View } from '../app';
import { button, coarse, h } from '../dom';
import { noCanvas } from './play';

const KEYS: Record<string, [Seat, VsAction]> = {
  KeyW: [0, 'high'], KeyS: [0, 'low'], KeyA: [0, 'guardHigh'], KeyD: [0, 'guardLow'],
  ArrowUp: [1, 'high'], ArrowDown: [1, 'low'], ArrowLeft: [1, 'guardHigh'], ArrowRight: [1, 'guardLow'],
};

export function versusView(app: App): View {
  const cell = (k: string, what: string): Node[] => [h('dt', {}, k), h('dd', {}, what)];
  const go = button('Begin', () => app.open(versusPlayView), { kind: 'main', id: 'begin' });
  go.dataset['first'] = '';
  const el = page(app, 'versus', '2 Players',
    h('p', { class: 'lead' }, `One keyboard, two blades. First to land ${VS_LIVES} hits wins.`),
    h('div', { class: 'split even' },
      h('section', {}, h('h2', {}, 'White, on the left'), h('dl', { class: 'facts' }, ...cell('W', 'Strike high'), ...cell('S', 'Strike low'), ...cell('A', 'Parry high'), ...cell('D', 'Block low'))),
      h('section', {}, h('h2', {}, 'Black, on the right'), h('dl', { class: 'facts' }, ...cell('↑', 'Strike high'), ...cell('↓', 'Strike low'), ...cell('←', 'Parry high'), ...cell('→', 'Block low')))),
    h('p', {}, 'Press strike again before the glint to pull the blow: that is your feint. A perfect parry makes your next strike faster.'),
    coarse() ? h('p', { class: 'faint' }, 'This mode needs a keyboard.') : null,
    h('div', { class: 'row' }, go));
  return { name: 'versus', el, enter: () => app.scenery('hall') };
}

export function versusPlayView(app: App): View {
  const runner = app.runner;
  if (!runner) return noCanvas(app);
  const scene = runner.scene;
  let v = new Versus();
  let clock = new GameClock(performance.now());
  let raf = 0;
  let last = 0;
  let paused = false;
  let ended = false;
  const pips = [h('div', { class: 'pips' }), h('div', { class: 'pips right' })] as const;
  const box = h('div', { class: 'vs-end' });
  const paint = (): void => v.fighters.forEach((f, i) => pips[i as Seat].replaceChildren(...Array.from({ length: VS_LIVES }, (_, n) => h('i', { class: n < f.lives ? 'on' : '' }))));

  const begin = (): void => {
    v = new Versus();
    ended = false;
    paused = false;
    scene.reset();
    clock = new GameClock(performance.now());
    box.replaceChildren();
    paint();
    app.audio.startMusic();
  };
  const consume = (): void => {
    const now = performance.now();
    for (const e of v.drain()) {
      scene.handleVersus(e, v.time);
      if (e.type === 'parry') {
        if (e.grade === 'perfect') {
          clock.freeze(now, 95);
          app.audio.perfect(v.fighters[e.seat].perfects * 3);
        } else app.audio.good();
      } else if (e.type === 'hit') {
        clock.freeze(now, 80);
        app.audio.hit();
        paint();
      } else if (e.type === 'whiff') app.audio.whoosh(0.8);
      else if (e.type === 'win') {
        ended = true;
        app.audio.stopMusic();
        app.audio.finisher();
        const again = button('Again', begin, { kind: 'main', id: 'again' });
        box.replaceChildren(h('h2', {}, `${e.seat === 0 ? 'White' : 'Black'} wins`), h('div', { class: 'row' }, again, button('Menu', () => app.home(), { id: 'menu' })));
        setTimeout(() => again.focus(), 700);
      }
    }
  };
  let warned = [false, false];
  const frame = (): void => {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    app.audio.tick();
    const t = clock.at(now);
    v.advance(t);
    warned = v.fighters.map((f, i) => {
      const on = f.strike !== null && t >= f.strike.glint;
      if (on && !warned[i]) app.audio.glint(f.strike!.height === 'low' ? 'sweep' : 'slash');
      return on;
    });
    consume();
    app.audio.setHeat(1 - Math.min(v.fighters[0].lives, v.fighters[1].lives) / VS_LIVES, 0);
    scene.renderVersus(v, t, dt, clock.frozen(now), [app.sceneOptions().sash === INK ? RED : app.sceneOptions().sash, '#7a7468']);
  };
  const pause = (): void => {
    if (paused || ended) return;
    paused = true;
    clock.pause(performance.now());
    app.audio.stopMusic();
    app.overlay(() => {
      const go = button('Resume', resume, { kind: 'main', id: 'resume' });
      go.dataset['first'] = '';
      return {
        name: 'pause', back: resume,
        el: h('div', { class: 'veil', attrs: { role: 'dialog', 'aria-label': 'Paused' } }, h('div', { class: 'card' }, h('h2', {}, 'Paused'), h('div', { class: 'stack' }, go,
          button('Restart', () => {
            app.closeOverlay();
            begin();
          }, { id: 'restart' }),
          button('Menu', () => app.home(), { id: 'menu' })))),
      };
    });
  };
  const resume = (): void => {
    app.closeOverlay();
    paused = false;
    clock.resume(performance.now());
    app.audio.startMusic();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (app.current !== 'versus-play' || ended) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      e.stopImmediatePropagation();
      pause();
      return;
    }
    const k = KEYS[e.code];
    if (!k) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    v.press(k[0], k[1], clock.at(Math.min(e.timeStamp, performance.now())));
    v.step();
    consume();
  };
  const el = h('main', { class: 'play versus', attrs: { 'aria-label': 'Two player duel' } }, pips[0], pips[1],
    h('div', { class: 'play-corner mid' }, button('?', () => {
      pause();
      app.help();
    }, { kind: 'icon', id: 'help', label: 'Help' }), button(h('span', { class: 'bars', attrs: { 'aria-hidden': true } }), pause, { kind: 'icon', id: 'pause', label: 'Pause' })), box);
  return {
    name: 'versus-play', el,
    enter() {
      el.querySelectorAll('button').forEach((b) => (b.tabIndex = -1));
      app.scenery('hall');
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('blur', pause);
      last = performance.now();
      begin();
      raf = requestAnimationFrame(frame);
    },
    leave() {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', pause);
      cancelAnimationFrame(raf);
      app.audio.stopMusic();
    },
    back: () => (ended ? app.pop() : pause()),
  };
}
