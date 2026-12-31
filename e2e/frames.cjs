// Steps the game with a fake clock and saves a contact sheet of exact frames.
// node e2e/frames.cjs "<url>" out.png WxH "t1,t2,..." [cols]   (times are wall ms)
const { chromium } = require('playwright');
const [url, out, size, list, cols] = process.argv.slice(2);
(async () => {
  const [w, h] = size.split('x').map(Number);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.addInitScript(() => {
    let now = 1000;
    const q = new Map();
    let id = 1;
    performance.now = () => now;
    window.requestAnimationFrame = (f) => (q.set(id, f), id++);
    window.cancelAnimationFrame = (i) => q.delete(i);
    window.stepTo = (t) => {
      while (now < 1000 + t) {
        now += 1000 / 60;
        const fs = [...q.values()];
        q.clear();
        fs.forEach((f) => f(now));
      }
    };
  });
  await p.goto(url);
  await p.waitForTimeout(700);
  const shots = [];
  for (const t of list.split(',').map(Number)) {
    await p.evaluate((x) => window.stepTo(x), t);
    shots.push((await p.screenshot()).toString('base64'));
  }
  const c = Number(cols ?? 3);
  const s = await b.newPage({ viewport: { width: 1500, height: 100 } });
  await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${c},1fr);gap:4px">${shots.map((x) => `<img style="width:100%" src="data:image/png;base64,${x}">`).join('')}`);
  await s.waitForTimeout(200);
  await s.screenshot({ path: out, fullPage: true });
  await b.close();
})();
