import { STAGES, stage } from '../../core/campaign';
import { dayNumber } from '../../core/daily';
import { triesLeft } from '../../core/save';
import { nextGoal } from '../../core/goal';
import { MEDAL_NAME, MEDAL_SCORE } from '../../core/score';
import { clockText, shareDaily, shareOther } from '../../core/share';
import { ReplayView } from '../../game/replay';
import { helpButton, type App, type ViewFactory } from '../app';
import { button, coarse, fmt, h } from '../dom';
import { medalEl } from '../medal';
import { archiveRound, dojoRound, endlessRound, rushRound, stageRound } from '../rounds';
import { playDaily } from './daily';
import { medalTier, playView, type Outcome } from './play';

export function shareText(o: Outcome): string {
  const { round, run, tally } = o;
  if (round.day) return shareDaily(dayNumber(round.day), run.medal, run.score, run.combo);
  if (round.mode === 'endless') return shareOther(`Endless ${clockText(tally.timeMs)}`, 'none', run.score, run.combo);
  if (round.mode === 'rush') return shareOther(`Boss Rush ${o.bosses}/4`, 'none', run.score, run.combo);
  return shareOther(round.title.split(':')[0]!, run.medal, run.score, run.combo);
}

export async function share(app: App, text: string): Promise<void> {
  try {
    if (coarse() && typeof navigator.share === 'function') {
      await navigator.share({ text });
      return;
    }
    await navigator.clipboard.writeText(text);
    app.toast('Copied. Paste it anywhere.');
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return;
    // No clipboard here: show the text ready to copy by hand.
    app.overlay(() => {
      const box = h('input', { class: 'copybox', attrs: { type: 'text', readonly: true, value: text, 'aria-label': 'Result to copy' } });
      return {
        name: 'copy',
        el: h('div', { class: 'veil', attrs: { role: 'dialog', 'aria-label': 'Copy your result' } }, h('div', { class: 'card' }, h('h2', {}, 'Copy your result'), box, button('Done', () => app.closeOverlay(), { id: 'done' }))),
        enter: () => box.select(),
      };
    });
  }
}

export function resultsView(o: Outcome): ViewFactory {
  return (app) => {
    const { round, run, tally, parts } = o;
    const failed = round.mode === 'campaign' && !o.cleared;
    const score = h('p', { class: 'score', attrs: { 'aria-label': `Score ${fmt(run.score)}` } }, '0');
    const noMedals = round.mode === 'endless' || round.mode === 'rush';
    const seal = h('div', { class: 'seal' }, noMedals ? null : medalEl(run.medal, 132), noMedals ? null : h('p', {}, run.medal === 'none' ? 'No medal' : `${MEDAL_NAME[run.medal]}`));
    let view: ReplayView | null = null;
    let raf = 0;
    const canvas = o.replay ? h('canvas', { class: 'replay', attrs: { role: 'img', 'aria-label': 'Slow-motion replay of your best moment' } }) : null;

    const headline = failed
      ? (round.bossName && tally.hp > 0 ? `${round.bossName} still stands` : 'Stage not cleared')
      : round.mode === 'campaign' ? 'Stage cleared'
        : round.mode === 'rush' ? (o.bosses === 4 ? 'All four broken' : `${o.bosses} of 4 bosses broken`)
          : round.mode === 'endless' ? `You stood for ${clockText(tally.timeMs)}`
            : tally.survived ? 'You made it to the end' : `You fell at ${clockText(tally.timeMs)}`;

    const again = (): void => {
      if (round.mode === 'daily') {
        app.pop();
        playDaily(app);
        return;
      }
      const seed = String(app.now().getTime());
      const next = round.mode === 'endless' ? endlessRound(seed) : round.mode === 'rush' ? rushRound(0, seed) : round.mode === 'dojo' ? dojoRound(round.kind ?? 'mixed', round.rate ?? 1, seed) : round;
      app.replace(playView(next));
    };
    // What to chase next. A failed stage is measured in time or posture, everything else in points.
    const sec = (ms: number): number => Math.floor(ms / 1000);
    const whole = failed ? stage(round.stage!).seconds : 0;
    const goal = round.mode === 'dojo' || round.mode === 'rush' ? null
      : round.mode === 'endless' ? (() => {
        const best = app.save.endless.bestMs;
        const short = Math.max(1, Math.ceil((best - tally.timeMs) / 1000));
        return tally.timeMs >= best ? { text: 'Your longest stand yet. Now beat it.', at: 1, close: false } : { text: `${short} ${short === 1 ? 'second' : 'seconds'} short of your longest`, at: tally.timeMs / best, close: short <= 10 };
      })()
        : failed && !round.bossName ? { text: `${whole - sec(tally.timeMs)} seconds from clearing it`, at: sec(tally.timeMs) / whole, close: whole - sec(tally.timeMs) <= 8 }
          : failed ? { text: `${o.bossLeft}% of its posture left`, at: 1 - o.bossLeft / 100, close: o.bossLeft <= 20 }
            : nextGoal(run.score, run.medal, tally, round.mode !== 'campaign');
    const ticks = !failed && !noMedals && run.score < MEDAL_SCORE.gold;
    const chase = goal === null ? null : h('div', { class: `chase${goal.close ? ' close' : ''}` },
      h('p', {}, goal.close ? h('b', {}, 'So close. ') : null, goal.text),
      h('div', { class: 'track', attrs: { 'aria-hidden': true } }, h('i', { style: `width:${Math.round(Math.min(1, ticks ? run.score / MEDAL_SCORE.gold : goal.at) * 100)}%` }),
        ...(ticks ? (['bronze', 'silver', 'gold'] as const).map((m) => h('u', { class: run.score >= MEDAL_SCORE[m] ? 'on' : '', style: `left:${(MEDAL_SCORE[m] / MEDAL_SCORE.gold) * 100}%` })) : [])));
    const buttons: HTMLElement[] = [];
    if (round.mode === 'campaign' && o.cleared && round.stage! < STAGES.length) {
      buttons.push(button(`Next: ${STAGES[round.stage!]!.name}`, () => app.replace(playView(stageRound(round.stage! + 1))), { kind: 'main', id: 'next' }));
    }
    const left = round.mode === 'daily' ? triesLeft(app.save, round.day!) : null;
    const sameDay = round.day === app.today;
    if (left === null) buttons.push(button('Play again', again, { kind: buttons.length ? 'plain' : 'main', id: 'again' }));
    else if (left > 0 && sameDay) buttons.push(button(`Play again, ${left} left`, again, { kind: 'main', id: 'again' }));
    else buttons.push(button('Practise this duel', () => app.replace(playView(archiveRound(round.day!))), { kind: 'main', id: 'again' }));
    if (failed) buttons.push(button('Slower', () => app.replace(playView({ ...stageRound(round.stage!), rate: 0.85 })), { id: 'slower', label: 'Try this stage at 85% speed. Bronze at most' }));
    buttons.push(button('Share', () => void share(app, shareText(o)), { id: 'share' }));
    buttons.push(button('Menu', () => app.home(), { id: 'menu' }));
    buttons[0]!.dataset['first'] = '';

    const fact = (k: string, v: string): HTMLElement => h('div', { class: 'fact' }, h('dd', {}, v), h('dt', {}, k));
    const seen = tally.perfect + tally.good + tally.late + tally.miss + tally.dodged;
    const el = h('main', { class: `page page-results${failed ? ' failed' : ''}`, attrs: { 'aria-label': 'Results' } },
      h('header', { class: 'top' }, button('Back', () => app.back(), { kind: 'small', id: 'back', class: 'back' }), h('h1', {}, round.title), helpButton(app)),
      h('div', { class: 'body' },
        h('div', { class: 'result' },
          h('section', { class: 'result-a' },
            h('p', { class: 'label' }, failed ? (goal?.close ? 'Nearly' : 'The lamps went out') : o.label),
            h('p', { class: 'lead' }, headline),
            score,
            chase,
            o.lesson ? h('p', { class: 'hint' }, o.lesson) : null,
            o.newBest && run.score >= 500 ? h('p', { class: 'newbest' }, 'New best') : null,
            h('dl', { class: 'numbers' }, fact('Perfect parries', `${tally.perfect}/${seen}`), fact('Best combo', String(tally.bestCombo)), fact('Counters', String(tally.counters)), fact('Damage', tally.damage === 0 ? 'None' : hearts(tally.damage))),
            round.mode === 'rush' ? null : h('p', { class: 'parts faint' }, `Parries ${fmt(parts.parries)}, counters ${fmt(parts.counters)}${round.mode === 'endless' ? '' : `, no-damage bonus ${fmt(parts.clean)}`}, time ${fmt(parts.time)}`)),
          h('section', { class: 'result-b' }, noMedals ? null : seal, canvas, canvas ? h('p', { class: 'faint cap' }, 'Your best moment, slowed down') : null)),
        h('div', { class: 'row actions' }, ...buttons)));

    return {
      name: 'results', el,
      enter() {
        app.scenery(round.theme);
        const quick = app.save.settings.reducedMotion;
        const t0 = performance.now();
        const roll = (): void => {
          const u = quick ? 1 : Math.min(1, (performance.now() - t0) / 900);
          score.textContent = fmt(run.score * (1 - (1 - u) ** 3));
          if (u < 1) raf = requestAnimationFrame(roll);
          else if (!noMedals) {
            seal.classList.add('stamp');
            app.audio.medal(medalTier(run.medal));
          }
        };
        roll();
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx && o.replay) {
          view = new ReplayView(canvas, ctx, o.replay, { ...app.sceneOptions(), shake: false });
          view.start();
        }
      },
      leave() {
        cancelAnimationFrame(raf);
        view?.stop();
      },
    };
  };
}

export function hearts(units: number): string {
  const q = units / 4;
  const whole = Math.floor(q);
  const frac = ['', '¼', '½', '¾'][Math.round((q - whole) * 4)] ?? '';
  return `${whole > 0 || !frac ? whole : ''}${frac} ${q > 1 ? 'hearts' : 'heart'}`;
}
