// Release rules: first-song bonus, 5 recordings / 10 singles a day, EP 3-12, album 8-50, deluxe editions,
// singles-per-week and albums-per-year fatigue, 100-songs-a-year fatigue.
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Rel Test');
  await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
  const r = await page.evaluate(() => {
    const M = window.__rm.music, s = window.__rm.game.state, cal = window.__rm.cal, out = {};
    s.finances.cash = 1e6; s.home.gear = true;
    const mk = (n) => { const x = M.newSong('Song ' + n, 'trap'); x.sections[0].bars = Array(16).fill('I came up from the bottom with a dream and a plan tonight'); const b = M.ensureMusic().beats[0]; if (b) x.beatId = b.id; return x; };
    const day0 = cal.dayIndex(); const rec = (x) => { s.needs.energy = 100; s.calendar.minutes = day0 * 1440 + 8 * 60; return M.record(x, 'home'); };
    // daily recording limit
    if (!M.ensureMusic().beats.length) { /* free beat for tests */ M.ownBeat({ id: 'tb', name: 'Test beat', genre: 'trap', bpm: 140, quality: 0.6, producerId: 'free', price: 0 }); }
    const songs = []; for (let i = 0; i < 6; i++) songs.push(mk(i));
    out.recs = songs.map((x) => rec(x).ok);
    out.recMsg = M.canRecord(songs[5], 'home');
    // first single: bonus
    const r1 = M.releaseMusic({ type: 'single', title: 'One', songIds: [songs[0].id] }); out.firstMsg = r1.msg; out.bonus = songs[0].stats.bonus;
    // second single: no bonus
    M.releaseMusic({ type: 'single', title: 'Two', songIds: [songs[1].id] }); out.noBonus = !songs[1].stats.bonus;
    // fake recorded songs fast
    const fake = (n) => { const a = []; for (let i = 0; i < n; i++) { const x = mk('f' + i); x.recorded = { day: cal.dayIndex(), studio: 'home', mix: 0.6, live: true }; x.quality = 0.5; x.status = 'recorded'; a.push(x); } return a; };
    // 10 singles a day
    cal.advance(1440); const ten = fake(11); out.singles = ten.map((x) => M.releaseMusic({ type: 'single', title: x.title, songIds: [x.id] }).ok);
    out.singleMsg = M.canRelease('single', [ten[10].id], 0);
    // EP / album sizes
    out.ep2 = M.canRelease('ep', fake(2).map((x) => x.id), 0); out.ep12 = M.canRelease('ep', fake(12).map((x) => x.id), 0); out.ep13 = M.canRelease('ep', fake(13).map((x) => x.id), 0);
    const al = fake(50); out.al50 = M.canRelease('album', al.map((x) => x.id), 0); out.al51 = M.canRelease('album', fake(51).map((x) => x.id), 0);
    const alb = M.releaseMusic({ type: 'album', title: 'Big One', songIds: al.slice(0, 10).map((x) => x.id) });
    // deluxe: same songs plus new ones
    const extra = fake(3); const dx = M.releaseMusic({ type: 'deluxe', songIds: extra.map((x) => x.id), baseId: alb.rel.id });
    out.deluxe = dx.ok && dx.rel.songIds.length === 13 && dx.rel.title === 'Big One (Deluxe)';
    out.deluxeDup = M.canRelease('deluxe', [al[0].id], 0, alb.rel.id);
    // singles in a week: past 30 → fans want an album
    let lastMsg = ''; for (let d = 0; d < 3; d++) { cal.advance(1440); for (const x of fake(10)) lastMsg = M.releaseMusic({ type: 'single', title: x.title, songIds: [x.id] }).msg; }
    out.weekSingles = M.singlesThisWeek(); out.weekMsg = lastMsg; out.weekKf = M.kindFatigue('single');
    // albums in a year past 6
    let aMsg = ''; for (let i = 0; i < 6; i++) { cal.advance(1440); aMsg = M.releaseMusic({ type: 'album', title: 'A' + i, songIds: fake(8).map((x) => x.id) }).msg; }
    out.albums = M.albumsThisYear(); out.albumMsg = aMsg; out.albumKf = M.kindFatigue('album');
    out.yearSongs = M.songsThisYear(); out.yearFat = M.fatigue(); out.fat99 = M.fatigue(99); out.fat120 = M.fatigue(120);
    return out;
  });
  console.log(JSON.stringify(r).slice(0, 900));
  ok(r.recs.slice(0, 5).every(Boolean) && !r.recs[5] && /5 songs today/.test(r.recMsg), '5 recordings a day, 6th blocked');
  ok(r.bonus && r.bonus.streams === 500 && r.bonus.likes === 10 && /first song/i.test(r.firstMsg), 'first song gets 500 plays + 10 likes');
  ok(r.noBonus, 'second song gets no bonus');
  ok(r.singles.slice(0, 10).every(Boolean) && !r.singles[10] && /EP or an album/.test(r.singleMsg), '10 singles a day, 11th blocked');
  ok(/3–12/.test(r.ep2) && r.ep12 === '' && /3–12/.test(r.ep13), 'EP is 3-12 songs');
  ok(r.al50 === '' && /8–50/.test(r.al51), 'album up to 50 songs');
  ok(r.deluxe && /already on the album/.test(r.deluxeDup), 'deluxe = album songs + new ones');
  ok(r.weekSingles > 30 && r.weekKf < 1 && /want to see you put together an EP or an album/.test(r.weekMsg), 'over 30 singles a week: fans want an album');
  ok(r.albums > 6 && r.albumKf < 1 && /worn out on albums/.test(r.albumMsg), 'over 6 albums a year: fatigue');
  ok(r.fat99 === 1 && r.fat120 < 1 && r.fat120 >= 0.35, 'yearly fatigue starts at 100 songs');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); console.log(fails ? `RELEASES FAIL (${fails})` : 'RELEASES DONE');
})();
