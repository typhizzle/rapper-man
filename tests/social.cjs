// Clout: regular people DM from day one; celebrities only by tier (none while Unknown, 1-2 after a while Underground, more higher up);
// replies to DMs and to comments; posting anything; Messages / Your posts tabs.
const { chromium, devices } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
async function setup(page) {
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Clout Test');
  await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(700);
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await setup(page);
  const r = await page.evaluate(async () => {
    const ib = await import('/src/systems/inbox.js'), s = __rm.game.state, ind = __rm.ind, out = {};
    for (let d = 1; d <= 10; d++) ib.dailyMail(d);
    out.unknownTier = ind.playerTierIdx(); out.fanDms = s.social.dms.filter((m) => m.from.type === 'fan').length; out.celebDms = s.social.dms.filter((m) => m.from.type === 'celeb').length;
    // pretend we're Underground: first celebrity after 3 weeks, second after 2 months
    const real = ind.playerTierIdx; return out;
  });
  console.log('  ', JSON.stringify(r));
  ok(r.unknownTier === 0 && r.fanDms >= 5 && r.celebDms === 0, 'Unknown: regular people message, no celebrities');
  const tiers = await page.evaluate(async () => {
    const ib = await import('/src/systems/inbox.js'), s = __rm.game.state, out = {};
    const known = () => s.social.knownBy.length;
    // push the player into the Underground by fans/listeners (real tier from the population)
    const Pp = await import('/src/industry/population.js'), c = s.career; const tryTier = (want) => { c.legacy = Pp.BANDS[want] + 0.01; c.ach = Math.max(c.ach || 0, want >= 7 ? 99 : 0); return __rm.ind.playerTierIdx(); };
    out.t1 = tryTier(1); const d0 = __rm.cal.dayIndex();
    for (let d = 0; d < 15; d++) ib.dailyMail(d0 + d); out.after15 = known();
    s.calendar.minutes = (d0 + 25) * 1440; ib.dailyMail(d0 + 25); out.after25 = known();
    s.calendar.minutes = (d0 + 65) * 1440; ib.dailyMail(d0 + 65); out.after65 = known();
    out.t2 = tryTier(2); for (let i = 0; i < 4; i++) ib.dailyMail(d0 + 70 + i); out.k2 = known();
    out.t5 = tryTier(5); for (let i = 0; i < 40; i++) ib.dailyMail(d0 + 80 + i); out.k5 = known(); out.named = __rm.ind && (await import('/src/industry/population.js')).NAMED_IDS().length;
    out.celeb = s.social.dms.filter((m) => m.from.type === 'celeb').slice(0, 3).map((m) => m.from.name + ': ' + m.text);
    return out;
  });
  console.log('  ', JSON.stringify(tiers).slice(0, 600));
  ok(tiers.t1 === 1 && tiers.after15 === 0 && tiers.after25 === 1 && tiers.after65 === 2, 'Underground: 1 celebrity after 3 weeks, 2 after 2 months');
  ok(tiers.t2 === 2 && tiers.k2 === 4, 'Up-and-Coming: 4 know you');
  ok(tiers.t5 >= 5 && tiers.k5 >= Math.round(tiers.named * 0.38) && tiers.k5 < tiers.named, `Famous: about 40% know you (${tiers.k5}/${tiers.named})`);
  // UI: messages tab, open, reply
  await page.evaluate(() => __rm.open.phone('clout')); await sleep(400);
  ok(/Messages \(\d+\)/.test(await page.textContent('#panelCard')), 'Messages tab shows the unread count');
  await page.click('[data-action="ctab"][data-v="dms"]'); await sleep(300);
  await page.screenshot({ path: OUT + '/clout-dms.png' });
  const celebRow = await page.$('.dmrow:has-text("✔")');
  ok(!!celebRow, 'celebrity messages are marked ✔');
  await (celebRow || await page.$('.dmrow')).click(); await sleep(300);
  await page.fill('#dmText', 'Appreciate the love, respect'); await page.click('[data-action="dmsend"]'); await sleep(400);
  const th = await page.evaluate(() => [...document.querySelectorAll('.dmthread .bub')].map((e) => (e.classList.contains('me') ? 'me: ' : '') + e.textContent));
  console.log('   thread:', JSON.stringify(th));
  ok(th.some((t) => t.startsWith('me: Appreciate')), 'reply shows in the thread');
  ok(await page.evaluate(() => Object.values(__rm.game.state.contacts).some((k) => k.artistId != null)), 'replying to a celebrity adds them to contacts');
  await page.screenshot({ path: OUT + '/clout-thread.png' });
  // post anything, then comments and a reply
  await page.click('[data-action="ctab"][data-v="feed"]'); await sleep(300);
  await page.fill('#cText', 'Cooking up something crazy tonight, stay tuned'); await page.click('[data-action="post"]'); await sleep(500);
  await page.click('[data-action="ctab"][data-v="mine"]'); await sleep(300);
  const nC = await page.$$eval('.cmt', (e) => e.length);
  ok(nC >= 1, `your post has ${nC} comments`);
  const first = await page.$('[data-action="creply"]'); const cid = await first.getAttribute('data-c');
  await page.fill('#cr_' + cid, 'lol thank you'); await first.click(); await sleep(400);
  ok(/You<\/b> lol thank you/.test(await page.innerHTML('#panelCard')), 'replied to a comment');
  await page.screenshot({ path: OUT + '/clout-mine.png' });
  // posting a lot is allowed now (up to 20 a day)
  const many = await page.evaluate(async () => { const sm = await import('/src/systems/socialmedia.js'); let n = 0; for (let i = 0; i < 25; i++) if (sm.post({ kind: 'text', text: 'post number ' + i }).ok) n++; return n; });
  ok(many === 19, `can post up to 20 times a day (${many + 1})`);
  // save/reload keeps messages
  const before = await page.evaluate(() => __rm.game.state.social.dms.length);
  await page.evaluate(() => __rm.saveNow('t')); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="continue"]'); await sleep(1500);
  ok(await page.evaluate(() => __rm.game.state.social.dms.length) === before, 'messages survive a reload');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  // phone layout
  const ctx = await b.newContext({ ...devices['iPhone 13'] }); const ph = await ctx.newPage(); await setup(ph);
  await ph.evaluate(async () => { const ib = await import('/src/systems/inbox.js'); for (let d = 1; d < 4; d++) ib.dailyMail(d); __rm.open.phone('clout'); }); await sleep(400);
  await ph.click('[data-action="ctab"][data-v="dms"]'); await sleep(300); await ph.click('.dmrow'); await sleep(300);
  const fit = await ph.evaluate(() => { const r = document.getElementById('dmText').getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= 0; });
  ok(fit, 'phone: reply box fits');
  await ph.screenshot({ path: OUT + '/clout-phone.png' });
  await ctx.close(); await b.close(); console.log(fails ? `SOCIAL FAIL (${fails})` : 'SOCIAL DONE');
})();
