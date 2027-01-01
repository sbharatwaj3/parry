// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { app, at, boot, click, fight, find, key, stored, text, veteran, wait } from './harness';

const done = (): boolean => at() === 'results';

describe('the lesson', () => {
  it('teaches all four steps and leads into the first duel', () => {
    boot();
    click('play');
    const seen = new Set<string>();
    // Follow each lesson's own advice: parry, and strike back when asked.
    let struck = -1;
    fight(() => {
      seen.add(document.querySelector('.lesson h2')?.textContent ?? '');
      const sim = app.runner?.sim;
      const open = sim && (sim.openings.left ?? sim.openings.right);
      if (open && open.attack !== struck && sim.time > open.until - 400) {
        struck = open.attack;
        key(sim.openings.left ? 'ArrowLeft' : 'ArrowRight');
      }
      return find('tutorial-play') !== null;
    });
    for (const t of ['Parry left and right', 'Block low', 'Read a feint', 'Strike back', 'You are ready']) expect(seen).toContain(t);
    expect(stored().tutorialDone).toBe(true);
    click('tutorial-play');
    expect(at()).toBe('play');
  });
  it('never punishes a player who only watches', () => {
    boot();
    click('play');
    wait(60000);
    expect(at()).toBe('tutorial');
    expect(text()).toMatch(/Step 1 of 4/);
  });
});

describe('results', () => {
  it('a flawless daily earns the Mirror, is saved, and survives a reload', () => {
    boot(veteran());
    click('daily', 'begin');
    fight(done);
    wait(1500);
    const best = stored().daily['2026-12-31']!.best!;
    expect(best.medal).toBe('mirror');
    expect(best.combo).toBeGreaterThanOrEqual(50);
    expect(text()).toContain('Mirror');
    expect(document.querySelector('.score')!.textContent).toBe(best.score.toLocaleString('en-US'));
    boot(null);
    expect(app.save.daily['2026-12-31']!.best).toEqual(best);
    expect(text()).toMatch(/2 tries left/);
    click('daily');
    expect(text()).toContain('Streak 1');
  });
  it('standing still loses, offers another go, and shows no replay of nothing', () => {
    boot(veteran());
    click('daily', 'begin');
    fight(done, () => null);
    expect(text()).toMatch(/You fell at/);
    expect(text()).toMatch(/The Jackal got you 4 times\. .*stay on that side/);
    expect(document.querySelector('.replay')).toBeNull();
    expect(find('again')!.textContent).toBe('Play again, 2 left');
    click('again');
    expect(at()).toBe('play');
    key('Escape');
    click('menu');
    expect(at()).toBe('title');
  });
  it('after the third try it offers practice instead', () => {
    boot(veteran({ daily: { '2026-12-31': { tries: 2, best: null } } }));
    click('daily', 'begin');
    fight(done, () => null);
    expect(find('again')!.textContent).toBe('Practise this duel');
    click('again');
    expect(at()).toBe('play');
    expect(stored().daily['2026-12-31']!.tries).toBe(3);
  });
  it.each([['Menu', 'menu', 'title'], ['Back', 'back', 'campaign'], ['Next', 'next', 'play'], ['Play again', 'again', 'play']])('from a cleared stage, %s works', (_, id, to) => {
    boot(veteran());
    click('campaign', 'stage-1');
    fight(done);
    expect(stored().campaign[1]!.medal).toBe('gold');
    click(id);
    expect(at()).toBe(to);
  });
  it('a failed stage stays closed and says so', () => {
    boot(veteran());
    click('campaign', 'stage-1');
    fight(done, () => null);
    expect(text()).toMatch(/Stage not cleared/);
    expect(find('next')).toBeNull();
    click('back');
    expect(find('stage-2')!.disabled).toBe(true);
  });
  it('a failed stage can be tried slower, for bronze and the next stage', () => {
    boot(veteran());
    click('campaign', 'stage-1');
    fight(done, () => null);
    click('slower');
    expect(at()).toBe('play');
    fight(done);
    expect(stored().campaign[1]!.medal).toBe('bronze');
    expect(find('next')).not.toBeNull();
  });
  it('a boss can be broken', () => {
    boot(veteran({ campaign: { 4: { medal: 'gold', score: 9000 } } }));
    click('campaign', 'stage-5');
    fight(done);
    expect(stored().campaign[5]).toBeDefined();
  });
  it('boss rush runs through all four', () => {
    boot(veteran());
    click('rush', 'begin');
    fight(done, undefined, 500000);
    expect(text()).toMatch(/All four broken/);
    expect(stored().rush.bosses).toBe(4);
  });
  it('Endless records how long you stood', () => {
    boot(veteran());
    click('endless', 'begin');
    fight(done, (id) => (id < 15 ? 0 : null));
    expect(text()).toMatch(/You stood for/);
    expect(stored().endless.bestMs).toBeGreaterThan(5000);
  });
  it('a past day earns a medal but no streak', () => {
    boot(veteran());
    click('archive', 'day-2026-12-20');
    fight(done);
    expect(stored().archive['2026-12-20']!.medal).toBe('mirror');
    expect(stored().daily).toEqual({});
    click('back');
    expect(at()).toBe('archive');
    expect(find('day-2026-12-20')!.querySelector('.medal-mirror')).not.toBeNull();
  });
  it('the dojo shows your timing, changes speed, and leaves cleanly', () => {
    boot(veteran());
    click('dojo', 'foe-slasher');
    fight(() => /Perfect|Good/.test(document.querySelector('.readout')!.textContent));
    click('speed-40');
    expect(find('speed-40')!.getAttribute('aria-pressed')).toBe('true');
    click('leave');
    expect(at()).toBe('dojo');
    expect(stored().history).toEqual([]);
  });
});

describe('sharing', () => {
  const finish = (): void => {
    boot(veteran());
    click('campaign', 'stage-1');
    fight(done);
  };
  it('copies a line with no spoilers', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    finish();
    click('share');
    await Promise.resolve();
    await Promise.resolve();
    expect(writeText.mock.calls[0]![0]).toMatch(/^Parry Stage 1: Gold [\d,]+, combo \d+$/);
    expect(text()).toContain('Copied');
  });
  it('shows the line to copy by hand when the clipboard is blocked', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
    finish();
    click('share');
    await Promise.resolve();
    expect(at()).toBe('copy');
    expect(document.querySelector<HTMLInputElement>('.copybox')!.value).toMatch(/^Parry Stage 1/);
    click('done');
    expect(at()).toBe('results');
  });
});

describe('two players', () => {
  it('ends with a winner, a rematch and a way out', () => {
    boot(veteran());
    click('versus', 'begin');
    expect(at()).toBe('versus-play');
    for (let i = 0; i < 700 && !find('again'); i++) {
      if (i % 12 === 0) key('KeyW');
      wait(100);
    }
    expect(text()).toMatch(/Left wins/i);
    click('again');
    expect(at()).toBe('versus-play');
    key('Escape');
    expect(at()).toBe('pause');
    click('menu');
    expect(at()).toBe('title');
  });
});
