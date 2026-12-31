import { calibrate, remap, type KeyAction, type Settings } from '../../core/save';
import { page, type App, type View } from '../app';
import { button, h, keyName } from '../dom';

const set = (app: App, patch: Partial<Settings>): void => app.update({ ...app.save, settings: { ...app.save.settings, ...patch } });

const LABELS: Record<KeyAction, string> = { left: 'Parry left', right: 'Parry right', low: 'Block low', dodge: 'Dodge back', pause: 'Pause' };

function toggle(app: App, id: string, label: string, note: string, get: () => boolean, put: (v: boolean) => void): HTMLElement {
  const b = button('', () => {
    put(!get());
    paint();
    app.audio.ui();
  }, { kind: 'small', id });
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-label', label);
  const paint = (): void => {
    b.setAttribute('aria-checked', String(get()));
    b.firstElementChild!.textContent = get() ? 'On' : 'Off';
  };
  paint();
  return h('div', { class: 'opt' }, h('div', {}, h('b', {}, label), h('small', {}, note)), b);
}

export function settingsView(app: App): View {
  const s = (): Settings => app.save.settings;
  const keys = h('div', { class: 'keys' });
  let waiting: { action: KeyAction; stop: () => void } | null = null;

  const listen = (action: KeyAction): void => {
    waiting?.stop();
    const grab = (e: KeyboardEvent): void => {
      e.preventDefault();
      e.stopImmediatePropagation();
      stop();
      if (e.code !== 'Escape' && e.code !== '') set(app, { keys: remap(s().keys, action, e.code) });
      paintKeys(action);
    };
    const stop = (): void => {
      window.removeEventListener('keydown', grab, true);
      waiting = null;
    };
    window.addEventListener('keydown', grab, true);
    waiting = { action, stop };
    paintKeys(action);
  };
  const paintKeys = (focus?: KeyAction): void => {
    keys.replaceChildren(...(Object.keys(LABELS) as KeyAction[]).map((a) => h('div', { class: 'opt' },
      h('b', {}, LABELS[a]),
      button(waiting?.action === a ? 'Press a key, Esc to cancel' : s().keys[a].map(keyName).join('  or  '), () => listen(a), { kind: 'small', id: `key-${a}`, label: `Change key for ${LABELS[a]}` }))));
    if (focus) keys.querySelector<HTMLElement>(`[data-id="key-${focus}"]`)?.focus();
  };
  paintKeys();

  const vol = h('input', { id: 'music', attrs: { type: 'range', min: 0, max: 100, step: 5, value: Math.round(s().music * 100), 'aria-label': 'Music volume' } });
  const volText = h('span', { class: 'num' }, `${Math.round(s().music * 100)}%`);
  vol.addEventListener('input', () => {
    set(app, { music: Number(vol.value) / 100 });
    volText.textContent = `${vol.value}%`;
  });
  const off = s().offsetMs;

  const el = page(app, 'settings', 'Settings',
    h('div', { class: 'cols' },
      h('section', {}, h('h2', {}, 'Sound'),
        toggle(app, 'sound', 'Sound effects', 'Steel, glints and drums on impact.', () => s().sound, (v) => set(app, { sound: v })),
        h('div', { class: 'opt' }, h('div', {}, h('b', {}, 'Music volume'), h('small', {}, 'Set to 0 for silence.')), h('div', { class: 'vol' }, vol, volText)),
        h('h2', {}, 'Timing'),
        h('div', { class: 'opt' }, h('div', {}, h('b', {}, 'Calibration'), h('small', {}, off === 0 ? 'No correction set.' : `Your presses are moved ${Math.abs(off)} ms ${off > 0 ? 'earlier' : 'later'}.`)),
          button('Tap test', () => app.open(calibrationView), { kind: 'small', id: 'calibrate' })),
        h('h2', {}, 'Picture'),
        toggle(app, 'shake', 'Screen shake', 'The page jolts on hits.', () => s().shake, (v) => set(app, { shake: v })),
        toggle(app, 'motion', 'Reduced motion', 'No shake or zoom, fewer sparks, shorter freezes.', () => s().reducedMotion, (v) => set(app, { reducedMotion: v })),
        toggle(app, 'color', 'Color-blind friendly', 'Blue warnings with direction marks, on top of the usual shapes.', () => s().colorSafe, (v) => set(app, { colorSafe: v }))),
      h('section', {}, h('h2', {}, 'Keys'), keys,
        button('Default keys', () => {
          waiting?.stop();
          set(app, { keys: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], low: ['ArrowDown', 'KeyS'], dodge: ['Space'], pause: ['Escape', 'KeyP'] } });
          paintKeys();
        }, { kind: 'small', id: 'default-keys' }),
        h('h2', {}, 'Data'),
        h('div', { class: 'opt' }, h('div', {}, h('b', {}, 'Reset everything'), h('small', {}, 'Scores, medals, streak, campaign and settings.')),
          button('Reset data', () => app.confirm('Reset everything?', 'This clears every score, medal, streak and setting in this browser. It cannot be undone.', 'Reset data', () => {
            app.resetAll();
            app.toast('Everything is reset.');
          }), { kind: 'danger', id: 'reset' })))));
  return { name: 'settings', el, enter: () => app.scenery('bamboo'), leave: () => waiting?.stop() };
}

const BEAT_MS = 700;
const TAPS = 12;

/** Tap along with a closing ring and a click. The average error becomes the offset. */
export function calibrationView(app: App): View {
  const ring = h('div', { class: 'cal-ring', attrs: { 'aria-hidden': true } }, h('i', {}), h('b', {}));
  const say = h('p', { class: 'lead', attrs: { 'aria-live': 'polite' } }, `Tap when the red ring meets the black one. ${TAPS} times.`);
  const dots = h('p', { class: 'dots', attrs: { 'aria-hidden': true } });
  const pad = button('Tap here, or press Space', () => undefined, { kind: 'main', id: 'tap' });
  pad.dataset['first'] = '';
  const after = h('div', { class: 'row' });
  let errors: number[] = [];
  let t0 = 0;
  let raf = 0;
  let beat = 0;
  let done = false;

  const paintDots = (): void => dots.replaceChildren(...Array.from({ length: TAPS }, (_, i) => h('i', { class: i < errors.length ? 'on' : '' })));
  const begin = (): void => {
    errors = [];
    done = false;
    beat = 0;
    t0 = performance.now() + 900;
    after.replaceChildren();
    pad.hidden = false;
    pad.focus();
    say.textContent = `Tap when the red ring meets the black one. ${TAPS} times.`;
    paintDots();
  };
  const tap = (stamp: number): void => {
    if (done) return;
    const now = performance.now();
    const at = stamp > now - 250 && stamp <= now + 1 ? stamp : now;
    const n = Math.round((at - t0) / BEAT_MS);
    if (n < 0) return;
    errors.push(at - (t0 + n * BEAT_MS));
    paintDots();
    if (errors.length >= TAPS) finish();
  };
  const finish = (): void => {
    done = true;
    const r = calibrate(errors);
    pad.hidden = true;
    const again = button('Test again', begin, { id: 'again' });
    if (!r) {
      say.textContent = 'Those taps were too scattered to use. Nothing was changed.';
      after.replaceChildren(again, button('Back to settings', () => app.back(), { id: 'cal-back' }));
      again.focus();
      return;
    }
    const v = r.offsetMs;
    say.textContent = Math.abs(v) < 8 ? 'You are right on the beat. No correction needed.' : `You tap about ${Math.abs(v)} ms ${v > 0 ? 'late' : 'early'}. Parry can allow for that.`;
    const use = button(`Use ${v > 0 ? '+' : ''}${v} ms`, () => {
      set(app, { offsetMs: v });
      app.toast(`Timing offset set to ${v} ms.`);
      app.back();
    }, { kind: 'main', id: 'use' });
    after.replaceChildren(use, again, button('Set to 0', () => {
      set(app, { offsetMs: 0 });
      app.toast('Timing offset cleared.');
      app.back();
    }, { id: 'zero' }));
    use.focus();
  };
  const onDown = (e: Event): void => {
    if (e instanceof PointerEvent || e.type === 'pointerdown') tap(e.timeStamp);
  };
  pad.addEventListener('pointerdown', onDown);
  const onKey = (e: KeyboardEvent): void => {
    if (e.code !== 'Space' || done) return;
    e.preventDefault();
    if (!e.repeat) tap(e.timeStamp);
  };
  const frame = (): void => {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const u = (((now - t0) % BEAT_MS) + BEAT_MS) % BEAT_MS;
    ring.style.setProperty('--u', String(1 - u / BEAT_MS));
    if (now >= t0 + beat * BEAT_MS) {
      if (!done) app.audio.tapBeat(beat % 4 === 0);
      beat = Math.floor((now - t0) / BEAT_MS) + 1;
    }
  };
  const el = page(app, 'calibration', 'Tap test',
    h('div', { class: 'cal' }, say, ring, dots, pad, after, h('p', { class: 'faint' }, 'For screens, speakers or controllers that lag. Go with your eyes if picture and sound disagree.')));
  return {
    name: 'calibration', el,
    enter() {
      app.scenery('hall');
      app.audio.unlock();
      begin();
      window.addEventListener('keydown', onKey, true);
      raf = requestAnimationFrame(frame);
    },
    leave() {
      window.removeEventListener('keydown', onKey, true);
      cancelAnimationFrame(raf);
    },
  };
}
