// Frame cost and input delay in a real browser. node e2e/perf.cjs <url> <WxH> [cpu slowdown] [dpr]
const { chromium } = require('playwright');
const { autoplay } = require('./bot.cjs');
const [url, size, slow = '1', dpr = '1'] = process.argv.slice(2);
(async () => {
  const [w, h] = size.split('x').map(Number);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(dpr) });
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.stack));
  await p.goto(url);
  await p.waitForFunction(() => window.parry);
  await p.evaluate(() => {
    const { parry } = window;
    const s = structuredClone(parry.save);
    s.tutorialDone = true;
    parry.update(s);
    parry.home();
    // Time spent inside the game's own frame work, and from key event to judged press.
    window.cost = [];
    window.lag = [];
    const r = parry.runner;
    const update = r.update.bind(r);
    r.update = (now, dt) => {
      const t = performance.now();
      update(now, dt);
      window.cost.push(performance.now() - t);
    };
    const press = r.press.bind(r);
    r.press = (a, stamp) => {
      press(a, stamp);
      window.lag.push(performance.now() - stamp);
    };
  });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
  await p.click('[data-id="endless"]');
  await p.click('[data-id="begin"]');
  await p.evaluate(() => {
    // Start in the busiest part of Endless, where most is on screen.
    window.parry.runner.sim.pattern.opt.from = 1.1;
    window.cost.length = 0;
  });
  await p.evaluate(autoplay, {});
  await p.waitForTimeout(12000);
  const out = await p.evaluate(() => {
    const q = (l, u) => [...l].sort((a, c) => a - c)[Math.floor(l.length * u)]?.toFixed(2);
    const gaps = window.parry.runner.frames.slice(-500);
    return `frames ${window.cost.length}, work ms median ${q(window.cost, 0.5)} p95 ${q(window.cost, 0.95)} max ${q(window.cost, 0.999)}, gap ms median ${q(gaps, 0.5)} p95 ${q(gaps, 0.95)}, key to judged ms median ${q(window.lag, 0.5)} p95 ${q(window.lag, 0.95)} (${window.lag.length} presses), combo ${window.parry.runner.sim.tally.bestCombo}, misses ${window.parry.runner.sim.tally.miss}`;
  });
  console.log(`${size} cpu/${slow} dpr${dpr}: ${out}`);
  await b.close();
})();
