import { stage } from '../../core/campaign';
import { triesLeft, record, beginDaily, type Finished, type Run } from '../../core/save';
import { MEDAL_ORDER, FULL_HP, HEART_UNITS, emptyTally, labelFor, medalFor, type ScoreParts, type Tally } from '../../core/score';
import type { Press, Sim, SimConfig, SimEvent } from '../../core/sim';
import { lesson } from '../../core/goal';
import { bestMoment } from '../../core/moment';
import type { Session, Moment } from '../../game/runner';
import type { ReplayData } from '../../game/replay';
import { helpButton, type App, type View, type ViewFactory } from '../app';
import { button, coarse, h } from '../dom';
import { rushRound, type Round } from '../rounds';
import { SPEEDS } from './dojo';
import { resultsView } from './results';

/** What boss rush carries from one boss to the next. */
export interface Carry {
  hp: number;
  tally: Tally;
  score: number;
}

export interface Outcome {
  round: Round;
  run: Run;
  tally: Tally;
  parts: ScoreParts;
  label: string;
  newBest: boolean;
  cleared: boolean;
  bosses: number;
  replay: ReplayData | null;
  /** Boss posture still standing, in percent. */
  bossLeft: number;
  /** What did the damage, in one line. */
  lesson: string | null;
}

export function sum(a: Tally, b: Tally): Tally {
  const out = emptyTally();
  for (const k of ['perfect', 'good', 'late', 'miss', 'dodged', 'counters', 'whiffs', 'points', 'damage', 'timeMs'] as const) out[k] = a[k] + b[k];
  out.bestCombo = Math.max(a.bestCombo, b.bestCombo);
  out.hp = b.hp;
  out.survived = b.survived;
  return out;
}

/** Work out the result, store it, and prepare the replay. */
export function conclude(app: App, round: Round, sim: Pick<Sim, 'tally' | 'score' | 'presses'> & Partial<Pick<Sim, 'pattern' | 'results' | 'bossHp' | 'bossMax'>>, moments: Moment[], config: Omit<SimConfig, 'pattern'>, carry: Carry | null): Outcome {
  const survived = sim.tally.survived;
  const own = sim.score();
  const bosses = round.rush ? round.rush.i + (survived ? 1 : 0) : 0;
  const tally = carry ? sum(carry.tally, sim.tally) : { ...sim.tally };
  const parts: ScoreParts = round.rush
    ? { ...own, total: Math.min(10000, Math.round((carry?.score ?? 0) + own.total / 4)) }
    : own;
  const cleared = round.mode === 'campaign' && survived;
  const mirrorOk = round.mode === 'daily' || round.mode === 'archive';
  let medal = medalFor(parts.total, tally, mirrorOk);
  // Medals belong to duels you finish. Dying early in a stage earns none.
  if (round.mode === 'campaign' && !survived) medal = 'none';
  // A slowed stage still opens the next one, but the better medals want full speed.
  else if (round.mode === 'campaign' && (round.rate ?? 1) < 1 && medal !== 'none') medal = 'bronze';
  const run: Run = { score: parts.total, medal, combo: tally.bestCombo, perfect: tally.perfect, damage: tally.damage };
  const presses: Press[] = [...sim.presses];
  const fin: Finished = {
    mode: round.mode, title: round.title, run, tally, at: app.now().toISOString(), cleared, bosses,
    ...(round.day ? { day: round.day } : {}),
    ...(round.stage ? { stage: round.stage } : {}),
    ...(round.mode === 'daily' && round.day ? { ghost: { day: round.day, offsetMs: config.offsetMs ?? 0, presses } } : {}),
  };
  const r = record(app.save, fin);
  app.update(r.save);
  const span = bestMoment(moments);
  return {
    round, run, tally, parts, label: labelFor(parts.total, tally), newBest: r.newBest, cleared, bosses,
    bossLeft: sim.bossMax ? Math.ceil(((sim.bossHp ?? 0) / sim.bossMax) * 100) : 0,
    lesson: sim.pattern && sim.results ? lesson(sim.pattern, sim.results) : null,
    replay: span ? { pattern: round.pattern, config, presses, from: span.from, to: span.to, theme: round.theme } : null,
  };
}

export function simConfig(app: App, round: Round, hp = FULL_HP): Omit<SimConfig, 'pattern'> {
  return {
    offsetMs: app.save.settings.offsetMs,
    graceMs: coarse() ? 85 : 10,
    startHp: hp,
    ...(round.safe ? { safe: true } : {}),
    ...(round.bossHp ? { bossHp: round.bossHp } : {}),
  };
}

export function playView(first: Round): ViewFactory {
  return (app) => {
    const runner = app.runner;
    if (!runner) return noCanvas(app);
    let round = first;
    let carry: Carry | null = null;
    let config = simConfig(app, round);
    let counting = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const note = h('p', { class: `banner${first.bossName || first.mode === 'dojo' || first.mode === 'rush' ? ' high' : ''}`, attrs: { role: 'status' } });
    const count = h('p', { class: 'count', attrs: { 'aria-hidden': true } });
    const readout = h('p', { class: 'readout', attrs: { 'aria-live': 'off' } }, 'Your timing shows here');
    const dojo = round.mode === 'dojo';

    const say = (text: string, ms: number): void => {
      note.textContent = text;
      note.classList.remove('go');
      void note.offsetWidth;
      note.classList.add('go');
      note.style.animationDuration = `${ms}ms`;
    };
    const opening = (): string => {
      if (round.mode === 'daily') return `${round.title}. Try ${3 - triesLeft(app.save, round.day!)} of 3`;
      if (round.bossName) return round.bossName;
      if (round.stage) return stage(round.stage).name;
      return round.title;
    };

    const onEvent = (e: SimEvent): void => {
      if (dojo && e.type === 'resolve') {
        const ms = Math.round(e.delta);
        readout.textContent = e.outcome === 'miss' ? 'Missed it' : e.outcome === 'dodged' ? 'Dodged' : ms === 0 ? 'Perfect, 0 ms' : `${e.outcome === 'perfect' ? 'Perfect' : e.outcome === 'good' ? 'Good' : 'Late'}, ${Math.abs(ms)} ms ${ms < 0 ? 'early' : 'late'}`;
        readout.dataset['grade'] = e.outcome;
      } else if (dojo && e.type === 'whiff') {
        readout.textContent = e.baited ? 'That was the fake' : e.early ? 'Much too early' : 'Nothing there';
        readout.dataset['grade'] = 'miss';
      }
    };

    const begin = (): void => {
      config = simConfig(app, round, carry?.hp ?? FULL_HP);
      const g = app.save.ghost;
      const best = round.day ? app.save.daily[round.day]?.best : null;
      const session: Session = {
        config: { ...config, pattern: round.pattern() },
        theme: round.theme, title: round.title, bossName: round.bossName ?? null, showScore: !dojo, onEvent, onEnd,
        ...(round.rate ? { rate: round.rate } : {}),
        ...(g && best && g.day === round.day ? { ghost: { pattern: round.pattern(), presses: g.presses, offsetMs: g.offsetMs } } : {}),
      };
      runner.start(session);
      say(opening(), 1700);
    };

    const onEnd = (sim: Sim, moments: Moment[]): void => {
      if (round.rush && sim.tally.survived && round.rush.i < 3) {
        carry = {
          hp: Math.min(FULL_HP, sim.tally.hp + HEART_UNITS),
          tally: carry ? sum(carry.tally, sim.tally) : { ...sim.tally },
          score: (carry?.score ?? 0) + sim.score().total / 4,
        };
        round = rushRound(round.rush.i + 1, round.rush.seed);
        begin();
        return;
      }
      const out = conclude(app, round, sim, moments, config, carry);
      app.replace(resultsView(out));
    };

    const restart = (): void => {
      if (first.mode === 'daily') {
        if (triesLeft(app.save, first.day!) <= 0) return;
        app.update(beginDaily(app.save, first.day!));
      }
      round = first;
      carry = null;
      app.closeOverlay();
      runner.stop();
      begin();
    };

    const pause = (): void => {
      if (counting) {
        if (timer) clearTimeout(timer);
        counting = false;
        count.textContent = '';
      }
      if (!runner.isPaused) {
        if (!runner.active) return;
        runner.pause();
      }
      if (app.current !== 'pause') app.overlay(pauseView(resume, restart, first));
    };
    /** A short count so you are never dropped straight into a swing. */
    const resume = (): void => {
      app.closeOverlay();
      counting = true;
      let n = 3;
      const step = (): void => {
        if (n === 0) {
          counting = false;
          count.textContent = '';
          runner.resume();
          return;
        }
        count.textContent = String(n--);
        app.audio.ui();
        timer = setTimeout(step, 420);
      };
      step();
    };

    const speeds = dojo ? h('div', { class: 'seg', attrs: { role: 'group', 'aria-label': 'Speed' } }) : null;
    const paintSpeeds = (): void => {
      speeds?.replaceChildren(...SPEEDS.map((v) => {
        const b = button(`${Math.round(v * 100)}%`, () => {
          round = { ...round, rate: v };
          runner.setRate(v);
          paintSpeeds();
        }, { kind: 'small', id: `speed-${v * 100}` });
        b.setAttribute('aria-pressed', String(v === (round.rate ?? 1)));
        b.tabIndex = -1;
        return b;
      }));
    };
    paintSpeeds();

    const el = h('main', { class: 'play', attrs: { 'aria-label': round.title } },
      h('div', { class: 'play-corner' },
        button('?', () => {
          pause();
          app.help();
        }, { kind: 'icon', id: 'help', label: 'Help' }),
        button(h('span', { class: 'bars', attrs: { 'aria-hidden': true } }), pause, { kind: 'icon', id: 'pause', label: 'Pause' })),
      note, count,
      dojo ? h('div', { class: 'dojo-bar' }, readout, speeds, button('Leave', () => app.back(), { kind: 'small', id: 'leave' })) : null);
    el.querySelectorAll('button').forEach((b) => (b.tabIndex = -1));

    return {
      name: 'play', el,
      enter() {
        (document.activeElement as HTMLElement | null)?.blur?.();
        app.playing = {
          live: () => !counting && !runner.isPaused && app.current === 'play',
          press: (a, s) => runner.press(a, s),
          pause,
        };
        begin();
      },
      leave() {
        if (timer) clearTimeout(timer);
        app.playing = null;
        runner.stop();
      },
      back: () => (dojo ? app.pop() : pause()),
    };
  };
}

export function pauseView(resume: () => void, restart: (() => void) | null, round: Round): ViewFactory {
  return (app) => {
    const left = round.mode === 'daily' && round.day ? triesLeft(app.save, round.day) : null;
    const go = button('Resume', resume, { kind: 'main', id: 'resume' });
    go.dataset['first'] = '';
    const again = left === null ? 'Restart' : `Restart, ${left} ${left === 1 ? 'try' : 'tries'} left`;
    return {
      name: 'pause',
      el: h('div', { class: 'veil', attrs: { role: 'dialog', 'aria-label': 'Paused' } },
        h('div', { class: 'card' },
          h('div', { class: 'card-top' }, h('h2', {}, 'Paused'), helpButton(app)),
          left !== null ? h('p', { class: 'faint' }, 'Leaving ends this try.') : null,
          h('div', { class: 'stack' }, go,
            restart ? button(left === 0 ? 'No tries left to restart' : again, restart, { id: 'restart', disabled: left === 0 }) : null,
            button('Menu', () => app.home(), { id: 'menu' })))),
      back: resume,
    };
  };
}

export function noCanvas(app: App): View {
  return {
    name: 'error',
    el: h('main', { class: 'page' }, h('div', { class: 'body narrow' }, h('h1', {}, 'This browser cannot draw the game'),
      h('p', {}, 'Parry needs a browser with canvas support. A recent Chrome, Firefox, Safari or Edge will work.'),
      button('Back', () => app.back(), { id: 'back' }))),
  };
}

export const medalTier = (m: Run['medal']): number => MEDAL_ORDER.indexOf(m);
