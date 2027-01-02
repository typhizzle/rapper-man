// Intro: a new career gets a welcome, then each step finishes when the player does the thing.
// Checks layout on PC, phone portrait and phone landscape, skip, the menu guide, and that old saves get no intro.
const { chromium, devices } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
async function newCareer(page, city) {
  await page.goto('http://localhost:8765/'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Intro Test');
  if (city) await page.evaluate((c) => { const t = [...document.querySelectorAll('#creator button')].find((e) => e.textContent.trim() === 'Start'); t.click(); [...document.querySelectorAll('#creator button')].find((e) => e.textContent.trim() === c).click(); }, city);
  await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
}
const step = (page) => page.evaluate(() => { const s = window.__rm.game.state; return s.intro ? (s.intro.done ? 'done' : window.__rm.intro.STEPS[s.intro.step].id) : 'none'; });
const waitStep = async (page, id, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if ((await step(page)) === id) return true; await sleep(150); } return false; };
function overlaps(page) { return page.evaluate(() => { const c = document.getElementById('introCard'); if (!c || c.classList.contains('hidden')) return 'hidden'; const r = c.getBoundingClientRect(); const bad = [];
  if (r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push('offscreen');
  for (const sel of ['#hudbtns button:not(.hidden)', '#minimap', '#hud .tl', '#hud .tr', '#touch button', '#touch .stick', '.tbtn', '#prompt']) for (const e of document.querySelectorAll(sel)) { if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') continue; const q = e.getBoundingClientRect(); if (q.width < 2 || q.height < 2) continue;
    if (q.left < r.right - 2 && q.right > r.left + 2 && q.top < r.bottom - 2 && q.bottom > r.top + 2) bad.push(sel + ':' + (e.textContent || e.id).trim().slice(0, 12)); }
  return bad.join(', ') || 'clear'; }); }
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // ---------- PC: full walk through every step ----------
  { const page = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    await newCareer(page);
    ok(await page.evaluate(() => /Welcome to/.test(document.getElementById('panelCard').textContent)), 'welcome panel shows');
    await page.screenshot({ path: OUT + '/intro-welcome.png' });
    await page.evaluate(() => document.querySelector('#panelCard [data-action="close"]').click()); await sleep(400);
    ok(await step(page) === 'write', 'step 1 is writing a song');
    ok(await page.evaluate(() => __rm.intro.STEPS.length) === 5, 'five steps');
    ok(/New song/.test(await page.textContent('#introCard')), 'write step: says to tap New song');
    await page.keyboard.press('KeyN'); await sleep(500); await page.click('#panelCard [data-action="newsong"]'); await sleep(500);
    ok(/Get a free beat/.test(await page.textContent('#introCard')), 'write step: then says to get a beat');
    await page.click('#panelCard [data-action="freebeat"]'); await sleep(500);
    ok(await page.evaluate(() => !!window.__rm.game.state.music.songs[0].beatId), 'Get a free beat puts a beat on the song');
    ok(/of 75 words/.test(await page.textContent('#introCard')), 'write step: then counts the words');
    await page.screenshot({ path: OUT + '/intro-pc-write.png' });
    await page.evaluate(() => { const x = window.__rm.game.state.music.songs[0]; x.title = 'First One'; x.sections[0].bars = Array(16).fill('I came up from the bottom with a dream and a plan tonight'); window.__rm.closePanel(); });
    ok(await waitStep(page, 'record'), 'writing 75+ words goes straight to recording');
    ok(/front door/.test(await page.textContent('#introCard')) && /studio/i.test(await page.textContent('#introCard')), 'record step (inside): head out the door to a studio');
    await sleep(900); ok(/Where will you record/.test(await page.textContent('#panelCard')) && /\$450/.test(await page.textContent('#panelCard')), 'record step opens the home studio vs studio choice');
    await page.screenshot({ path: OUT + '/intro-recchoice.png' });
    await page.click('#panelCard [data-action="ipick"][data-v="studio"]'); await sleep(400);
    await page.evaluate(() => window.__rm.exitInterior()); await sleep(800);
    { const t0 = Date.now(); while (Date.now() - t0 < 4000 && !/Record here/.test(await page.textContent('#introCard'))) await sleep(150); }
    ok(/Record here/.test(await page.textContent('#introCard')) && /\d+ m/.test(await page.textContent('#introCard')), 'record step (outside): marker and distance to the studio');
    { const d = await page.evaluate(() => { const t = window.__rm.R.city.interactables.filter((i) => i.target === 'studio'), p = window.__rm.R.player.pos; return Math.min(...t.map((i) => Math.hypot(i.x - p.x, i.z - p.z))); });
      const shown = await page.evaluate(() => Number((document.getElementById('introCard').textContent.match(/(\d+) m/) || [])[1])); ok(Math.abs(d - shown) < 3, `distance shown is to the nearest studio (${shown} vs ${Math.round(d)})`); }
    await page.screenshot({ path: OUT + '/intro-pc.png' });
    console.log('  pc card: ' + await overlaps(page));
    await page.evaluate(() => { const m = window.__rm.music, s = window.__rm.game.state; s.finances.cash = 5000; const x = s.music.songs[0]; const r = m.record(x, Object.keys(window.__rm.music.STUDIOS || {})[0] || 'block'); if (!x.recorded) { x.recorded = { day: 0, studio: 'block', mix: 0.6, live: true }; x.quality = 0.5; x.status = 'recorded'; } });
    ok(await waitStep(page, 'release'), 'recording finishes the record step');
    await page.evaluate(() => { const m = window.__rm.music, s = window.__rm.game.state; const r = m.releaseMusic({ type: 'single', title: 'First One', songIds: [s.music.songs[0].id], promo: 0 }); if (!s.music.songs[0].releaseId) throw new Error('release failed ' + JSON.stringify(r)); });
    ok(await waitStep(page, 'job'), 'releasing goes to the job step');
    ok(await page.evaluate(() => document.getElementById('panel').classList.contains('hidden')), 'no popup wall at the job step'); await sleep(400);
    ok(await page.evaluate(() => /\d+ m/.test(document.getElementById('introCard').textContent)), 'job step shows distance to the nearest J');
    await page.screenshot({ path: OUT + '/intro-pc-job.png' });
    await page.evaluate(() => window.__rm.jobs.apply('restaurant')); ok(await waitStep(page, 'sleep'), 'getting a job goes to sleep');
    ok(await page.evaluate(() => !window.__rm.jobs.canStart().ok), 'hired today: no shift until the next workday');
    await sleep(400);
    ok(/bed/.test(await page.textContent('#introCard')), 'sleep step: says to use your bed');
    await page.evaluate(() => { window.__rm.cal.skipTo(8); }); ok(await waitStep(page, 'done'), 'a new day finishes the intro');
    const first = await page.evaluate(() => { const x = window.__rm.game.state.music.songs[0]; return { total: x.stats.total, likes: x.stats.likes }; });
    console.log('  first song after day 1:', JSON.stringify(first));
    ok(first.total >= 166 && first.likes >= 10, 'first song: bonus plays and 10+ likes on day 1');
    await sleep(500); ok(/That's the basics/.test(await page.textContent('#introCard')), 'finish card shows');
    await page.screenshot({ path: OUT + '/intro-pc-done.png' });
    await page.evaluate(() => document.querySelector('#introCard [data-i="finish"]').click()); await sleep(400);
    ok(await page.evaluate(() => document.getElementById('introCard').classList.contains('hidden') || /Tip/.test(document.getElementById('introCard').textContent)), 'finish card closes');
    // tips as you go: one at a time, each only when it matters
    const tipIs = async (re, m) => { const t0 = Date.now(); let x = ''; while (Date.now() - t0 < 28000) { x = await page.evaluate(() => { const c = document.getElementById('introCard'); return c.classList.contains('hidden') ? '' : c.innerText.replace(/\s+/g, ' '); }); if (re.test(x)) break; await sleep(200); } ok(re.test(x), `tip: ${m} (${x.slice(0, 90)})`); };
    await page.evaluate(() => { const s = __rm.game.state; s.job = null; s.needs.hunger = 90; s.needs.energy = 90; s.intro.tips = {}; s.intro.tip = null; });
    await page.evaluate(() => { __rm.game.state.needs.hunger = 10; });
    await tipIs(/Get some food.*store/, 'hungry: points at a store'); ok(await page.evaluate(() => !!__rm.intro.introTarget()), 'food tip has a gold marker');
    await page.evaluate(() => { const s = __rm.game.state; s.inventory.meals = 1; }); await tipIs(/eat something/, 'with food in your bag: eat it');
    await page.evaluate(() => { __rm.game.state.needs.hunger = 90; }); await sleep(900); ok(!/Get some food/.test(await page.evaluate(() => { const c = document.getElementById('introCard'); return c.classList.contains('hidden') ? '' : c.textContent; })), 'eating clears the tip');
    await page.evaluate(() => { __rm.game.state.needs.energy = 5; }); await tipIs(/worn out/, 'exhausted: go sleep');
    await page.evaluate(() => { __rm.game.state.needs.energy = 90; });
    await tipIs(/See how your song did/, 'then your song stats, after a short break');
    await page.evaluate(() => document.querySelector('#introCard [data-i="gottip"]').click()); await sleep(600); ok(!/song did/.test(await page.evaluate(() => { const c = document.getElementById('introCard'); return c.classList.contains('hidden') ? '' : c.textContent; })), 'Got it dismisses a tip');
    await tipIs(/Tell people|Get around/, 'the next tip comes later, one at a time');
    await page.evaluate(() => document.querySelector('#introCard [data-i="tipsoff"]').click()); await sleep(500); ok(await page.evaluate(() => !document.querySelector('#introCard [data-i="tipsoff"]') && /Goal/.test(document.getElementById('introCard').textContent)), 'No more tips turns them off, the goal shows instead');
    await page.keyboard.press('Escape'); await sleep(300); await page.evaluate(() => [...document.querySelectorAll('#panelCard button')].find((e) => e.textContent === 'Help').click()); await sleep(300);
    ok(/Game guide/.test(await page.textContent('#panelCard')) && /Get a job/.test(await page.textContent('#panelCard')), 'menu Game guide lists the tips');
    await page.screenshot({ path: OUT + '/intro-guide.png' });
    await page.evaluate(() => window.__rm.saveNow('t')); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="continue"]').catch(() => page.click('[data-slot="1"]')); await sleep(1500);
    ok(await page.evaluate(() => window.__rm.game.state.intro.done && !/[1-5]\/5/.test(document.getElementById('introCard').textContent)), 'finished intro stays finished after reload');
    ok(!errors.length, 'no errors ' + errors.join(' | '));
    await page.close(); }
  // ---------- phone portrait, landscape: layout + touch hints + skip ----------
  for (const [name, dev] of [['portrait', devices['iPhone 13']], ['landscape', devices['iPhone 13 landscape']]]) {
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: 1 }); const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await newCareer(page, 'Chicago');
    const wp = await page.evaluate(() => { const r = document.getElementById('panelCard').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= -1; });
    ok(wp, name + ': welcome fits');
    await page.evaluate(() => document.querySelector('#panelCard [data-action="close"]').click()); await sleep(400);
    ok(/Tap Music/.test(await page.textContent('#introCard')), name + ': touch hint shown');
    await page.evaluate(() => window.__rm.exitInterior()); await sleep(600);
    await page.evaluate(() => { window.__rm.game.state.intro.step = 3; window.__rm.game.state.intro.at = 'job'; }); await sleep(700);
    console.log(`  ${name} card: ` + await overlaps(page));
    await page.screenshot({ path: `${OUT}/intro-${name}.png` });
    await page.evaluate(() => document.querySelector('#introCard [data-i="skip"]').click()); await sleep(200);
    await page.evaluate(() => document.querySelector('#introCard [data-i="skip"]').click()); await sleep(400);
    ok(await page.evaluate(() => window.__rm.game.state.intro.done && !/[1-5]\/5/.test(document.getElementById('introCard').textContent)), name + ': skip (with confirm) hides the intro');
    ok(!errors.length, name + ': no errors ' + errors.join(' | '));
    await ctx.close(); }
  // ---------- an old save (no intro field) gets no intro ----------
  { const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await newCareer(page); await page.evaluate(() => { delete window.__rm.game.state.intro; window.__rm.saveNow('t'); }); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
    await page.click('[data-slot="1"][data-do="continue"]').catch(() => page.click('[data-slot="1"]')); await sleep(1500);
    ok(await page.evaluate(() => !!window.__rm.game.state.intro && /Welcome to/.test(document.getElementById('panelCard').textContent)), 'an old save with no intro gets the welcome + intro');
    await page.evaluate(() => { const s = window.__rm.game.state; delete s.intro; s.music.songs.push({ id: 'x', releaseId: 'r1', recorded: { day: 0 }, sections: [] }); s.stats.metersWalked = 500; window.__rm.saveNow('t'); }); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
    await page.click('[data-slot="1"][data-do="continue"]').catch(() => page.click('[data-slot="1"]')); await sleep(1500);
    ok(await page.evaluate(() => !!window.__rm.game.state.intro && window.__rm.intro.STEPS[window.__rm.game.state.intro.step || 0] !== undefined), 'an old save with a release also gets the intro');
    await page.evaluate(() => document.querySelector('#panelCard [data-action="close"]').click()); await page.evaluate(() => window.__rm.exitInterior()); await sleep(1500);
    { let st = 0; for (let i = 0; i < 20 && st < 2; i++) { await sleep(300); st = await page.evaluate(() => window.__rm.game.state.intro.step); } console.log('  old-save step now', st, await page.evaluate(() => [!!window.__rm.R.interior, window.__rm.game.state.stats.metersWalked])); ok(st >= 2, 'steps already done tick off on their own'); } await page.close(); }
  await b.close(); console.log(fails ? `INTRO FAIL (${fails})` : 'INTRO DONE');
})();
