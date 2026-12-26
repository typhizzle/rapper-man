// Intro record step, home-studio path: buy gear from the popup, gear appears, marker goes to the desk, recording at home finishes the step.
const { chromium } = require('playwright'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://localhost:8765/'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Gear'); await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1200);
  await page.evaluate(() => document.querySelectorAll('#panelCard [data-action="close"]').forEach((e) => e.click())); await sleep(300);
  await page.evaluate(async () => { const P = await import('/src/music/producers.js'); const s = window.__rm.game.state; s.intro.step = 1; s.intro.at = 'write'; const fb = P.freeBeats(0, 'trap')[0]; window.__rm.music.ownBeat(fb); const m = window.__rm.music, x = m.newSong('Home One', 'trap'); x.beatId = fb.id; x.sections[0].bars = Array(16).fill('I came up from the bottom with a dream and a plan tonight'); });
  await sleep(1500);
  ok(/Where will you record/.test(await page.textContent('#panelCard').catch(() => '')), 'choice popup shows');
  const cash0 = await page.evaluate(() => window.__rm.game.state.finances.cash);
  console.log('   ', await page.evaluate(() => 1));
  await page.click('#panelCard [data-action="ipick"][data-v="gear"]'); await sleep(900);
  const r = await page.evaluate(() => ({ gear: window.__rm.music.hasGear(), cash: window.__rm.game.state.finances.cash, card: document.getElementById('introCard').textContent, desk: window.__rm.R.interior.points.find((q) => q.kind === 'homestudio').label }));
  ok(r.gear && cash0 - r.cash === 450, `bought gear for $450 (${cash0} → ${r.cash})`);
  ok(/Home recording setup/.test(r.desk), 'gear is on the desk');
  ok(/home studio is on your desk/.test(r.card) && /\d+ m|here/.test(r.card), 'tip points at the desk');
  await page.screenshot({ path: '/tmp/claude-0/s/276319733315/scratchpad/intro-gear.png' });
  await page.evaluate(() => { const d = window.__rm.R.interior.points.find((q) => q.kind === 'homestudio'); window.__rm.R.player.place(d.x, 0, d.z, 0); }); await sleep(400);
  await page.keyboard.press('KeyE'); await sleep(600);
  const x = await page.evaluate(() => window.__rm.game.state.music.songs[0].id);
  ok(!(await page.$(`#panelCard [data-action="open"][data-id="${x}"]`)) && !!(await page.$('#panelCard [data-action="record"]')), 'the desk opens your song straight to recording');
  if (await page.$('#panelCard [data-action="freebeat"]')) { await page.click('#panelCard [data-action="freebeat"]'); await sleep(400); }
  console.log('   why:', await page.evaluate(() => (document.querySelector('#panelCard [data-action="record"] + .muted') || {}).textContent));
  const recBtn = await page.$('#panelCard [data-action="record"]'); ok(!!recBtn && !(await recBtn.isDisabled()), 'Record here works at the home desk');
  if (recBtn && !(await recBtn.isDisabled())) await recBtn.click(); await sleep(1500);
  ok(await page.evaluate(() => window.__rm.game.state.intro.step) === 3, 'recording at home finishes the record step');
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? `INTRO-GEAR FAIL (${fails})` : 'INTRO-GEAR DONE');
})();
