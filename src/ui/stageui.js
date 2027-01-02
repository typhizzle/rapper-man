// Screens for Phase 5: booking shows and tours, performing (rhythm game) or simming them,
// shooting music videos, rap battles, and the awards. Opened from the phone, the stage door
// and the battle venue door.
import { game } from '../core/state.js';
import * as cal from '../systems/calendar.js';
import { money } from '../systems/economy.js';
import { CITIES } from '../data/cities.js';
import * as shows from '../systems/shows.js';
import * as vids from '../systems/videos.js';
import * as bat from '../systems/battles.js';
import * as awards from '../systems/awards.js';
import * as music from '../systems/music.js';
import * as P from '../industry/population.js';
import * as ind from '../industry/industry.js';
import { runStage } from './rhythm.js';
import { openConcert, closeConcert } from '../world/concert.js';
import * as agents from '../systems/agents.js';
import { openPanel, closePanel, esc } from './panels.js';
import { toast } from './hud.js';
import { openArtist } from './industryui.js';

let ctx = {};
export function initStage(c) { ctx = c; }
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const released = () => game.state.music.songs.filter((x) => x.releaseId);
const day = (d) => `${cal.formatDate(d * 1440)}`;
const save = () => ctx.save && ctx.save();

// ---------------- shows ----------------
export function openShows(view = 'book', arg) {
  const s = game.state; shows.ensureShows(s);
  const tabs = `<div class="row tight">${[['book', 'Book a show'], ['upcoming', `Upcoming (${shows.upcoming().length})`], ['tour', 'Plan a tour'], ['rehearse', 'Rehearse'], ['history', 'Past shows']].map(([v, n]) => `<button class="${v === view ? 'gold' : ''}" data-action="v" data-v="${v}">${n}</button>`).join('')}</div>`;
  const songs = released();
  const setPick = songs.length ? `<p class="muted">Setlist (released songs):</p><div class="row tight">${songs.slice(-10).map((x, i) => `<label class="chk"><input type="checkbox" class="setl" value="${x.id}" ${i >= songs.slice(-10).length - 3 ? 'checked' : ''}> ${esc(x.title)}</label>`).join('')}</div>` : '<p class="hint">Release at least one song before you book shows.</p>';
  let body = '';
  if (view === 'book') {
    const offs = shows.offers();
    body = `<p class="muted">Shows in ${esc(CITIES[s.cityId].name)} for the next two weeks. Doors at 9 PM. Perform live at the stage (pink ★ on the map) or sim it from Upcoming. Missing a show hurts your reputation.</p>${setPick}
      <div class="list">${offs.map((o, i) => { const est = shows.expectedSales(o.v, o.cityId); return `<div class="item"><div><b>${esc(o.v.name)}</b> · ${day(o.day)}<small>${esc(o.v.blurb)} · capacity ${fmt(o.v.cap)}${o.v.ticket ? ` · tickets ${money(o.v.ticket)} · about ${fmt(est)} expected` : o.v.fee ? ` · fee ${money(o.v.fee)}` : ''}${o.v.cost ? ` · production ${money(o.v.cost)}` : ''}</small></div>${o.why ? `<span class="muted">${esc(o.why)}</span>` : `<button data-action="book" data-i="${i}">Book</button>`}</div>`; }).join('')}</div>`;
    return render(tabs + body, (a, ds) => {
      if (a !== 'book') return; const o = offs[Number(ds.i)];
      const set = [...document.querySelectorAll('.setl:checked')].map((c) => c.value);
      const r = shows.book(o.v.id, o.cityId, o.day, o.v.ticket, set); toast(r.msg, 4500); if (r.ok) { save(); openShows('upcoming'); }
    });
  }
  if (view === 'upcoming') {
    const up = shows.upcoming();
    body = `<div class="list">${up.map((b) => { const v = shows.venue(b.venue), now = b.day === cal.dayIndex(), here = b.cityId === s.cityId; return `<div class="item"><div><b>${esc(v.name)}</b> · ${esc(CITIES[b.cityId].name)} · ${day(b.day)}${now ? ' <span class="tag">TONIGHT</span>' : ''}${b.tourId ? ' <span class="tag">tour</span>' : ''}<small>${fmt(b.sold)} tickets sold · setlist: ${b.setlist.map((id) => esc(s.music.songs.find((x) => x.id === id)?.title || '?')).join(', ')}</small></div>
      ${now && (here || b.tourId) && shows.isShowTime(b) ? `<button class="gold" data-action="live" data-id="${b.id}">Perform live</button>` : ''}${now ? `<button data-action="sim" data-id="${b.id}">Sim the show</button>` : `<button class="ghost" data-action="cancel" data-id="${b.id}">Cancel</button>`}</div>`; }).join('') || '<p class="muted">Nothing booked.</p>'}</div>
      <p class="hint">On show day: from 8 PM, perform live at the stage (or anywhere while on tour), or sim it. Simmed shows go a bit worse than a great live set.</p>`;
    return render(tabs + body, (a, ds) => {
      const b = shows.ensureShows().booked.find((x) => x.id === ds.id); if (!b) return;
      if (a === 'cancel') { if (!confirm('Cancel this show?')) return; toast(shows.cancel(b.id).msg); save(); return openShows('upcoming'); }
      if (a === 'sim') { const r = shows.simShow(b); save(); return showResult(b, r); }
      if (a === 'live') { closePanel(); return performShow(b); }
    });
  }
  if (view === 'tour') {
    const opts = shows.VENUES.filter((v) => v.ticket && !shows.canPlay(v));
    body = `<p class="muted">A tour books shows every other night at one venue size across cities. You pay travel and crew up front; tickets and merch pay out per show. On tour you perform wherever you are.</p>${setPick}
      <div class="row tight"><select id="tVen">${opts.map((v) => `<option value="${v.id}">${esc(v.name)} (cap ${fmt(v.cap)})</option>`).join('')}</select>
      <select id="tPer">${[1, 2, 3].map((n) => `<option value="${n}">${n} show${n > 1 ? 's' : ''} per city</option>`).join('')}</select>
      <select id="tStart">${[3, 7, 14, 21].map((n) => `<option value="${n}">Start in ${n} days</option>`).join('')}</select></div>
      <div class="row tight">${Object.keys(CITIES).map((c) => `<label class="chk"><input type="checkbox" class="tcity" value="${c}" checked> ${esc(CITIES[c].name)}</label>`).join('')}</div>
      <div class="row">${opts.length ? '<button class="gold" data-action="tour">Book the tour</button>' : '<span class="muted">Tours unlock once you can sell tickets at a local venue.</span>'}</div>
      <h3>Your tours</h3><div class="list">${shows.ensureShows().tours.slice().reverse().map((t) => `<div class="item"><div><b>${esc(shows.venue(t.venue).name)} tour</b><small>${t.shows} shows · ${t.cities.map((c) => esc(CITIES[c].name)).join(', ')} · ${day(t.start)} – ${day(t.end)}</small></div></div>`).join('') || '<p class="muted">None yet.</p>'}</div>`;
    return render(tabs + body, (a) => {
      if (a !== 'tour') return;
      const cities = [...document.querySelectorAll('.tcity:checked')].map((c) => c.value), set = [...document.querySelectorAll('.setl:checked')].map((c) => c.value);
      const v = shows.venue(document.getElementById('tVen').value);
      const r = shows.planTour(v.id, cities, Number(document.getElementById('tPer').value), v.ticket, set, cal.dayIndex() + Number(document.getElementById('tStart').value));
      toast(r.msg, 5000); if (r.ok) { save(); openShows('upcoming'); }
    });
  }
  if (view === 'rehearse') {
    body = `<p class="muted">Practice any released song in the rhythm game. No crowd and no pay, but your stage skill goes up, which also helps simmed shows.</p><div class="list">${songs.slice().reverse().map((x) => `<div class="item"><div><b>${esc(x.title)}</b></div><button data-action="reh" data-id="${x.id}">Rehearse</button></div>`).join('') || '<p class="hint">Release a song first.</p>'}</div>`;
    return render(tabs + body, (a, ds) => { if (a !== 'reh') return; const x = s.music.songs.find((y) => y.id === ds.id); if (x) { closePanel(); rehearse(x); } });
  }
  const hist = shows.ensureShows().history.slice().reverse();
  body = `<div class="list">${hist.map((b) => `<div class="item"><div><b>${esc(shows.venue(b.venue).name)}</b> · ${esc(CITIES[b.cityId].name)} · ${day(b.day)}<small>${b.status === 'missed' ? 'MISSED' : `${b.result.grade || ''} ${b.result.live ? '(live)' : '(simmed)'} · ${fmt(b.result.sold)} people · ${money(b.result.net + b.result.merch)} · +${fmt(b.result.newFans)} fans`}</small></div></div>`).join('') || '<p class="muted">No shows yet.</p>'}</div>`;
  return render(tabs + body, () => {});
  function render(html, on) {
    openPanel(`<h2>🎤 Shows</h2>${html}<div class="row"><button class="ghost" data-action="close">Close</button></div>`, (a, ds) => { if (a === 'v') return openShows(ds.v); on(a, ds); }, null, { wide: true, plain: true });
  }
}
function showResult(b, r) {
  const v = shows.venue(b.venue);
  openPanel(`<h2>${esc(v.name)} — ${esc(r.grade || '')}</h2><p>${fmt(r.sold)} ${v.ticket ? 'tickets sold' : 'people in the crowd'} · ${r.live ? 'performed live' : 'simmed'}</p>
    <div class="list"><div class="item"><div>Show pay (after venue, production${game.state.agent ? ', agent' : ''})</div><b>${money(r.net)}</b></div><div class="item"><div>Merch</div><b>${money(r.merch)}</b></div><div class="item"><div>New fans</div><b>+${fmt(r.newFans)}</b></div></div>
    <div class="row"><button class="gold" data-action="close">Nice</button></div>`, () => {});
}
// Perform: pick the set (up to 4 songs), then play each one in the rhythm game on a live 3D stage.
// The show grade is the average. With an agent, they suggest how many songs and which ones.
const tilesMode = () => document.body.classList.contains('touch') && (game.state.settings.rhythmTiles !== false);
const SET_SIZE = { openmic: 1, local: 2, block: 3, underground: 3, regional: 4, festival: 4, hall: 4, arena: 4, stadium: 4 };
const MAX_SET = 4;
const songPull = (x) => (x.stats ? (x.stats.total || 0) + (x.stats.peakDaily || 0) * 30 : 0) + (x.quality || 50) * 10;
// The agent's pick: the songs fans know best, opening with the newest one if it's doing well.
export function recommendSet(b) {
  const songs = released().slice(), n = Math.min(SET_SIZE[b.venue] || 3, songs.length);
  const best = songs.sort((p, q) => songPull(q) - songPull(p)).slice(0, n);
  return { n, ids: best.map((x) => x.id) };
}
function stageLook() { return { quality: (game.state.settings.quality === 'auto' ? (document.body.classList.contains('touch') ? 'low' : 'medium') : game.state.settings.quality), touch: tilesMode() }; }
export function performShow(b) {
  // Concert minigame turned off in Settings: the show plays itself from your stage skill
  if (game.state.settings.rhythmGame === false) { const r = shows.simShow(b); save(); ctx.afterShow && ctx.afterShow(); return showResult(b, r); }
  pickSet(b);
}
function pickSet(b, chosen) {
  const s = game.state, v = shows.venue(b.venue), ag = agents.current(), rec = recommendSet(b);
  const songs = released().slice().sort((p, q) => songPull(q) - songPull(p));
  const sel = chosen || (ag ? rec.ids : b.setlist.filter((id) => songs.some((x) => x.id === id)).slice(0, MAX_SET));
  if (!sel.length && songs.length) sel.push(songs[0].id);
  const tip = ag ? `<p class="hint"><b>${esc(ag.name)}</b>: "For ${esc(v.name)}, do ${rec.n} song${rec.n > 1 ? 's' : ''}: ${rec.ids.map((id) => esc(songs.find((x) => x.id === id).title)).join(', ')}. Those are the ones they know."</p>`
    : `<p class="hint">Pick up to ${MAX_SET} songs. Hire an agent and they'll recommend a set for each venue.</p>`;
  openPanel(`<h2>🎤 Set list: ${esc(v.name)}</h2><p class="muted">${esc(CITIES[b.cityId].name)} · about ${fmt(b.sold)} people · you're on at 9 PM</p>${tip}
    <div class="list">${songs.map((x) => { const i = sel.indexOf(x.id); return `<div class="item"><div><b>${i >= 0 ? `${i + 1}. ` : ''}${esc(x.title)}</b><small>${fmt(x.stats ? x.stats.total : 0)} streams${rec.ids.includes(x.id) && ag ? ' · agent pick' : ''}</small></div><button class="${i >= 0 ? 'gold' : ''}" data-action="tog" data-id="${x.id}">${i >= 0 ? 'In the set' : 'Add'}</button></div>`; }).join('')}</div>
    <div class="row">${ag ? '<button data-action="rec">Use agent\'s set</button>' : ''}<button class="gold" data-action="go" ${sel.length ? '' : 'disabled'}>Start the show (${sel.length} song${sel.length === 1 ? '' : 's'})</button><button data-action="sim">Sim it instead</button><button class="ghost" data-action="close">Not yet</button></div>`,
  (a, ds) => {
    if (a === 'tog') { const k = sel.indexOf(ds.id); if (k >= 0) sel.splice(k, 1); else if (sel.length < MAX_SET) sel.push(ds.id); else toast(`A set is up to ${MAX_SET} songs. Take one out first.`); return pickSet(b, sel); }
    if (a === 'rec') return pickSet(b, rec.ids.slice());
    if (a === 'sim') { closePanel(); const r = shows.simShow(b); save(); ctx.afterShow && ctx.afterShow(); return showResult(b, r); }
    if (a === 'go') { closePanel(); b.setlist = sel.slice(); return playSet(b, sel); }
  }, null, { wide: true, plain: true });
}
function playSet(b, ids) {
  const s = game.state, v = shows.venue(b.venue), set = ids.map((id) => s.music.songs.find((x) => x.id === id)).filter(Boolean).slice(0, MAX_SET);
  const grades = [];
  openConcert(b.venue, s.player.appearance, stageLook());
  const next = (k) => {
    if (k >= set.length) {
      closeConcert();
      const avg = grades.reduce((a, g) => a + g.pct, 0) / grades.length;
      const grade = grades.some((g) => g.quit) && grades.length < set.length ? 'Terrible' : (avg >= 92 ? 'Perfect' : avg >= 82 ? 'Great' : avg >= 68 ? 'Good' : avg >= 50 ? 'Average' : avg >= 30 ? 'Poor' : 'Terrible');
      const r = shows.liveResult(b, grade); save(); ctx.afterShow && ctx.afterShow(); return showResult(b, { ...r, grade, live: true });
    }
    const x = set[k];
    runStage({ song: x, beat: music.beatOf(x), title: `${x.title} (${k + 1}/${set.length})`, venue: `${v.name} · ${CITIES[b.cityId].name} · ${fmt(b.sold)} people`, easy: !!s.settings.rhythmEasy, tiles: tilesMode(), difficulty: s.settings.rhythmDiff || 'normal', seconds: set.length > 1 ? 45 : 60,
      onDone: (res) => { grades.push(res); if (res.quit) return next(set.length); next(k + 1); } });
  };
  next(0);
}
// Rehearse any released song at home or the studio (no crowd, no pay).
export function rehearse(x) {
  const s = game.state;
  openConcert('rehearsal', s.player.appearance, stageLook());
  runStage({ song: x, beat: music.beatOf(x), title: `${x.title} — rehearsal`, venue: 'Practice', easy: !!s.settings.rhythmEasy, tiles: tilesMode(), difficulty: s.settings.rhythmDiff || 'normal', seconds: 45, onDone: (r) => { closeConcert(); if (r.quit) return; const d = cal.dayIndex(); s.career.rehDay = s.career.rehDay === d ? d : (s.career.rehN = 0, d); s.career.rehN = (s.career.rehN || 0) + 1; if (s.career.rehN > 3) return toast(`Rehearsal: ${r.grade} (${r.pct}%). You've practiced enough today; rest and come back tomorrow.`, 4000); s.career.skill = Math.min(1, (s.career.skill || 0.3) + (r.pct > 70 ? 0.004 : 0.002)); save(); toast(`Rehearsal: ${r.grade} (${r.pct}%). Your stage skill improves a little.`, 4000); } });
}

// ---------------- videos ----------------
export function openVideos() {
  const s = game.state; vids.ensureVideos(s);
  const songs = s.music.songs.filter((x) => x.recorded && !s.videos.some((v) => v.songId === x.id));
  const sel = (id, arr, f) => `<select id="${id}">${arr.map(f).join('')}</select>`;
  openPanel(`<h2>🎬 Music videos</h2><p class="muted">A good video lifts a song's streams and brings views (and a little ad money) for weeks. Better directors only work with bigger artists.</p>
    ${songs.length ? `<div class="statcard"><div class="row tight">${sel('vSong', songs, (x) => `<option value="${x.id}">${esc(x.title)}${x.releaseId ? '' : ' (unreleased)'}</option>`)}
      ${sel('vDir', vids.DIRECTORS, (d) => `<option value="${d.id}">${esc(d.name)} — ${money(d.fee)}</option>`)}
      ${sel('vLoc', vids.LOCATIONS, (l) => `<option value="${l.id}">${esc(l.name)} — ${money(l.cost)}</option>`)}
      ${sel('vSty', vids.STYLES, (x) => `<option value="${x.id}">${esc(x.name)}</option>`)}
      ${sel('vExt', vids.EXTRAS, ([n, t]) => `<option value="${n}">${t}</option>`)}
      ${sel('vPro', vids.PRODUCTION, ([n, t]) => `<option value="${n}">${t} — ${money(n)}</option>`)}</div>
      <p id="vQuote" class="muted"></p><div class="row"><button class="gold" data-action="shoot">Shoot it (takes the day)</button></div></div>` : '<p class="hint">Record a song first.</p>'}
    <h3>Your videos</h3><div class="list">${s.videos.slice().reverse().map((v) => `<div class="item"><div><b>${esc(v.title)}</b>${v.viral ? ' <span class="tag">viral</span>' : ''}<small>${fmt(v.views)} views · quality ${Math.round(v.quality * 100)} · ${esc(v.director)} · ${esc(v.location)} · ${esc(v.style)} · ${money(v.cost)}</small></div></div>`).join('') || '<p class="muted">No videos yet.</p>'}</div>
    <div class="row"><button class="ghost" data-action="close">Close</button></div>`, (a) => {
    if (a !== 'shoot') return;
    const o = opts(), r = vids.shoot(document.getElementById('vSong').value, o); toast(r.msg, 5000); if (r.ok) { save(); openVideos(); }
  }, null, { wide: true, plain: true });
  const opts = () => ({ director: document.getElementById('vDir').value, location: document.getElementById('vLoc').value, style: document.getElementById('vSty').value, extras: Number(document.getElementById('vExt').value), production: Number(document.getElementById('vPro').value) });
  const upd = () => { const q = document.getElementById('vQuote'); if (!q) return; const Q = vids.quote(opts()), err = vids.canShoot(document.getElementById('vSong').value, opts()); q.textContent = `Total ${money(Q.cost)}${err ? ` — ${err}` : ''}`; };
  document.querySelectorAll('#panelCard select').forEach((e) => e.addEventListener('change', upd)); upd();
}

// ---------------- battles ----------------
export function openBattles() {
  const s = game.state, b = bat.ensureBattles(s);
  openPanel(`<h2>⚔️ Battle night</h2><p class="muted">Three rounds of ${bat.BARS} bars, ${bat.ROUND_SECONDS} seconds each to write. Fill your bars, keep them real length, don't repeat yourself, and call your opponent out by name. Your skill and level carry the delivery. Record: ${b.wins}–${b.losses}.</p>
    ${bat.ENTRY.map((E) => { const opps = bat.opponents(E.id); return `<h3>${esc(E.name)} · entry ${money(E.fee)} · prize ${money(E.pot)}</h3><div class="list">${opps.map((id) => `<div class="item"><div><a class="alink" data-action="artist" data-id="${id}">${esc(P.nameOf(id))}</a><small>Level ${levelOf(id)} · ${esc(tierOf(id))}</small></div><button data-action="fight" data-id="${id}" data-k="${E.id}">Battle</button><button class="ghost" data-action="simfight" data-id="${id}" data-k="${E.id}">Sim it</button></div>`).join('') || '<p class="muted">Nobody at this level tonight.</p>'}</div>`; }).join('')}
    <div class="row"><button class="ghost" data-action="close">Leave</button></div>`, (a, ds) => {
    if (a === 'artist') { closePanel(); return openArtist(Number(ds.id)); }
    if (a === 'simfight') { const r = bat.battle(Number(ds.id), ds.k, [[], [], []], { live: false }); return battleResult(r); }
    if (a === 'fight') return battleRound(Number(ds.id), ds.k, 0, []);
  }, null, { wide: true, plain: true });
}
export const streetBattle = (id) => battleRound(id, 'street', 0, []);
const levelOf = (id) => ind.levelOf(id), tierOf = (id) => P.tierName(ind.tierIdxOf(id));
let roundTimer = null;
function battleRound(id, kind, k, done) {
  const name = P.nameOf(id);
  if (k >= bat.roundsOf(kind)) { const r = bat.battle(id, kind, done, { live: true }); return battleResult(r); }
  const lines = ['That beat drops and the crowd starts yelling', `${name} steps up and talks crazy about you`, 'Last round. Everybody is filming.'];
  openPanel(`<h2>${kind === 'street' ? 'Street battle' : `Round ${k + 1}`} vs ${esc(name)}</h2><p class="muted">${esc(kind === 'street' ? 'People are circling up and pulling their phones out' : lines[k])}. <b id="bTime">${bat.ROUND_SECONDS}</b>s</p>
    ${Array.from({ length: bat.BARS }, (_, i) => `<input class="bbar" maxlength="140" placeholder="Bar ${i + 1}" style="width:100%;margin:4px 0">`).join('')}
    <div class="row"><button class="gold" data-action="go">Spit it</button></div>`, (a) => { if (a === 'go') finish(); });
  const t0 = performance.now(); clearInterval(roundTimer);
  const finish = () => { clearInterval(roundTimer); const bars = [...document.querySelectorAll('.bbar')].map((i) => i.value); battleRound(id, kind, k + 1, [...done, bars]); };
  roundTimer = setInterval(() => { const left = Math.max(0, bat.ROUND_SECONDS - (performance.now() - t0) / 1000), el = document.getElementById('bTime'); if (!el) return clearInterval(roundTimer); el.textContent = Math.ceil(left); if (left <= 0) finish(); }, 250);
  document.querySelector('.bbar')?.focus();
}
function battleResult(r) {
  if (!r.ok) return toast(r.msg);
  save();
  openPanel(`<h2>${r.won ? 'You won!' : 'You lost'}</h2><p>${esc(r.msg)}</p><div class="list">${r.rows.map((x) => `<div class="item"><div>Round ${x.round}<small>your bars scored ${x.writing}/100</small></div><b>${x.me} – ${x.them}</b></div>`).join('')}</div><div class="row"><button class="gold" data-action="close">Done</button></div>`, () => {});
}

// ---------------- awards ----------------
export function openAwards() {
  const a = awards.ensureAwards(), hist = a.history.slice().reverse();
  openPanel(`<h2>🏆 Awards</h2><p class="muted">The ceremony is in the second week of February and covers the year before, from chart performance (streams on the Global Top 100) plus critics. Your awards: ${a.mine.length ? a.mine.map((m) => `${esc(m.cat)} ${m.year}`).join(', ') : 'none yet'}.</p>
    ${hist.map((h) => `<h3>${h.year} Awards</h3><div class="list">${h.cats.map((c) => `<div class="item col"><div><b>${esc(c.name)}</b>: ${c.winner.player ? '<b>YOU</b> — ' : ''}${c.winner.id != null && c.winner.id >= 0 && !c.winner.player ? `<a class="alink" data-action="artist" data-id="${c.winner.id}">${esc(c.winner.name)}</a>` : esc(c.winner.name)}</div><small>Nominees: ${c.nominees.map((n) => (n.player ? `<b>${esc(n.name)}</b>` : esc(n.name))).join(' · ')}</small></div>`).join('')}</div>`).join('') || '<p>No ceremony yet. The first one is in February.</p>'}
    <div class="row"><button class="ghost" data-action="close">Close</button></div>`, (act, ds) => { if (act === 'artist') { closePanel(); openArtist(Number(ds.id)); } }, null, { wide: true, plain: true });
}
