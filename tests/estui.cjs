// Browser: Established Rapper Mode from the title, voice choice in the creator, rapper-producer tags.
const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-slot="1"][data-do="new"]');
  // Locked: New career goes straight to the creator.
  await page.click('[data-slot="1"][data-do="new"]'); await sleep(400);
  ok(await page.isVisible('#f_artistName'), 'locked: New career opens the creator directly');
  // Voice choice
  const voices = await page.$$eval('#cfields button[data-k="voice"]', (b) => b.map((x) => x.textContent));
  ok(voices.length === 4, `voice options: ${voices.join(', ')}`);
  await page.click('#cfields button[data-k="voice"][data-v="glassy"]'); await page.click('#cfields button[data-k="voiceRate"][data-v="1.2"]');
  // with no AI voice in this browser, the preview button is replaced by a note
  const pre = await ev(() => ({ btn: !!document.querySelector('#cfields button[data-preview]'), note: [...document.querySelectorAll('#cfields .hint')].some((h) => /can.t be previewed/.test(h.textContent)) }));
  ok(pre.btn || pre.note, 'voice preview button, or a note when the voice is unavailable: ' + JSON.stringify(pre));
  await page.fill('#f_artistName', 'Voice Test'); await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
  const pv = await ev(() => ({ v: window.__rm.game.state.player.voice, r: window.__rm.game.state.player.voiceRate }));
  ok(pv.v === 'glassy' && pv.r === 1.2, `voice saved: ${JSON.stringify(pv)}`);
  // Unlock and start an established career in slot 2.
  await ev(() => { localStorage.setItem('rapperman.establishedUnlocked', '1'); window.__rm.saveNow('t'); });
  await page.reload(); await page.waitForSelector('[data-slot="2"][data-do="new"]');
  await page.click('[data-slot="2"][data-do="new"]'); await sleep(400);
  const opts = await page.$$eval('.estopt b', (b) => b.map((x) => x.textContent));
  ok(opts.join('|') === 'Standard|Well-Known|Famous|Great|All-Timer', `choice panel: ${opts.join(', ')}`);
  await page.screenshot({ path: OUT + '/e1-choice.png' });
  await page.click('.estopt[data-id="famous"]'); await sleep(400);
  await page.fill('#f_artistName', 'Big Vet'); await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(2500);
  const st = await ev(() => { const s = window.__rm.game.state; return { tier: window.__rm.ind.playerRanks().tier, lvl: s.career.level, rels: s.music.releases.length, cash: Math.round(s.finances.cash), deal: s.deal && s.deal.label, home: s.home.type, cars: s.garage.cars.length, loc: s.player.location }; });
  ok(st.tier === 'Famous' && st.lvl >= 78 && st.rels > 10 && st.deal && st.home === 'penthouse' && st.cars === 2, `established Famous start: ${JSON.stringify(st)}`);
  await page.screenshot({ path: OUT + '/e2-home.png' });
  // Music app career + producers
  await page.keyboard.press('KeyN'); await sleep(700);
  await page.screenshot({ path: OUT + '/e3-music.png' });
  const tabs = await page.$$eval('#panelCard [data-action="tab"]', (b) => b.map((x) => x.dataset.v));
  if (tabs.includes('beats')) { await page.click('#panelCard [data-action="tab"][data-v="beats"]'); await sleep(500); }
  const tags = await page.$$eval('#panelCard .chip', (c) => c.filter((x) => x.textContent === 'Rapper-producer').length);
  ok(tags >= 6, `rapper-producer tags in the producer list: ${tags}`);
  await page.screenshot({ path: OUT + '/e4-producers.png' });
  // Persistence
  await ev(() => window.__rm.saveNow('t')); await page.reload(); await page.waitForSelector('[data-slot="2"][data-do="continue"]');
  await page.click('[data-slot="2"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1500);
  const st2 = await ev(() => ({ rels: window.__rm.game.state.music.releases.length, est: window.__rm.game.state.career.established }));
  ok(st2.rels === st.rels && st2.est && st2.est.level === 'famous', `reload keeps the established career (${st2.rels} releases)`);
  console.log('errors', errors.slice(0, 8));
  ok(!errors.length, 'no errors');
  console.log(process.exitCode ? 'ESTUI FAIL' : 'ESTUI DONE');
  await browser.close();
})();
