// The fun layer: live release numbers, celebrations, goals, rival, challenges, street moments, and the new menus.
const { chromium, devices } = require('playwright'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = '/tmp/claude-0/s/276319733315/scratchpad/fun-'; let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([['pc', { viewport: { width: 1280, height: 800 } }], ['phone', devices['iPhone 13']], ['land', devices['iPhone 13 landscape']]].map(async ([dev, o]) => {
    const page = await (await b.newContext(o)).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message + (e.stack || '').split('\n')[1]));
    const until = (f, a) => page.waitForFunction(f, a, { timeout: 25000 }).then(() => true).catch(() => false), shot = (n) => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
    const near = () => page.evaluate(() => { const a = __rm.enc.activeMoment(), q = __rm.R.player.pos; if (a && !a.met) { a.ped.x = q.x + 3; a.ped.z = q.z + 1; } });
    const fits = () => page.evaluate(() => { const c = document.getElementById('panelCard'), r = c.getBoundingClientRect(); const bad = [...c.querySelectorAll('button,.nb,.goal,.daily')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && !e.closest('.pmTabs') && (q.right > innerWidth + 1 || q.left < -1); }).map((e) => e.textContent.slice(0, 20)); return r.right <= innerWidth + 1 && r.left >= -1 && !bad.length ? '' : JSON.stringify([r.left, r.right, bad]); });
    await page.goto('http://localhost:8765/?nointro&fun'); await page.waitForSelector('#title:not(.hidden)'); await sleep(500);
    await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Fun Test'); await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)');
    await until(() => !!__rm.ind.leaderboard('rappers'));
    // first drop, live
    const rel = await page.evaluate(() => { const s = __rm.game.state, m = __rm.music; s.intro = { done: true, seen: {}, tips: {}, tipsOff: true, v2: true }; const mk = (t) => { const x = m.newSong(t, s.player.genre); x.recorded = true; x.quality = 0.6; return x; };
      window.mk = mk; const r = m.releaseMusic({ type: 'single', title: 'First', songIds: [mk('First').id], promo: 0 }); return { ok: r.ok, id: r.rel && r.rel.id, msg: r.msg }; });
    ok(rel.ok, `${dev}: song drops ${rel.msg || ''}`);
    await page.evaluate(() => __rm.open.music('phone', 'release')); await sleep(300); await page.click('#panelCard [data-action="reldetail"]');
    ok(await until(() => +document.getElementById('lvPlays')?.textContent.replace(/,/g, '') > 0), `${dev}: plays tick up right away`);
    ok(await until(() => document.querySelectorAll('#lvFeed div').length >= 2), `${dev}: comments come in`); await sleep(3500); ok(!(await fits()), `${dev}: live view fits ${await fits()}`); await shot('live');
    const live = await page.evaluate(() => { const m = __rm.music, r = __rm.game.state.music.releases[0], a = m.liveRelease(r).plays; __rm.cal.advance(240); const c = m.liveRelease(r).plays; __rm.cal.skipTo(8); const x = m.ensureMusic().songs[0]; return { a, c, d: x.stats.daily[0] }; });
    ok(live.a > 0 && live.c > live.a && live.d >= live.c, `${dev}: plays build through the day, final is never lower (${live.a} → ${live.c} → ${live.d})`);
    // rival walks up
    const riv = await page.evaluate(() => { const s = __rm.game.state, r = s.rival; return r && { name: r.name, ml: r.ml, shown: __rm.ind.mlOf(r.id), tier: __rm.ind.tierIdxOf(r.id) }; });
    ok(riv && Math.abs(riv.shown - riv.ml) / riv.ml < 0.06 && riv.tier === 0, `${dev}: rival is a real unknown rapper ${JSON.stringify(riv)}`);
    await page.evaluate(() => { __rm.closePanel(); if (__rm.R.interior) __rm.exitInterior(); __rm.fun; }); await sleep(600);
    ok(await page.evaluate(() => __rm.enc.start('rival')), `${dev}: rival starts walking over`); await near();
    ok(await until(() => !document.getElementById('dialog').classList.contains('hidden')), `${dev}: rival talks to you`); await shot('rival');
    await page.evaluate(() => document.querySelector('#dialog [data-opt="trash"]').click()); ok(await page.evaluate(() => __rm.game.state.rival.met && __rm.game.state.rival.heat > 15 && !__rm.R.talking), `${dev}: you met, and they're mad`);
    // the other moments
    for (const [k, opt] of [['fan', 'pic'], ['producer', 'buy'], ['battle', 'no']]) {
      await page.evaluate(() => { const s = __rm.game.state; s.finances.cash = 2000; s.career.fans = Math.max(s.career.fans, 150); for (const p of __rm.R.peds.list) if (p.keep && p.ext) __rm.R.peds.despawn(p); });
      const st = await page.evaluate((k) => __rm.enc.start(k), k); await near(); const shown = st && await until(() => !document.getElementById('dialog').classList.contains('hidden'));
      ok(shown, `${dev}: ${k} walks up`); if (!shown) continue; const before = await page.evaluate(() => [__rm.game.state.career.fans, __rm.game.state.music.beats.length]);
      await page.evaluate((o) => document.querySelector(`#dialog [data-opt="${o}"]`).click(), opt); await sleep(200);
      const after = await page.evaluate(() => [__rm.game.state.career.fans, __rm.game.state.music.beats.length, !!__rm.enc.activeMoment()]);
      ok(!after[2] && (k === 'fan' ? after[0] > before[0] : k === 'producer' ? after[1] === before[1] + 1 : true), `${dev}: ${k} pays off and ends`);
    }
    // goals and challenges
    await page.evaluate(() => { __rm.cal.skipTo(8); __rm.cal.skipTo(8); for (const t of ['B', 'C']) __rm.music.releaseMusic({ type: 'single', title: t, songIds: [mk(t).id], promo: 0 }); });
    ok(await until(() => __rm.game.state.goals.done.songs3 > 0), `${dev}: "Drop 3 songs" completes`);
    ok(await until(() => /GOAL COMPLETE/.test(document.getElementById('celebrate')?.textContent || '') || document.querySelector('#celebrate.big')), `${dev}: it celebrates`); await shot('goal');
    ok(await until(() => __rm.game.state.fun.daily && __rm.game.state.fun.daily.list.length === 3), `${dev}: three challenges today`);
    await page.evaluate(() => { const s = __rm.game.state; s.stats.metersWalked += 5000; for (const c of s.fun.daily.list) { c.id = 'walk'; c.base = 0; c.n = 1000; } }); ok(await until(() => __rm.game.state.fun.daily.bonus), `${dev}: challenges pay and the bonus lands`);
    ok(await until(() => /Goal/.test(document.querySelector('#introCard .iNum')?.textContent || '') && !document.getElementById('introCard').classList.contains('hidden')), `${dev}: next goal shows on screen`);
    await until(() => document.getElementById('celebrate').className === 'hidden'); await shot('hud');
    // menus
    for (const v of ['main', 'career', 'goals', 'people', 'money', 'settings', 'guide']) { await page.evaluate((v) => __rm.open.menu(v), v); await sleep(250); const f = await fits(); ok(!f, `${dev}: menu ${v} fits ${f}`); if (['main', 'goals', 'career'].includes(v)) await shot('menu-' + v); }
    await page.evaluate(() => { __rm.closePanel(); __rm.open.phone(); }); await sleep(450); ok(!(await fits()), `${dev}: phone fits ${await fits()}`); await shot('phone');
    await page.click('[data-action="moreapps"]'); await sleep(200); await shot('phone-more'); await page.click('.appbtn[data-app="rival"]'); await sleep(300); ok(!(await fits()), `${dev}: rival app fits ${await fits()}`); await shot('rivalapp');
    await page.click('[data-action="rRespect"]'); ok(await page.evaluate(() => __rm.game.state.rival.heat < 30), `${dev}: respect cools them down`);
    await page.evaluate(() => { __rm.closePanel(); __rm.saveNow('t'); }); ok(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('rapperman.save.slot1')); return s.rival.met && s.goals.done.songs3 && s.fun.daily && s.journal.length > 3; }), `${dev}: it all saves`);
    ok(!errs.length, `${dev}: no errors ${errs.join('|')}`);
  }));
  await b.close(); console.log(fails ? `FUN FAIL (${fails})` : 'FUN DONE');
})();
