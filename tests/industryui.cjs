// Phase 3 in the browser: worker scan, Industry screen (rank, leaderboards, charts, profile, search, inbox, business), save/reload keeps industry state.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || /worker/i.test(m.text())) errors.push(m.text()); });
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Industry Tester');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)');
  const ev = (f, a) => page.evaluate(f, a);
  let t0 = Date.now();
  await page.waitForFunction(() => window.__rm && window.__rm.ind.scanResult(), null, { timeout: 120000 });
  console.log('worker scan done in', Date.now() - t0, 'ms; fps-check frames:', await ev(() => window.__rm.R.frames || 'n/a'));
  await page.keyboard.press('KeyK'); await page.waitForSelector('#ind'); await sleep(300);
  console.log('me:', (await page.textContent('.statcard.big')).replace(/\s+/g, ' ').trim().slice(0, 120));
  await page.screenshot({ path: OUT + '/50-ind-me.png' });
  await page.click('[data-action="tab"][data-v="rank"]'); await sleep(300);
  console.log('world #1-3:', await ev(() => [...document.querySelectorAll('.rankrow .alink')].slice(0, 3).map((a) => a.textContent)));
  await page.fill('#iJump', '299990'); await page.click('[data-action="jump"]'); await sleep(300);
  console.log('page at 299990:', await ev(() => [...document.querySelectorAll('.rankrow .rk')].slice(0, 2).map((a) => a.textContent)), await page.textContent('.pager span'));
  await page.screenshot({ path: OUT + '/51-ind-rank.png' });
  for (const b of ['rappers', 'genre:psychedelic', 'level', 'goat_rap', 'wealth', 'genre:country']) {
    await page.selectOption('#iBoard', b); await sleep(250);
    console.log(b, '→', await ev(() => [...document.querySelectorAll('.rankrow')].slice(0, 3).map((r) => r.querySelector('.alink').textContent + ' ' + r.querySelector('.rv b').textContent).join(' | ')));
  }
  await page.click('.rankrow .alink >> nth=0'); await sleep(300);
  console.log('profile:', (await page.textContent('.profhead')).replace(/\s+/g, ' ').trim().slice(0, 200));
  await page.screenshot({ path: OUT + '/52-ind-profile.png' });
  await page.click('[data-action="follow"]'); await sleep(200);
  console.log('followed:', await ev(() => window.__rm.game.state.industry.followed.length));
  // Advance two weeks so charts/news exist.
  await page.click('[data-action="close"]');
  await ev(() => { const { game, cal } = window.__rm; game.simming = true; cal.advance(14 * 1440); game.simming = false; });
  await page.keyboard.press('KeyK'); await page.waitForSelector('#ind');
  await page.click('[data-action="tab"][data-v="charts"]'); await sleep(300);
  console.log('global chart top 3:', await ev(() => [...document.querySelectorAll('.rankrow')].slice(0, 3).map((r) => r.querySelector('.grow').textContent.replace(/\s+/g, ' ').trim()).join(' || ')));
  await page.click('[data-action="chart"][data-v="country"]'); await sleep(200);
  console.log('country rows:', await ev(() => document.querySelectorAll('.rankrow').length));
  await page.screenshot({ path: OUT + '/53-ind-charts.png' });
  await page.click('[data-action="tab"][data-v="news"]'); await sleep(200);
  console.log('news items:', await ev(() => document.querySelectorAll('.item').length));
  await page.click('[data-action="tab"][data-v="search"]'); await page.fill('#iQ', 'Late Night'); await page.click('[data-action="search"]'); await sleep(300);
  console.log('search:', await ev(() => [...document.querySelectorAll('.rankrow .alink')].map((a) => a.textContent).join(', ')));
  await page.click('[data-action="tab"][data-v="biz"]'); await sleep(200);
  await page.click('[data-action="hire"][data-id="cousin"]'); await sleep(200);
  console.log('agent:', await ev(() => window.__rm.game.state.agent && window.__rm.game.state.agent.id));
  await page.screenshot({ path: OUT + '/54-ind-biz.png' });
  // Save, reload, continue: industry state survives.
  const before = await ev(() => ({ news: window.__rm.game.state.industry.news.length, me: window.__rm.game.state.industry.me.length, agent: window.__rm.game.state.agent?.id }));
  await ev(() => window.__rm.saveNow('test')); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)');
  const after = await ev(() => ({ news: window.__rm.game.state.industry.news.length, me: window.__rm.game.state.industry.me.length, agent: window.__rm.game.state.agent?.id }));
  console.log('persist', JSON.stringify(before), JSON.stringify(after), JSON.stringify(before) === JSON.stringify(after) ? 'OK' : 'MISMATCH');
  console.log('errors', errors.slice(0, 10));
  await browser.close();
})();
