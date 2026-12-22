// Screen tour: opens every screen at one viewport, screenshots it, and flags layout problems
// (things off-screen, clipped text, overlapping HUD controls). Usage: node tests/tour.cjs <pc|laptop|portrait|landscape>
const { chromium, devices } = require('playwright');
const MODE = process.argv[2] || 'pc';
const OUT = '/tmp/claude-0/s/276319733315/scratchpad/tour/' + MODE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctxOpts = MODE === 'pc' ? { viewport: { width: 1280, height: 800 } } : MODE === 'laptop' ? { viewport: { width: 1024, height: 600 } }
    : MODE === 'portrait' ? { ...devices['iPhone 13'] } : { ...devices['iPhone 13 landscape'] };
  const ctx = await b.newContext(ctxOpts); const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('dialog', (d) => d.accept());
  const ev = (f, a) => page.evaluate(f, a);
  const issues = [];
  const touch = MODE === 'portrait' || MODE === 'landscape';
  const click = async (sel) => { const el = await page.$(sel); if (!el) return false; if (touch) await el.tap().catch(() => el.click().catch(() => {})); else await el.click().catch(() => {}); return true; };
  // Layout check run on every screen.
  const check = async (name) => {
    const res = await ev(() => {
      const W = innerWidth, H = innerHeight, out = [];
      const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return null; for (let p = el; p; p = p.parentElement) { if (p.classList && p.classList.contains('hidden')) return null; } return r; };
      const label = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (el.textContent ? ` "${el.textContent.trim().slice(0, 30)}"` : '');
      // 1) interactive things outside the screen (not inside a scroll box)
      const inScroll = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/auto|scroll/.test(cs.overflowY + cs.overflowX) && (p.scrollHeight > p.clientHeight + 2 || p.scrollWidth > p.clientWidth + 2)) return true; } return false; };
      for (const el of document.querySelectorAll('button, select, input, a, [data-action]')) { const r = vis(el); if (!r) continue; if ((r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < -1) && !inScroll(el)) out.push('off-screen: ' + label(el) + ` [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}]`); }
      // 2) text that doesn't fit its box horizontally
      for (const el of document.querySelectorAll('button, .chip, h2, h3, b, small, label, .statcard b')) { const r = vis(el); if (!r) continue; const cs = getComputedStyle(el); if (cs.overflowX === 'visible' && el.scrollWidth > el.clientWidth + 3 && el.clientWidth > 0 && cs.display !== 'inline') out.push('text overflow: ' + label(el) + ` (${el.scrollWidth}>${el.clientWidth})`); }
      // 3) horizontal page scroll
      if (document.documentElement.scrollWidth > W + 2) out.push(`page wider than screen: ${document.documentElement.scrollWidth}>${W}`);
      // 4) HUD controls overlapping each other
      const hud = [...document.querySelectorAll('#hudbtns button, #tbtns button, #minimap, #combathud, #drivehud, #prompt, #wanted, #hCash')].map((el) => [el, vis(el)]).filter(([, r]) => r);
      for (let i = 0; i < hud.length; i++) for (let j = i + 1; j < hud.length; j++) { const [a, ra] = hud[i], [c, rc] = hud[j]; if (a.contains(c) || c.contains(a)) continue; const ox = Math.min(ra.right, rc.right) - Math.max(ra.left, rc.left), oy = Math.min(ra.bottom, rc.bottom) - Math.max(ra.top, rc.top); if (ox > 6 && oy > 6) out.push('overlap: ' + label(a) + ' x ' + label(c)); }
      // 5) panel taller than the screen without scrolling
      const card = document.querySelector('#panelCard'); if (card && vis(card)) { const r = card.getBoundingClientRect(); if (r.bottom > H + 2 || r.top < -2) out.push(`panel card off-screen (${Math.round(r.top)}..${Math.round(r.bottom)} of ${H})`); }
      return [...new Set(out)].slice(0, 12);
    });
    for (const r of res) issues.push(`[${name}] ${r}`);
    await page.screenshot({ path: `${OUT}/${name}.png` });
  };
  const closeAll = async () => { await ev(() => { document.querySelector('#panel:not(.hidden) [data-action="close"]')?.click(); }); await sleep(150); await ev(() => { if (!document.getElementById('panel').classList.contains('hidden')) window.__rm.open.menu && document.querySelector('#panel [data-action="close"]')?.click(); }); };
  const open = async (name, fn, arg) => { await closeAll(); await ev(([f, a]) => { const o = window.__rm.open[f]; Array.isArray(a) ? o(...a) : a !== undefined ? o(a) : o(); }, [fn, arg]); await sleep(450); await check(name); };

  await page.goto('http://localhost:8765/?nointro'); await ev(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await sleep(500);
  await check('01-title');
  await click('[data-slot="1"][data-do="new"]'); await sleep(500);
  for (const t of ['identity', 'start', 'body', 'face', 'hair', 'clothes', 'ink', 'bling', 'acc']) { if (await click(`#ctabs [data-tab="${t}"]`)) { await sleep(250); await check('02-creator-' + t); } }
  const tabs = await ev(() => [...document.querySelectorAll('#ctabs [data-tab]')].map((b) => b.dataset.tab)); console.log('creator tabs', tabs.join(','));
  for (const t of tabs) if (!['identity', 'start', 'body', 'face', 'hair', 'clothes', 'ink', 'bling', 'acc', '__rand'].includes(t)) { await click(`#ctabs [data-tab="${t}"]`); await sleep(250); await check('02-creator-' + t); }
  await click('#ctabs [data-tab="identity"]'); await page.fill('#f_artistName', 'Tour Guy'); await click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1200);
  await check('03-home');
  // A well-off established setup so every screen has content.
  await ev(() => { const r = window.__rm, s = r.game.state; s.finances.cash = 5_000_000; s.career.fans = 250000; s.career.monthlyListeners = 900000; const c = r.cb.ensureCombat(s); c.guns = ['pistol', 'smg']; c.ammo = { pistol: 60, smg: 90 }; c.mags = { pistol: 15, smg: 30 }; });
  await open('10-music-songs', 'music');
  for (const t of ['beats', 'release', 'beef', 'career', 'genres', 'sim']) { if (await click(`#panelCard [data-action="tab"][data-v="${t}"]`)) { await sleep(400); await check('10-music-' + t); } }
  await click('#panelCard [data-action="tab"][data-v="songs"]'); await sleep(300);
  if (await click('#panelCard [data-action="newsong"]')) { await sleep(500); await check('11-song-editor'); }
  await open('20-industry-me', 'industry');
  for (const t of ['rank', 'charts', 'news', 'inbox', 'biz', 'search']) { if (await click(`#panelCard [data-action="tab"][data-v="${t}"]`)) { await sleep(500); await check('20-industry-' + t); } }
  if (await click('#panelCard [data-action="tab"][data-v="rank"]')) { await sleep(500); if (await click('#panelCard [data-action="artist"]')) { await sleep(500); await check('21-artist-profile'); } }
  await open('30-phone-home', 'phone');
  for (const a of ['contacts', 'clout', 'calendar', 'bank', 'homes', 'biz', 'travel', 'family', 'garage', 'shows', 'videos', 'awards']) await open('30-phone-' + a, 'phone', a);
  await open('31-battles', 'battles'); await open('32-hotel', 'hotel'); await open('33-furniture', 'furniture');
  await open('40-map', 'map'); await open('41-menu', 'menu'); await open('42-settings', 'menu', 'settings');
  await closeAll(); await page.keyboard.press('KeyI').catch(() => {}); await sleep(400); if (touch) await ev(() => document.querySelector('#hudbtns [data-act="inventory"], #hudbtns button:nth-child(4)')?.click()); await sleep(300); await check('43-bag');
  await open('50-dealer-used', 'dealer', 'used'); await open('51-dealer-luxury', 'dealer', 'luxury'); await open('52-gas', 'gas'); await open('53-mechanic', 'mechanic');
  await open('54-gunstore', 'gun'); await open('55-jeweler', 'jeweler'); await open('56-hospital', 'hospital'); await open('57-police', 'police');
  await ev(() => { const r = window.__rm; r.cal.advance(((21 * 60 - r.cal.minuteOfDay()) + 1440) % 1440); }); await open('58-trap', 'trap');
  await closeAll(); await ev(() => window.__rm.open.court([{ type: 'robbery' }], () => {})); await sleep(450); await check('59-court');
  await closeAll();
  // Outdoors: HUD, gun drawn, wanted, driving
  await ev(() => { const r = window.__rm; if (r.R.interior) r.exitInterior(); r.cal.advance(((12 * 60 - r.cal.minuteOfDay()) + 1440) % 1440); }); await sleep(1500);
  await check('60-outside');
  await ev(() => { const r = window.__rm, c = r.game.state.combat; c.equipped = 'pistol'; c.drawn = true; r.street.refreshHeld(true); r.crime.ensureCrime ? 0 : 0; }); await sleep(600); await check('61-armed');
  await ev(() => { const r = window.__rm; r.crime.addWanted ? r.crime.addWanted(2) : (r.game.state.crime.wanted = 2); }); await sleep(600); await check('62-wanted');
  await ev(() => { const r = window.__rm, c = r.game.state.combat; c.drawn = false; r.street.refreshHeld(true); r.game.state.crime.wanted = 0; });
  // a car: buy at dealer, get in
  await ev(() => { const r = window.__rm; const d = r.R.city.interactables.find((i) => i.dealer === 'used'); r.R.player.place(d.x, 0, d.z, d.ry); }); await sleep(300);
  await ev(() => window.__rm.open.dealer('used')); await sleep(400); await click('#panel [data-action="buy"]'); await sleep(400); await closeAll();
  await ev(() => { const r = window.__rm, p = r.game.state.garage.cars[0].pos; r.R.player.place(p.x + 2.2, 0, p.z, 0); }); await sleep(400);
  if (touch) await click('#tbtns [data-act="interact"]'); else await page.keyboard.press('KeyE'); await sleep(800);
  await check('63-driving');
  if (touch) await click('#tbtns [data-act="interact"]'); else await page.keyboard.press('KeyE'); await sleep(600);
  // Club + stage + prison interiors
  await ev(() => { const r = window.__rm; r.cal.advance(((23 * 60 - r.cal.minuteOfDay()) + 1440) % 1440); }); 
  await ev(() => window.__rm.enterInterior('prison')); await sleep(1200); await check('70-prison');
  await ev(() => window.__rm.exitInterior()); await sleep(800);
  await check('71-night-outside');
  console.log(`== ${MODE}: ${issues.length} layout issues`); for (const i of issues) console.log(i);
  console.log('errors', JSON.stringify(errors.slice(0, 8)));
  await b.close();
})();
