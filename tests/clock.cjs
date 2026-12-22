// Measures how many real minutes a full game day takes (target: 15).
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 1280, height: 760 } }); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Clock Test');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1500);
  const m0 = await page.evaluate(() => window.__rm.game.state.calendar.minutes); const t0 = Date.now();
  await sleep(15000);
  const m1 = await page.evaluate(() => window.__rm.game.state.calendar.minutes); const secs = (Date.now() - t0) / 1000;
  const perDay = 1440 / ((m1 - m0) / secs) / 60;
  console.log(`game minutes in ${secs.toFixed(1)} real s: ${m1 - m0} -> one day ≈ ${perDay.toFixed(1)} real min`, perDay > 13.5 && perDay < 16.5 ? 'CLOCK PASS' : 'CLOCK FAIL', 'errors', errs);
  await b.close();
})();
