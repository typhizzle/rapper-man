// Phase 2 end-to-end: studio, AI writer (stubbed), beats, recording, release, sim, diss/beef, import, save/reload.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function wav(path) { const sr = 8000, n = sr * 2, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), 44 + i * 2); fs.writeFileSync(path, b); }
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    const bars = (w) => Array.from({ length: 16 }, (_, i) => `${w} line number ${i + 1} riding through the city with the windows down`);
    const sample = async () => ({ text: '' }); sample.json = async (prompt) => { window.__lastPrompt = prompt; return { title: 'Stub Anthem', sections: [{ type: 'verse', bars: bars('verse') }, { type: 'hook', bars: ['hook one we up tonight', 'hook two we fly tonight', 'hook three we up tonight', 'hook four we fly tonight'] }] }; };
    const tts = { speak: async (lines) => { window.__spoken = lines; }, stop() {}, onLine() { return () => {}; } };
    window.claude = { use: async (n) => (n === 'sample' ? sample : n === 'tts' ? tts : null) };
  });
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Studio Tester');
  await page.click('[data-tab="start"]'); await page.click('[data-home="studioapt"]');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1200);
  const ev = (f, a) => page.evaluate(f, a);
  // Open music with N (at home with gear -> home setup)
  await page.keyboard.press('KeyN'); await page.waitForSelector('.studio'); await sleep(300);
  console.log('place:', (await page.textContent('.st-head small')).split('·')[0].trim());
  // New song, write it by hand
  await page.click('[data-action="newsong"]'); await page.waitForSelector('.barIn');
  const inputs = await page.$$('.barIn');
  for (let i = 0; i < inputs.length; i++) await inputs[i].fill(`bar ${i + 1} I been working every night to get it right for the family`);
  console.log('word count:', await page.textContent('#sWC'));
  await page.screenshot({ path: OUT + '/40-editor.png' });
  // Get a free beat
  await page.click('[data-action="tab"][data-v="beats"]'); await page.click('[data-action="producer"][data-id="free"]');
  await page.click('[data-action="beatplay"] >> nth=0'); await sleep(600);
  const playing = await ev(() => !!document.querySelector('.studio') && [...document.querySelectorAll('[data-action="beatplay"]')].some((b) => b.textContent.includes('■')));
  console.log('beat preview playing:', playing);
  await page.click('[data-action="buybeat"] >> nth=0'); await sleep(200);
  console.log('busy msg:', await page.textContent('.st-busy').catch(() => ''));
  // Back to song, choose beat, record
  await page.click('[data-action="tab"][data-v="songs"]'); await page.click('[data-action="open"] >> nth=0');
  await page.selectOption('#sBeat', { index: 1 }); await sleep(200);
  await page.click('[data-action="record"]'); await sleep(300);
  console.log('record:', await page.textContent('.st-busy'));
  // AI writer on a second song (stubbed Claude)
  await page.click('[data-action="tab"][data-v="songs"]'); await page.click('[data-action="newsong"]');
  await page.click('[data-action="write"]'); await page.click('[data-action="topic"][data-k="heartbreak"]'); await page.click('[data-action="dowrite"]');
  await page.waitForSelector('.barIn'); await sleep(300);
  console.log('AI writer:', await page.inputValue('#sTitle'), '|', await page.textContent('#sWC'), '| prompt mentions Heartbreak:', await ev(() => /Heartbreak/.test(window.__lastPrompt)));
  await page.screenshot({ path: OUT + '/41-ai-song.png' });
  await page.selectOption('#sBeat', { index: 1 });
  await page.click('[data-action="demo"]'); await sleep(300);
  console.log('demo vocal lines sent:', await ev(() => (window.__spoken || []).length));
  // Diss target on this song, record it
  await page.selectOption('#sDiss', { label: await ev(() => [...document.querySelectorAll('#sDiss option')].find((o) => /Pork the 3rd/.test(o.textContent)).textContent) }); await page.click('[data-action="record"]'); await sleep(200);
  // Release both as singles (first the hand-written one)
  for (const n of [0, 1]) {
    await page.click('[data-action="tab"][data-v="release"]'); await sleep(150);
    const boxes = await page.$$('.rSong'); const unreleased = [];
    for (const b of boxes) { const t = await b.evaluate((el) => el.closest('label').textContent); if (!/already out/.test(t)) unreleased.push(b); }
    await unreleased[0].check(); await page.selectOption('#rType', 'single'); await page.selectOption('#rPromo', '50');
    await page.click('[data-action="dorelease"]'); await sleep(300);
    console.log('release', n + 1, ':', await page.textContent('.st-busy').catch(() => (page.textContent('#rMsg'))));
  }
  await page.screenshot({ path: OUT + '/42-release.png' });
  // Sim 2 weeks resting
  await page.click('[data-action="tab"][data-v="sim"]'); await page.selectOption('#simDays', '14'); await page.check('input[name="simFocus"][value="rest"]'); await page.click('[data-action="dosim"]'); await sleep(400);
  const simTxt = await page.textContent('.st-body'); console.log('sim result:', simTxt.replace(/\s+/g, ' ').slice(0, 260));
  await page.screenshot({ path: OUT + '/43-sim.png' });
  // Beef tab
  await page.click('[data-action="tab"][data-v="beef"]'); await sleep(200);
  console.log('beef:', (await page.textContent('.st-body')).replace(/\s+/g, ' ').slice(0, 400));
  const hasTrack = await page.$('[data-action="listen"]');
  if (hasTrack) { await hasTrack.click(); await page.click('[data-action="npcwrite"]'); await sleep(400); console.log('npc diss lyrics loaded:', !!(await page.$('.lyr'))); await page.screenshot({ path: OUT + '/44-npc-diss.png' }); }
  // Career + genres
  await page.click('[data-action="tab"][data-v="career"]'); console.log('career:', (await page.textContent('.stats4')).replace(/\s+/g, ' '));
  await page.click('[data-action="tab"][data-v="genres"]'); console.log('genres top3:', (await page.$$eval('table.gt tr', (r) => r.slice(1, 4).map((x) => x.textContent.replace(/\s+/g, ' ').trim()))).join(' | '));
  await page.screenshot({ path: OUT + '/45-genres.png' });
  // Import a WAV
  wav(OUT + '/test.wav');
  await page.click('[data-action="tab"][data-v="songs"]'); await page.setInputFiles('#stImport', OUT + '/test.wav'); await page.waitForSelector('#sTitle'); await sleep(300);
  console.log('imported:', await page.inputValue('#sTitle'), (await page.textContent('.studio .grid2')).includes('test.wav'));
  // Save + reload keeps everything
  const before = await ev(() => ({ songs: __rm.game.state.music.songs.length, rels: __rm.game.state.music.releases.length, streams: __rm.game.state.career.totalStreams, beefs: __rm.game.state.beef.beefs.length }));
  await page.keyboard.press('Escape'); await ev(() => __rm.saveNow('test')); await sleep(400);
  await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="continue"]'); await sleep(1500);
  const after = await ev(() => ({ songs: __rm.game.state.music.songs.length, rels: __rm.game.state.music.releases.length, streams: __rm.game.state.career.totalStreams, beefs: __rm.game.state.beef.beefs.length }));
  console.log('save/reload:', JSON.stringify(before) === JSON.stringify(after) ? 'MUSIC SAVE PASS' : 'MUSIC SAVE FAIL', JSON.stringify(after));
  const blobOk = await ev(async () => { const x = __rm.game.state.music.songs.find((q) => q.imported); const { getAudio } = await import('/src/music/audiostore.js'); return !!(await getAudio(x.imported.key)); });
  console.log('imported audio still on device after reload:', blobOk);
  console.log('errors', errors.slice(0, 8));
  await browser.close();
})();
