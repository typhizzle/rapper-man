// Phone concerts play Piano Tiles style (tap the column); Settings has the minigame toggle and voice controls.
const { chromium, devices } = require('playwright');
const OUT = '/tmp/claude-0/s/276319733315/scratchpad/tour/tiles';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await b.newContext(devices['iPhone 13'])).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/index.html?nointro'); await page.waitForSelector('#title:not(.hidden)'); await sleep(800);
  await page.evaluate(() => [...document.querySelectorAll('#title button')].find((x) => /New career/.test(x.textContent)).click()); await sleep(1500);
  await page.fill('#f_artistName', 'Tile Guy'); await page.tap('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1000);
  // Settings
  await page.evaluate(() => window.__rm.open.menu('settings')); await sleep(500);
  await page.screenshot({ path: OUT + '/settings.png', fullPage: false });
  const st = await page.evaluate(() => ({ game: document.querySelector('[data-action="rGame"]')?.textContent, voices: document.querySelectorAll('[data-action="vVoice"]').length }));
  ok(st.game === 'On' && st.voices === 4, 'settings: minigame On by default, 4 voices ' + JSON.stringify(st));
  await page.tap('[data-action="vVoice"][data-v="glassy"]'); await sleep(200);
  await page.tap('[data-action="vGender"][data-v="female"]'); await sleep(200);
  await page.tap('[data-action="vRate"][data-v="1.2"]'); await sleep(200);
  const pv = await page.evaluate(() => { const p = window.__rm.game.state.player; return [p.voice, p.voiceGender, p.voiceRate]; });
  ok(pv[0] === 'glassy' && pv[1] === 'female' && pv[2] === 1.2, 'voice changed from settings ' + JSON.stringify(pv));
  await page.tap('[data-action="rGame"]'); await sleep(200);
  ok(await page.evaluate(() => window.__rm.game.state.settings.rhythmGame === false), 'minigame can be turned off');
  await page.tap('[data-action="rGame"]'); await sleep(200);
  ok(await page.evaluate(() => window.__rm.game.state.settings.rhythmGame !== false), 'and back on');
  await page.evaluate(() => document.querySelector('#panel [data-action="close"]')?.click()); await sleep(300);
  // Piano Tiles stage: tap each tile's column right on its beat
  await page.evaluate(async () => {
    const { runStage } = await import('/src/ui/rhythm.js');
    window.__res = null;
    runStage({ song: { id: 'tt', sections: [{ bars: ['Tiles falling down, I tap on the beat', 'Every column lit like the lights on my street'] }] }, beat: { seed: 7, genre: 'trap', bpm: 140, mood: 'hype' }, tiles: true, difficulty: 'easy', seconds: 12, title: 'Tile test', venue: 'Test', onDone: (r) => { window.__res = r; } });
  });
  await sleep(1500);
  ok(await page.evaluate(() => document.getElementById('stage').classList.contains('tiles') && !document.getElementById('stPads')), 'phone stage uses tiles, no round pads');
  // schedule a tap on every note, in its column
  await page.evaluate(() => {
    const { A, now } = window.__stage, cv = document.getElementById('stCanvas'), r = cv.getBoundingClientRect();
    for (const nt of A.notes) { const ms = (nt.t - now()) * 1000; if (ms < 0) continue; setTimeout(() => { cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + (A.hw ? A.hw.cx - A.hw.w / 2 + A.hw.w * (nt.lane + 0.5) / 4 : r.width * (nt.lane + 0.5) / 4), clientY: r.top + r.height * 0.8, pointerType: 'touch' })); }, ms); }
  });
  await sleep(6000); await page.screenshot({ path: OUT + '/tiles.png' });
  await page.waitForFunction(() => document.getElementById('stDone'), null, { timeout: 60000 });
  const res = await page.evaluate(() => { document.getElementById('stDone').click(); return window.__res; });
  console.log('result:', JSON.stringify(res));
  ok(res && res.hits >= res.notes * 0.8 && ['Perfect', 'Great', 'Good'].includes(res.grade), 'tapping columns on the beat hits the tiles');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  console.log(fail ? `TILES FAIL (${fail})` : 'TILES DONE'); await b.close();
})();
