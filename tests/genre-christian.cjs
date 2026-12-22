const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/index.html?nointro'); await page.waitForSelector('#title:not(.hidden)'); await page.waitForTimeout(400);
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Meme Lord');
  await page.selectOption('#f_genre', 'christian'); await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await page.waitForTimeout(500);
  const g = await page.evaluate(() => __rm.game.state.player.genre);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const menu = await page.textContent('#panelCard');
  console.log('genre saved:', g, '| menu shows Christian Rap:', menu.includes('Christian Rap'), '| errors:', errors);
  await b.close();
})();
