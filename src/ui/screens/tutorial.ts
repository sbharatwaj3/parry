import { LESSONS, lessonPattern } from '../../core/modes';
import type { SimEvent } from '../../core/sim';
import type { Side } from '../../core/types';
import type { App, View } from '../app';
import { button, coarse, h, keyName } from '../dom';
import { lessonRound } from '../rounds';
import { noCanvas, pauseView, simConfig } from './play';
import { playDaily } from './daily';
import { triesLeft } from '../../core/save';

/** Four guided steps. Each one repeats until it has been done, and nothing can hurt you. */
export function tutorialView(app: App): View {
  const runner = app.runner;
  if (!runner) return noCanvas(app);
  let i = 0;
  let done = 0;
  let sides: Record<Side, number> = { left: 0, right: 0 };
  let moving = false;
  let over = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const step = h('p', { class: 'lesson-step' });
  const title = h('h2', {});
  const text = h('p', { attrs: { 'aria-live': 'polite' } });
  const dots = h('p', { class: 'dots', attrs: { 'aria-hidden': true } });
  const tip = h('p', { class: 'lesson-tip' });
  const box = h('section', { class: 'lesson' }, step, title, text, dots, tip);
  const skip = button('Skip', () => finish(true), { kind: 'small', id: 'skip' });
  const corner = h('div', { class: 'play-corner' }, skip,
    button('?', () => {
      pause();
      app.help();
    }, { kind: 'icon', id: 'help', label: 'Help' }),
    button(h('span', { class: 'bars', attrs: { 'aria-hidden': true } }), () => pause(), { kind: 'icon', id: 'pause', label: 'Pause' }));
  const el = h('main', { class: 'play tutorial', attrs: { 'aria-label': 'Tutorial' } }, corner, box);

  const words = (): string => {
    const l = LESSONS[i]!;
    const k = app.save.settings.keys;
    return coarse() ? l.touch : l.text.replace('{left}', keyName(k.left[0]!)).replace('{right}', keyName(k.right[0]!)).replace('{low}', keyName(k.low[0]!));
  };
  const paint = (): void => {
    const l = LESSONS[i]!;
    step.textContent = `Step ${i + 1} of ${LESSONS.length}`;
    title.textContent = l.title;
    text.textContent = words();
    dots.replaceChildren(...Array.from({ length: l.goal }, (_, n) => h('i', { class: n < done ? 'on' : '' })));
  };
  const begin = (): void => {
    done = 0;
    sides = { left: 0, right: 0 };
    moving = false;
    tip.textContent = '';
    paint();
    const round = lessonRound(i);
    runner.start({ config: { ...simConfig(app, round), pattern: lessonPattern(i) }, theme: 'hall', title: 'Tutorial', rate: LESSONS[i]!.rate, showHud: false, onEvent });
  };
  const count = (): void => {
    done++;
    paint();
    if (done < LESSONS[i]!.goal || moving) return;
    moving = true;
    tip.textContent = 'Good. That is it.';
    timer = setTimeout(() => {
      if (i === LESSONS.length - 1) finish(false);
      else {
        i++;
        begin();
      }
    }, 1100);
  };
  const onEvent = (e: SimEvent): void => {
    if (moving) return;
    const goal = LESSONS[i]!.counts;
    if (e.type === 'whiff') {
      tip.textContent = e.baited ? 'That one was hollow. Let it pass.' : e.early ? 'A little early. Let the rings meet.' : 'Nothing there. Watch for the glint.';
      return;
    }
    if (e.type === 'counter' && goal === 'counter') {
      tip.textContent = '';
      count();
      return;
    }
    if (e.type !== 'resolve') return;
    if (e.outcome === 'miss') {
      tip.textContent = goal === 'low' ? 'It went under your guard. Block low.' : 'Too late. Try again, nothing hurts here.';
      return;
    }
    if (e.outcome === 'dodged') {
      tip.textContent = 'A dodge is safe, but here you need to parry.';
      return;
    }
    if (goal === 'sides') {
      // Two on each side, so both hands get a turn.
      if (sides[e.attack.side] < 2) {
        sides[e.attack.side]++;
        tip.textContent = '';
        count();
      }
    } else if (goal === 'low' || goal === 'feint') {
      tip.textContent = '';
      count();
    } else if (e.outcome === 'perfect') tip.textContent = 'Now! Same side again.';
    else tip.textContent = 'Blocked, but only a perfect parry opens them up.';
  };
  const finish = (skipped: boolean): void => {
    if (over) return;
    over = true;
    if (timer) clearTimeout(timer);
    if (!app.save.tutorialDone) app.update({ ...app.save, tutorialDone: true });
    if (skipped) {
      app.toast('You can replay the lesson from Help.');
      app.home();
      return;
    }
    app.playing = null;
    app.scenery('hall');
    const left = triesLeft(app.save, app.today);
    const go = button(left > 0 ? 'Play today\'s duel' : 'To the menu', () => {
      if (left > 0) {
        app.pop();
        playDaily(app);
      } else app.home();
    }, { kind: 'main', id: 'tutorial-play' });
    go.dataset['first'] = '';
    corner.replaceChildren();
    box.classList.add('end');
    box.replaceChildren(h('h2', {}, 'You are ready'), h('p', {}, 'Three hearts, ninety seconds. Perfect parries grow your combo, and the pace keeps rising.'),
      h('div', { class: 'row' }, go, left > 0 ? button('Menu', () => app.home(), { id: 'menu' }) : null));
    go.focus();
  };
  const resume = (): void => {
    app.closeOverlay();
    runner.resume();
  };
  const pause = (): void => {
    if (over) return;
    runner.pause();
    if (app.current !== 'pause') app.overlay(pauseView(resume, () => {
      app.closeOverlay();
      i = 0;
      if (timer) clearTimeout(timer);
      begin();
    }, lessonRound(i)));
  };
  return {
    name: 'tutorial', el,
    enter() {
      el.querySelectorAll('button').forEach((b) => (b.tabIndex = -1));
      (document.activeElement as HTMLElement | null)?.blur?.();
      app.playing = { live: () => !over && !runner.isPaused && app.current === 'tutorial', press: (a, s) => runner.press(a, s), pause };
      begin();
    },
    leave() {
      if (timer) clearTimeout(timer);
      app.playing = null;
      runner.stop();
    },
    back: () => (over ? app.home() : pause()),
  };
}
