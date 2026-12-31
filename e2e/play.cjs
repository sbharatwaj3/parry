// Plays one path in a real browser on a simulated clock.
// node e2e/play.cjs <url> <outdir> <WxH> <tutorial|daily|miss|endless|stage|boss|rush|archive|dojo|versus> [n]
const { chromium } = require('playwright');
const { autoplay } = require('./bot.cjs');
const { install } = require('./clock.cjs');
const [url, out, size, path, arg] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const touch = w < 700 || h < 500;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  p.setDefaultTimeout(8000);
  let errors = 0;
  p.on('pageerror', (e) => (errors++, console.log('PAGE ERROR', e.stack)));
  await p.addInitScript(install, new Date('2026-12-31T12:00:00').getTime());
  if (path !== 'tutorial') {
    await p.addInitScript(() => {
      if (!localStorage.getItem('parry-save')) localStorage.setItem('parry-save', JSON.stringify({ version: 2, profile: { name: 'Tester' }, settings: {}, days: {} }));
    });
  }
  await p.goto(url);
  await p.waitForFunction(() => document.fonts.status === 'loaded' && document.fonts.size > 0);
  for (let i = 0; i < 40 && !(await p.evaluate(() => Boolean(window.parry))); i++) await p.waitForTimeout(50);
  const run = (ms) => p.evaluate((x) => window.stepBy(x), ms);
  // Same game, no drawing: covers a long stretch quickly.
  const skip = async (ms) => {
    await p.evaluate(() => { const s = window.parry.runner; s.keep ??= s.draw; s.draw = () => undefined; });
    await run(ms);
    await p.evaluate(() => { const s = window.parry.runner; s.draw = s.keep; });
  };
  const until = async (sel, max) => {
    for (let i = 0; i < max && !(await p.$(sel)); i++) await skip(1000);
    if (!(await p.$(sel))) throw new Error(`${path}: never reached ${sel}`);
  };
  const shot = (n) => p.screenshot({ path: `${out}/${size}-${path}${arg ?? ''}-${n}.png` });
  const click = (id) => p.click(`[data-id="${id}"]`);
  await run(500);
  await p.evaluate(() => { const a = window.parry; if (localStorage.getItem('parry-save')) { const c = { ...a.save.campaign }; for (let i = 1; i < 20; i++) c[i] = { medal: 'none', score: 1 }; a.update({ ...a.save, tutorialDone: true, campaign: c }); } });
  if (path === 'tutorial') {
    await click('play');
    await run(2400);
    await shot('a');
    await p.evaluate(autoplay, {});
    await until('[data-id=tutorial-play]', 90);
    await run(200);
    await shot('end');
  } else if (path === 'versus') {
    await click('versus');
    await click('begin');
    for (let i = 0; i < 4; i++) {
      await p.keyboard.press('KeyW');
      await run(600);
      if (i === 1) { await p.keyboard.press('ArrowLeft'); await run(60); await shot('parry'); }
      await run(900);
    }
    await shot('a');
    for (let i = 0; i < 3; i++) { await p.keyboard.press('KeyS'); await run(1500); }
    await run(900);
    await shot('end');
  } else {
    const menu = { daily: 'play', miss: 'daily', endless: 'endless', stage: 'campaign', boss: 'campaign', rush: 'rush', archive: 'archive', dojo: 'dojo' }[path];
    await click(menu);
    if (menu !== 'play') await click({ miss: 'begin', endless: 'begin', rush: 'begin', stage: `stage-${arg}`, boss: `stage-${arg}`, archive: 'day-2026-12-13', dojo: `foe-${arg}` }[path]);
    await run(700);
    await shot('start');
    if (path !== 'miss') await p.evaluate(autoplay, { skill: path === 'daily' ? 0.985 : path === 'endless' ? 0.95 : 1 });
    if (path === 'dojo') {
      await skip(9000);
      await run(300);
      await shot('mid');
      await click('leave');
      if (!(await p.$('.page-dojo'))) throw new Error('dojo: Leave did not go back');
    } else {
      if (path !== 'miss') { await skip(14000); await run(700); await shot('mid'); }
      await until('.page-results', 400);
      await run(2500);
      await p.waitForTimeout(700);
      await shot('results');
      console.log(path, arg ?? '', (await p.textContent('.label')).trim(), '|', (await p.textContent('.lead')).trim(), '|', await p.textContent('.score'), await p.evaluate(() => JSON.stringify(window.parry.save.totals)));
    }
  }
  await b.close();
  if (errors) process.exit(1);
  console.log('ok', path, arg ?? '', size);
})().catch((e) => { console.error(e.message); process.exit(1); });
