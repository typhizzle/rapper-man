// Phase 4 in the browser: club (enter, crowd, dance, bar, artists), phone apps (contacts, Clout, homes,
// furniture, businesses, bank, travel), dating, hotel, and save/reload keeps all of it.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1])); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)); });
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Test Trucks' : undefined));
  await page.addInitScript(() => { const e = console.error; console.error = (...a) => { e(...a, new Error().stack.split('\n').slice(2, 6).join(' | ')); }; });
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Life Tester');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)');
  const ev = (f, a) => page.evaluate(f, a);
  const ok = (label, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', label, extra);
  await page.waitForFunction(() => window.__rm && window.__rm.ind.scanResult(), null, { timeout: 120000 });
  await ev(() => { const { game } = window.__rm; game.state.finances.cash = 30_000_000; game.state.player.age = 24; });
  // go outside, jump to 10 PM
  await ev(() => { const { R, exitInterior, cal } = window.__rm; if (R.interior) exitInterior(); const m = cal.minuteOfDay(); cal.advance(((22 * 60 - m) + 1440) % 1440); });
  const doors = await ev(() => window.__rm.R.city.interactables.filter((i) => i.target && ['venue', 'realty', 'hotel', 'furniture', 'prop'].includes(i.target)).map((i) => i.target + ':' + (i.venue || i.prop || '')));
  ok('place doors in city', doors.length >= 15, doors.join(' '));
  // walk up to club door and press E
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.venue === 'club'); R.player.place(d.x, 0, d.z, d.ry); });
  await sleep(300);
  console.log('prompt at club:', await ev(() => document.getElementById('prompt')?.textContent));
  await page.keyboard.press('KeyE'); await sleep(1500);
  const club = await ev(() => { const { R } = window.__rm; return { kind: R.interiorKind, people: R.interior.people.length, celebs: R.interior.people.filter((p) => p.celeb).map((p) => p.c.name) }; });
  ok('inside club', club.kind === 'venue:club', JSON.stringify(club));
  await page.screenshot({ path: OUT + '/60-club.png' });
  // dance
  await ev(() => { const { R } = window.__rm; const p = R.interior.points.find((q) => q.kind === 'dance'); R.player.place(p.x, 0, p.z, 0); });
  await sleep(200); await page.keyboard.press('KeyE'); await sleep(2500);
  ok('dancing raises vibe', await ev(() => window.__rm.game.state.night.vibe) > 0, String(await ev(() => window.__rm.game.state.night.vibe)));
  await page.screenshot({ path: OUT + '/61-dance.png' });
  // bar
  await ev(() => { const { R } = window.__rm; const p = R.interior.points.find((q) => q.kind === 'bar'); R.player.place(p.x, 0, p.z, 0); });
  await sleep(200); await page.keyboard.press('KeyE'); await sleep(300);
  await page.click('[data-action="d"][data-id="beer"]'); await sleep(200);
  ok('bought a drink', await ev(() => window.__rm.game.state.finances.ledger.some((l) => /Beer/.test(l.label))));
  await page.keyboard.press('Escape'); await sleep(200);
  // VIP and rain
  await ev(() => { const { R } = window.__rm; const p = R.interior.points.find((q) => q.kind === 'vip'); R.player.place(p.x, 0, p.z, 0); });
  await sleep(200); await page.keyboard.press('KeyE'); await sleep(300);
  if (await page.$('[data-action="vip"]')) await page.click('[data-action="vip"]');
  await sleep(200); ok('vip', await ev(() => window.__rm.game.state.finances.ledger.some((l) => /VIP/.test(l.label))));
  // talk to a person (artist if present)
  const talked = await ev(() => { const { R, interact } = window.__rm; const o = R.interior.people.find((p) => p.celeb) || R.interior.people[0]; R.player.place(o.x + 1, 0, o.z, 0); interact({ type: 'person', o }); return { celeb: o.celeb, name: o.c.name }; });
  await sleep(300);
  ok('talk dialog opens', await ev(() => !document.getElementById('dialog').classList.contains('hidden')), JSON.stringify(talked));
  await page.screenshot({ path: OUT + '/62-celeb.png' });
  await page.click('#dialog [data-opt] >> nth=0'); await sleep(300);
  if (await ev(() => !document.getElementById('dialog').classList.contains('hidden'))) await page.keyboard.press('Escape');
  await sleep(200);
  ok('contact made', await ev(() => Object.keys(window.__rm.game.state.contacts).length) > 0, String(await ev(() => Object.keys(window.__rm.game.state.contacts).join(','))));
  // leave
  await ev(() => window.__rm.exitInterior()); await sleep(300);
  ok('back outside at club door', await ev(() => window.__rm.R.interior === null && window.__rm.game.state.night.venue === null));
  // Phone: homes → buy condo with cash, move in
  await page.keyboard.press('KeyP'); await sleep(300);
  ok('phone opens', !!(await page.$('.phone .apps')));
  await page.screenshot({ path: OUT + '/63-phone.png' });
  await page.click('[data-app="homes"]'); await sleep(300);
  await page.click('[data-action="buy"][data-type="penthouse"]'); await sleep(400);
  ok('bought penthouse & moved in', await ev(() => window.__rm.game.state.home.type === 'penthouse' && !!window.__rm.game.state.home.propId));
  await page.keyboard.press('Escape'); await sleep(200);
  // furniture store
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.target === 'furniture'); R.player.place(d.x, 0, d.z, d.ry); });
  await sleep(300); await page.keyboard.press('KeyE'); await sleep(300);
  for (const f of ['couch', 'bigtv', 'booth', 'prostudio', 'pooltable', 'platinum']) { await page.click(`[data-action="f"][data-id="${f}"]`); await sleep(150); }
  ok('furniture bought', await ev(() => window.__rm.prop.homeInfo().p.furniture.length) === 6, String(await ev(() => window.__rm.prop.homeInfo().p.furniture)));
  ok('home studio is pro', await ev(() => window.__rm.prop.homeStudioLevel()) === 'pro');
  await page.keyboard.press('Escape'); await sleep(200);
  // go home via the penthouse door
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.target === 'prop' && i.prop === 'penthouse'); R.player.place(d.x, 0, d.z, d.ry); });
  await sleep(300); console.log('prompt at penthouse:', await ev(() => document.getElementById('prompt')?.textContent));
  await page.keyboard.press('KeyE'); await sleep(800);
  ok('inside penthouse', await ev(() => window.__rm.R.interiorKind === 'home' && window.__rm.R.interior.size[0] === 20), String(await ev(() => window.__rm.R.interior && window.__rm.R.interior.name)));
  await page.screenshot({ path: OUT + '/64-penthouse.png' });
  await ev(() => window.__rm.exitInterior()); await sleep(200);
  // Clout post
  await page.keyboard.press('KeyP'); await sleep(200); await page.click('[data-app="clout"]'); await sleep(300);
  await page.fill('#cText', 'Late night in the studio, new music soon. Stay tuned for real.'); await page.click('[data-action="post"]'); await sleep(300);
  ok('posted', await ev(() => window.__rm.game.state.social.posts.length) === 1, String(await ev(() => window.__rm.game.state.social.posts[0]?.likes)));
  await page.screenshot({ path: OUT + '/65-clout.png' });
  // Business
  await page.click('[data-app="home"]'); await sleep(200); await page.click('[data-action=\"moreapps\"]'); await page.click('[data-app=\"biz\"]'); await sleep(300);
  await page.click('[data-action="buyb"][data-type="foodtruck"]'); await sleep(300);
  ok('bought business', await ev(() => window.__rm.game.state.businesses[0]?.name) === 'Test Trucks');
  await page.keyboard.press('Escape');
  // Dating: make a contact, push stats, go through the steps via the phone
  const key = await ev(() => { const s = window.__rm.game.state; const k = Object.values(s.contacts).find((x) => x.artistId == null) || Object.values(s.contacts)[0]; k.friendship = 40; k.romance = 40; k.compat = 90; k.age = k.age || 25; return k.key; });
  await page.keyboard.press('KeyP'); await sleep(200); await page.click('[data-app="contacts"]'); await sleep(200);
  await page.click(`[data-app="contact"][data-arg="${key}"]`); await sleep(200);
  if (await page.$('[data-action="askout"]')) { await page.click('[data-action="askout"]'); await sleep(300); }
  console.log('status after ask out:', await ev((k) => window.__rm.game.state.contacts[k].status, key));
  await page.screenshot({ path: OUT + '/66-contact.png' });
  await page.keyboard.press('Escape');
  // Week passes: business P&L, mortgage none, rent none
  const cash0 = await ev(() => window.__rm.game.state.finances.cash);
  await ev(() => { const { game, cal } = window.__rm; game.simming = true; cal.advance(8 * 1440); game.simming = false; });
  const wk = await ev(() => ({ biz: window.__rm.game.state.businesses[0].lastWeek, ledger: window.__rm.game.state.finances.ledger.slice(-8).map((l) => l.label + ' ' + Math.round(l.amount)) }));
  ok('business weekly P&L', !!wk.biz, JSON.stringify(wk.biz)); console.log('  ledger:', wk.ledger.join(' | '));
  // Travel to Atlanta
  await page.keyboard.press('KeyP'); await sleep(200); await page.click('[data-action=\"moreapps\"]'); await page.click('[data-app=\"travel\"]'); await sleep(200);
  await page.click('[data-action="fly"][data-c="atlanta"]'); await sleep(2500);
  ok('travelled to Atlanta', await ev(() => window.__rm.game.state.cityId === 'atlanta' && window.__rm.R.theme.name === 'Atlanta'));
  ok('no home door in Atlanta', await ev(() => !window.__rm.R.city.interactables.some((i) => i.mine)));
  await page.screenshot({ path: OUT + '/67-atlanta.png' });
  // Hotel
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.target === 'hotel'); R.player.place(d.x, 0, d.z, d.ry); });
  await sleep(300); await page.keyboard.press('KeyE'); await sleep(300); await page.click('[data-action="room"] >> nth=0'); await sleep(300);
  ok('hotel night', Math.floor(await ev(() => window.__rm.cal.hour(window.__rm.cal.totalMinutes()))) === 8);
  // Persist
  const before = await ev(() => { const s = window.__rm.game.state; return JSON.stringify({ c: s.cityId, h: s.home, p: s.properties.length, b: s.businesses.length, po: s.social.posts.length, k: Object.keys(s.contacts).length }); });
  await ev(() => window.__rm.saveNow('test')); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(500);
  const after = await ev(() => { const s = window.__rm.game.state; return JSON.stringify({ c: s.cityId, h: s.home, p: s.properties.length, b: s.businesses.length, po: s.social.posts.length, k: Object.keys(s.contacts).length }); });
  ok('persist', before === after, before + ' / ' + after);
  ok('loaded city is Atlanta', await ev(() => window.__rm.R.theme.name) === 'Atlanta');
  console.log('errors', errors.slice(0, 10));
  await browser.close();
})();
