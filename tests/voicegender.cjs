// Voice gender: male characters get male device voices, female get female, for all four styles; the switch overrides; it saves.
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await b.newContext(devices['iPhone 13'])).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const V = ['Samantha', 'Daniel', 'Karen', 'Aaron', 'Moira', 'Fred', 'Tessa', 'Arthur'].map((n) => ({ name: n, lang: 'en-US', voiceURI: n, default: false, localService: true }));
    speechSynthesis.getVoices = () => V; window.__said = []; window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    speechSynthesis.speak = (u) => { window.__said.push({ voice: u.voice && u.voice.name, pitch: Math.round(u.pitch * 100) / 100 }); setTimeout(() => { u.onstart && u.onstart(); u.onend && u.onend(); }, 30); };
  });
  await page.goto('http://localhost:8765/index.html?nointro'); await page.waitForSelector('#title:not(.hidden)'); await sleep(800);
  await page.evaluate(() => [...document.querySelectorAll('#title button')].find((x) => /New career/.test(x.textContent)).click()); await sleep(1500);
  const FEM = ['Samantha', 'Karen', 'Moira', 'Tessa'];
  const play = async () => { const out = []; for (const v of ['buttery', 'airy', 'glassy', 'rounded']) { await page.click(`#cfields button[data-k="voice"][data-v="${v}"]`); await page.evaluate(() => { window.__said = []; }); await page.click('#cfields button[data-preview]'); await sleep(250); out.push(await page.evaluate(() => window.__said[0])); } return out; };
  const vg = () => page.evaluate(() => document.querySelector('#cfields button[data-k="voiceGender"].on')?.dataset.v);
  ok((await vg()) === 'male', 'male character starts with Male voice type');
  let r = await play(); console.log('male:', JSON.stringify(r), await page.textContent('#vPrevMsg'));
  ok(r.every((x) => x && x.voice && !FEM.includes(x.voice)), 'all four styles use male voices');
  ok(new Set(r.map((x) => x.voice + x.pitch)).size === 4, 'the four styles sound different');
  await page.click('#cfields button[data-k="gender"][data-v="female"]'); await sleep(200);
  ok((await vg()) === 'female', 'picking Female switches the voice type');
  r = await play(); console.log('female:', JSON.stringify(r));
  ok(r.every((x) => x && FEM.includes(x.voice)), 'all four styles use female voices');
  await page.click('#cfields button[data-k="voiceGender"][data-v="male"]'); await sleep(200);
  r = await play(); ok(r.every((x) => x && !FEM.includes(x.voice)), 'switch overrides: female character, male voice');
  await page.fill('#f_artistName', 'Voice G'); await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
  const saved = await page.evaluate(() => window.__rm.game.state.player.voiceGender); ok(saved === 'male', 'voice type saved: ' + saved);
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  console.log(fail ? `VOICEGENDER FAIL (${fail})` : 'VOICEGENDER DONE'); await b.close();
})();
