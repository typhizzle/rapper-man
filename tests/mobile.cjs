const { chromium, devices } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/index.html?nointro'); await page.waitForSelector('#title:not(.hidden)'); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/20-m-title.png' });
  await page.tap('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Phone Kid'); await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + '/21-m-creator.png' });
  await page.tap('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await page.waitForTimeout(800);
  await page.evaluate(() => { const e = __rm.R.interior.points.find((p) => p.kind === 'exit'); __rm.R.player.place(e.x, 0, e.z, Math.PI); });
  await page.waitForTimeout(200); await page.tap('#tbtns [data-act="interact"]'); await page.waitForTimeout(1500);
  // drive the virtual stick: touch-drag on the left side
  const cdp = await ctx.newCDPSession(page);
  const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await tp('touchStart', 80, 600); for (let i = 0; i < 10; i++) await tp('touchMove', 80, 600 - i * 6); await page.waitForTimeout(2000); await tp('touchEnd');
  const st = await page.evaluate(() => ({ loc: __rm.game.state.player.location, walked: __rm.game.state.stats.metersWalked, touch: document.body.classList.contains('touch') }));
  console.log(JSON.stringify(st));
  await page.screenshot({ path: OUT + '/22-m-city.png' });
  console.log('errors', errors);
  await b.close();
})();
