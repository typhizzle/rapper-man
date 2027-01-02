// The music screens: songs + lyrics editor, AI writer, beats & producers, recording, releases,
// diss tracks & beef, career stats, genre popularity, and simming time.
import { bus } from '../core/events.js';
import { game } from '../core/state.js';
import { openPanel, closePanel, esc } from './panels.js';
import { money } from '../systems/economy.js';
import { dayIndex, formatDate } from '../systems/calendar.js';
import * as music from '../systems/music.js';
import * as beef from '../systems/beef.js';
import * as genres from '../systems/genres.js';
import { simDays, simToNextEvent, FOCUS } from '../systems/sim.js';
import { stopReason } from '../systems/agenda.js';
import { SECTION_TYPES, MIN_WORDS, barStats } from '../music/lyrics.js';
import { beatPlayer, filePlayer, stopAll, MOODS, STYLES } from '../music/beats.js';
import { producerRoster, weeklyBeats, freeBeats, customBeat, TIERS as PTIERS } from '../music/producers.js';
import * as crew from '../systems/personalproducer.js';
import { putAudio, getAudio, ACCEPT, MAX_BYTES, isAudioFile, readDuration } from '../music/audiostore.js';
import { TOPICS, writeSong, writerAvailable } from '../music/writer.js';
import { VOICES, playDemo, stopDemo, vocalAvailable } from '../music/vocal.js';
import { GENRES } from '../data/options.js';
import { currentSlot } from '../systems/save.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
const pct = (q) => Math.round((q || 0) * 100);
let ui = { place: 'phone', view: 'songs', songId: null, producerId: null, relId: null, beefName: null, theme: null, onChange: null, simResult: null, busy: '', writeAbort: null };
let caps = { writer: null, vocal: null };

// ---------- release day: plays, likes and comments coming in ----------
const REACT = {
  good: ['this on repeat already 🔥', 'WAIT this is hard', 'who is this?? why am I just finding them', 'the beat AND the bars, yeah', 'sending this to everybody', 'you about to blow up fr', 'no skips'],
  ok: ['ok I see you', 'kinda catchy ngl', 'solid, want to hear more', 'the hook is growing on me', 'not bad at all', 'potential 👀'],
  bad: ['mix is a little rough', 'keep practicing', 'not for me', 'the idea is there tho', 'who let this drop', 'next one will be better 🙏'],
};
const WHO = ['jay', 'kee', 'tasha', 'dre', 'nia', 'ace', 'mo', 'lex', 'ty', 'rico', 'bri', 'zay'];
function liveCard(r) {
  return `<div class="livecard"><div class="lvTop"><span class="lvDot"></span> LIVE · out now</div><div class="lvNums"><div><b id="lvPlays">0</b><small>plays so far</small></div><div><b id="lvLikes">0</b><small>likes</small></div></div><div class="lvFeed" id="lvFeed"></div><p class="hint">Plays keep coming in all day. Check back any time.</p></div>`;
}
let liveTimer = null;
function runLive(r) {
  clearInterval(liveTimer); const goal = music.liveRelease(r), seenBefore = r.watched || 0, t0 = performance.now(), q = music.song(r.songIds[0])?.quality || 0.3; r.watched = goal.plays;
  const n = Math.min(6, goal.plays < 5 ? 1 : 2 + Math.floor(Math.log10(goal.plays + 1) * 1.6)); let shown = 0, salt = r.id.length * 7 + goal.plays;
  const pool = q > 0.62 ? [...REACT.good, ...REACT.good, ...REACT.ok] : q > 0.4 ? [...REACT.ok, ...REACT.good.slice(0, 3), ...REACT.bad.slice(0, 2)] : [...REACT.bad, ...REACT.ok.slice(0, 3)];
  liveTimer = setInterval(() => {
    const a = $('lvPlays'), b = $('lvLikes'), f = $('lvFeed'); if (!a || !f) return clearInterval(liveTimer);
    const k = Math.min(1, (performance.now() - t0) / 5000), e = 1 - Math.pow(1 - k, 2);
    a.textContent = fmt(seenBefore + (goal.plays - seenBefore) * e); b.textContent = fmt(goal.likes * e);
    if (shown < n && k >= (shown + 0.6) / (n + 0.4)) { const d = document.createElement('div'); d.innerHTML = `<b>@${WHO[(salt * 5 + shown * 3) % WHO.length]}${(salt * 13 + shown * 37) % 90 + 10}</b> `; d.append(pool[(salt + shown * 5) % pool.length]); f.prepend(d); shown++; }
    if (k >= 1 && shown >= n) clearInterval(liveTimer);
  }, 60);
}

// place: 'home' | 'block' | 'pro' | 'phone'
export function openStudio(place, ctx) {
  ui = { ...ui, place, theme: ctx.theme, onChange: ctx.onChange || null, industry: ctx.industry || null, view: ctx.view || (ui.view === 'edit' && music.song(ui.songId) ? 'edit' : 'songs') };
  if (ctx.songId && music.song(ctx.songId)) { ui.songId = ctx.songId; ui.view = 'edit'; }
  music.ensureMusic(); beef.ensureBeef();
  writerAvailable().then((v) => { caps.writer = v; if (ui.view === 'edit' || ui.view === 'listen') render(); });
  vocalAvailable().then((v) => { caps.vocal = v; if (ui.view === 'edit' || ui.view === 'listen') render(); });
  render();
  // Opened at a studio or your desk to record: jump to the Record button so you don't have to hunt for it.
  if (ctx.songId && recordHere()) { const jump = () => { const b = document.querySelector('#panelCard [data-action="record"]'), body = document.querySelector('#panelCard .st-body'); if (!b || !body) return; const br = b.getBoundingClientRect(), r = body.getBoundingClientRect(); body.scrollTop += (br.top - r.top) - (body.clientHeight - br.height) / 2; b.classList.add('pulse'); }; jump(); [200, 500, 1000].forEach((t) => setTimeout(jump, t)); }
}
const placeName = () => ({ home: 'Home setup', block: ui.theme.studios.block, pro: ui.theme.studios.pro, phone: 'On your phone' }[ui.place] || 'On your phone');
const recordHere = () => (ui.place === 'phone' ? null : ui.place === 'home' ? (music.hasGear() ? 'home' : null) : ui.place);
const TABS = [['songs', 'Songs'], ['beats', 'Beats'], ['release', 'Release'], ['beef', 'Beef'], ['career', 'Career'], ['genres', 'Genres'], ['sim', 'Sim time']];

function shell(body) {
  const s = game.state, c = s.career;
  const active = ['edit', 'write'].includes(ui.view) ? 'songs' : ui.view === 'producer' ? 'beats' : ui.view === 'reldetail' ? 'release' : ui.view === 'listen' ? 'beef' : ui.view === 'simresult' ? 'sim' : ui.view;
  return `<div class="studio">
    <div class="st-head"><div><h2>Music</h2><small>${esc(placeName())} · ${formatDate()} · ${money(s.finances.cash)} · ${fmt(c.fans)} fans · ${fmt(c.monthlyListeners)} monthly listeners</small></div><div class="row tight" style="margin:0"><button data-action="industry">📊 Industry</button><button class="ghost" data-action="close">Close</button></div></div>
    <div class="st-tabs">${TABS.map(([k, n]) => `<button data-action="tab" data-v="${k}" class="${active === k ? 'on' : ''}">${n}${k === 'beef' && beef.ensureBeef().beefs.some((b) => b.status === 'active') ? ' •' : ''}</button>`).join('')}</div>
    ${ui.busy ? `<p class="st-busy">${esc(ui.busy)}</p>` : ''}
    <div class="st-body">${body}</div></div>`;
}
function render() {
  const v = VIEWS[ui.view] || VIEWS.songs;
  openPanel(shell(v()), onAction, () => { stopAll(); stopDemo(); if (ui.writeAbort) ui.writeAbort.abort(); }, { wide: true });
  bindInputs();
}
function go(view, extra = {}) { Object.assign(ui, extra, { view }); stopAll(); stopDemo(); render(); }
const genreOpts = (sel) => GENRES.map(([k, n]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
const moodOpts = (sel) => MOODS.map(([k, n]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${n}</option>`).join('');
const statusChip = (x) => x.releaseId ? '<span class="chip ok">Released</span>' : x.recorded ? '<span class="chip gold">Recorded</span>' : music.lyricState(x).ready ? '<span class="chip">Ready to record</span>' : '<span class="chip dim">Draft</span>';

const VIEWS = {
  songs() {
    const m = music.ensureMusic();
    const rec = recordHere();
    return `<p class="hint">${rec ? `You can record here (${esc(music.STUDIOS[rec].name)}${music.STUDIOS[rec].fee ? `, ${money(music.STUDIOS[rec].fee)} a session` : ', free'}).` : ui.place === 'home' ? `Write here. To record at home, buy recording gear (${money(music.GEAR_PRICE)}) or book a studio in the city.` : 'Write, import and release from your phone. Record at home (with gear) or at a studio in the city.'}</p>
      <div class="row"><button class="gold" data-action="newsong">New song</button><label class="btn">Import MP3/WAV<input type="file" id="stImport" accept="${ACCEPT}" hidden></label>${ui.place === 'home' && !music.hasGear() ? `<button data-action="gear">Buy recording gear (${money(music.GEAR_PRICE)})</button>` : ''}</div>
      <div class="list">${m.songs.slice().reverse().map((x) => `<div class="item"><div><b>${esc(x.title)}</b> ${statusChip(x)}${x.diss ? ' <span class="chip red">Diss</span>' : ''}<small>${esc(music.genreName(x.genre))} · ${x.imported ? `imported ${esc(x.imported.name)}` : `${fmt(music.lyricState(x).words)} words`}${x.quality != null ? ` · quality ${pct(x.quality)}` : ''}${x.stats ? ` · ${fmt(x.stats.total)} streams` : ''}</small></div><button data-action="open" data-id="${x.id}">Open</button></div>`).join('') || '<p>No songs yet. Start one, or import a song you made somewhere else.</p>'}</div>`;
  },
  edit() {
    const x = music.song(ui.songId); if (!x) return VIEWS.songs();
    const ls = music.lyricState(x), st = ls.stats, beat = music.beatOf(x), m = music.ensureMusic(), locked = !!x.releaseId;
    const rec = recordHere(), recErr = rec ? music.canRecord(x, rec) : '';
    const beatsForSong = m.beats.map((b) => `<option value="${b.id}" ${b.id === x.beatId ? 'selected' : ''}>${esc(b.name)} — ${esc(b.producer)} · ${esc(music.genreName(b.genre))} · ${b.bpm} BPM · q${pct(b.quality)}</option>`).join('');
    const tl = beef.targets(); if (x.dissId != null && !tl.some((t) => t.id === x.dissId)) { const t = beef.target(x.dissId); if (t) tl.unshift(t); }
    const dissTargets = tl.map((t) => `<option value="${t.id}" ${(x.dissId ?? beef.target(x.diss)?.id) === t.id ? 'selected' : ''}>${esc(t.name)} — ${esc(t.tier)}${t.deceased ? ' (deceased)' : ''}</option>`).join('');
    let n = 0;
    const sections = x.sections.map((sec, si) => `<div class="sec"><div class="sec-h"><select data-sec="${si}" class="secType" ${locked ? 'disabled' : ''}>${SECTION_TYPES.map(([k, nm]) => `<option value="${k}" ${k === sec.type ? 'selected' : ''}>${nm}</option>`).join('')}</select><span class="muted">${sec.bars.length} bars</span>${locked ? '' : `<span class="sp"></span><button class="mini" data-action="secup" data-s="${si}">↑</button><button class="mini" data-action="secdown" data-s="${si}">↓</button><button class="mini" data-action="secdel" data-s="${si}">Remove</button>`}</div>
      ${sec.bars.map((b, bi) => `<div class="lbar"><span class="bn">${++n}</span><input class="barIn" data-s="${si}" data-b="${bi}" value="${esc(b)}" maxlength="160" placeholder="Bar ${bi + 1}" ${locked ? 'disabled' : ''}>${locked ? '' : `<button class="mini" data-action="barup" data-s="${si}" data-b="${bi}">↑</button><button class="mini" data-action="bardown" data-s="${si}" data-b="${bi}">↓</button><button class="mini" data-action="bardel" data-s="${si}" data-b="${bi}">×</button>`}</div>`).join('')}
      ${locked ? '' : `<button class="mini" data-action="baradd" data-s="${si}">+ bar</button>`}</div>`).join('');
    return `<div class="row"><button data-action="tab" data-v="songs">← Songs</button>${locked ? '' : `<button data-action="delsong" class="ghost">Delete song</button>`}</div>
      <div class="grid2">
        <label>Title<input id="sTitle" value="${esc(x.title)}" maxlength="60" ${locked ? 'disabled' : ''}></label>
        <label>Genre<select id="sGenre" ${locked ? 'disabled' : ''}>${genreOpts(x.genre)}</select></label>
        <label>Diss track aimed at<select id="sDiss" ${locked ? 'disabled' : ''}><option value="">Not a diss track</option>${dissTargets}</select></label>
        ${x.imported ? `<label>Audio<span class="val">${esc(x.imported.name)} · ${Math.round(x.imported.duration || 0)}s <button class="mini" data-action="playfile">▶ Play</button></span></label>` : `<label>Beat<select id="sBeat" ${locked ? 'disabled' : ''}><option value="">Choose a beat…</option>${beatsForSong}</select></label>`}
      </div>
      ${x.imported ? '' : `<div class="row">${beat ? `<button data-action="beatplay" data-id="${beat.id}">${beatPlayer.playing && beatPlayer.playing.id === beat.id ? '■ Stop beat' : '▶ Play beat'}</button>` : `${locked ? '' : '<button class="gold" data-action="freebeat">Get a free beat</button> '}<span class="muted">No beat yet. Grab a free type beat now, or buy better ones from producers in the Beats tab.</span>`}${beat && caps.vocal ? `<select id="sVoice">${VOICES.map(([k, nm]) => `<option value="${k}" ${k === (x.voice || game.state.player.voice || 'buttery') ? 'selected' : ''}>${nm} voice</option>`).join('')}</select><button data-action="demo">▶ Demo vocal</button>` : ''}</div>
      ${beat && caps.vocal ? '<p class="hint">Demo vocal: an AI voice reads your bars over the beat. It speaks the words; it doesn\'t rap on beat or sing.</p>' : ''}`}
      ${locked ? '' : `<div class="st-write"><b>Song writer</b> ${caps.writer === false ? '<span class="muted">isn\'t available here: write your own bars below.</span>' : `<button data-action="write">${x.sections.some((s) => s.bars.some((b) => b.trim())) ? 'Rewrite with AI' : 'Write it for me'}</button><span class="muted">or write your own bars below.</span>`}</div>`}
      <div class="wc ${ls.ready ? 'ok' : ''}" id="sWC">${wcText(x)}</div>
      ${sections}
      ${locked ? '' : `<div class="row"><select id="sAddSec">${SECTION_TYPES.map(([k, nm]) => `<option value="${k}">${nm}</option>`).join('')}</select><button data-action="secadd">+ Add section</button></div>`}
      <div class="st-foot">
        ${x.recorded ? `<p>Recorded ${esc(music.STUDIOS[x.recorded.studio].name)} · mix ${pct(x.recorded.mix)} · <b>song quality ${pct(x.quality)}/100</b>${locked ? '' : ' · edits after recording mean recording again'}</p>` : ''}
        ${locked ? statsBlock(x) : rec ? `<button class="gold" data-action="record" ${recErr ? 'disabled' : ''}>Record here${music.STUDIOS[rec].fee ? ` (${money(music.STUDIOS[rec].fee)})` : ''} · 3 hours</button> <span class="muted">${esc(recErr)}</span>` : `<p class="muted">To record: ${ui.place === 'home' ? `buy gear (${money(music.GEAR_PRICE)}) or ` : music.hasGear() ? 'go to your home setup or ' : ''}visit ${esc(ui.theme.studios.block)} (hood) or ${esc(ui.theme.studios.pro)} (entertainment district).</p>`}
        ${x.recorded && !locked ? '<button data-action="tab" data-v="release">Release it →</button>' : ''}
      </div>`;
  },
  write() {
    const x = music.song(ui.songId);
    return `<div class="row"><button data-action="open" data-id="${x.id}">← Back to the song</button></div>
      <h3>AI song writer</h3><p class="hint">Pick a topic (or type your own idea). Claude writes the lyrics into your editor, and you can change anything after.</p>
      <div class="topics">${TOPICS.map(([k, n]) => `<button data-action="topic" data-k="${k}" class="${ui.topic === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="grid2"><label>Or your own idea<input id="wCustom" maxlength="300" placeholder="e.g. my first car broke down on the freeway" value="${esc(ui.custom || '')}"></label>
      <label>Mood<select id="wMood">${moodOpts(ui.mood || 'dark')}</select></label>
      <label>Verses<select id="wVerses"><option value="1">1 verse</option><option value="2" selected>2 verses</option><option value="3">3 verses</option></select></label>
      <label>Genre<span class="val">${esc(music.genreName(x.genre))}</span></label></div>
      ${x.diss ? `<p class="hint">This is a diss track aimed at <b>${esc(x.diss)}</b>.</p>` : ''}
      <div class="row"><button class="gold" data-action="dowrite">Write the song</button></div><pre id="wPreview" class="preview"></pre>`;
  },
  beats() {
    const m = music.ensureMusic(), c = game.state.career, week = Math.floor(dayIndex() / 7);
    const roster = producerRoster(game.state.cityId);
    const pp = crew.current();
    const ppHtml = pp ? `<h3>Your producer: ${esc(pp.p.name)}</h3><p class="hint">${money(crew.retainerOf(pp.p))}/week retainer · ${pp.left} of ${crew.BEATS_PER_WEEK} custom beats left this week · chemistry ${pp.chem}/${crew.MAX_CHEM} (beats +${pct(crew.bonus(pp))} quality) · ${pp.p.specialties.map(music.genreName).map(esc).join(' · ')}</p>
      <div class="grid2"><label>Genre<select id="ppGenre">${genreOpts(game.state.player.genre)}</select></label><label>Mood<select id="ppMood">${moodOpts('dark')}</select></label><label>Tempo (BPM)<input id="ppBpm" type="number" min="55" max="170" value="${STYLES[game.state.player.genre] ? STYLES[game.state.player.genre].bpm[0] + 4 : 120}"></label></div>
      <div class="row"><button class="gold" data-action="ppbeat" ${pp.left ? '' : 'disabled'}>Make me a beat</button><button class="ghost" data-action="ppfire">Let them go</button></div>`
      : '<p class="hint">Tip: hire one of these producers as your personal producer. You pay a weekly retainer, they make you custom beats every week, and the more you release on their beats, the better they get.</p>';
    return `${ppHtml}<h3>Your beats</h3><div class="list">${m.beats.map((b) => beatRow(b, false)).join('') || '<p>No beats yet.</p>'}</div>
      <h3>Producers in ${esc(ui.theme.name)}</h3><p class="hint">Bigger producers only work with artists who have enough fans. Buying from the same producer again gets you a discount.</p>
      <div class="list"><div class="item"><div><b>Free type beats</b><small>Anyone can use them: lower quality, and a song on one reaches a bit fewer people.</small></div><button data-action="producer" data-id="free">Browse</button></div>
      ${roster.map((p) => { const lock = c.fans < p.minFans; return `<div class="item ${lock ? 'locked' : ''}"><div><b>${esc(p.name)}</b> <span class="chip">${esc(PTIERS.find((t) => t.id === p.tier).name)}</span>${p.rapper ? ' <span class="chip">Rapper-producer</span>' : ''}<small>${p.specialties.map(music.genreName).map(esc).join(' · ')} · beats around ${money(p.price)} · quality ~${pct(p.quality)}${lock ? ` · works with artists with ${fmt(p.minFans)}+ fans` : music.relDiscount(p.id) ? ` · your discount ${pct(music.relDiscount(p.id))}%` : ''}</small></div>${lock ? '<span class="muted">Locked</span>' : `<button data-action="producer" data-id="${p.id}">Beats</button>`}</div>`; }).join('')}</div>`;
  },
  producer() {
    const week = Math.floor(dayIndex() / 7), m = music.ensureMusic();
    if (ui.producerId === 'free') return `<div class="row"><button data-action="tab" data-v="beats">← Producers</button></div><h3>Free type beats (this week)</h3><div class="list">${freeBeats(week, game.state.player.genre).map((b) => beatRow(b, true)).join('')}</div>`;
    const p = producerRoster(game.state.cityId).find((q) => q.id === ui.producerId); const disc = music.relDiscount(p.id);
    const hag = m.haggle[`${p.id}:${week}`];
    const beats = weeklyBeats(p, week, disc).map((b) => ({ ...b, price: hag === 'won' ? Math.round(b.price * 0.8) : hag === 'lost' ? Math.round(b.price * 1.1) : b.price }));
    return `<div class="row"><button data-action="tab" data-v="beats">← Producers</button></div>
      <h3>${esc(p.name)}</h3><p class="hint">${p.specialties.map(music.genreName).map(esc).join(' · ')} · reputation ${p.rep}/100${disc ? ` · your discount ${pct(disc)}%` : ''}${hag ? ` · haggle ${hag === 'won' ? 'won: 20% off this week' : 'went badly: prices up 10% this week'}` : ''}</p>
      <div class="list">${beats.map((b) => beatRow(b, true)).join('')}</div>
      ${hag ? '' : '<div class="row"><button data-action="haggle">Haggle on price</button><span class="muted">Once a week. It can work, or annoy them.</span></div>'}
      <h3>Custom beat</h3><p class="hint">Made to order in your genre, mood and tempo. Costs more; better if it's their specialty.</p>
      <div class="grid2"><label>Genre<select id="cGenre">${genreOpts(game.state.player.genre)}</select></label><label>Mood<select id="cMood">${moodOpts('dark')}</select></label><label>Tempo (BPM)<input id="cBpm" type="number" min="55" max="170" value="${STYLES[game.state.player.genre] ? STYLES[game.state.player.genre].bpm[0] + 4 : 120}"></label></div>
      <div class="row"><button class="gold" data-action="custom">Order custom beat (~${money(Math.round(p.price * 1.6 * (1 - disc) / 5) * 5)})</button></div>
      <h3>Personal producer</h3>${(() => { const pp = crew.current(); if (pp && pp.p.id === p.id) return `<p class="hint">${esc(p.name)} is your personal producer. Make beats from the Beats tab.</p>`;
        const chk = crew.canHire(p); return `<p class="hint">Put ${esc(p.name)} on retainer: ${crew.BEATS_PER_WEEK} custom beats a week for ${money(crew.retainerOf(p))}/week, better than buying them one at a time, and better still as your chemistry grows.${pp ? ` This replaces ${esc(pp.p.name)}.` : ''}</p>
        <div class="row"><button class="gold" data-action="pphire" ${chk.ok ? '' : 'disabled'}>Hire as your producer</button>${chk.ok ? '' : `<span class="muted">${esc(chk.msg)}</span>`}</div>`; })()}`;
  },
  release() {
    const m = music.ensureMusic();
    const pool = m.songs.filter((x) => x.recorded);
    return `<h3>New release</h3>
      ${pool.length ? `<div class="grid2"><label>Type<select id="rType">${Object.entries(music.RELEASE_TYPES).map(([k, t]) => `<option value="${k}">${t.name} (${t.min === t.max ? t.min : `${t.min}–${t.max}`} song${t.max > 1 ? 's' : ''})</option>`).join('')}</select></label>
        <label>Title<input id="rTitle" maxlength="60" placeholder="Release title"></label>
        <label>Promotion budget<select id="rPromo">${music.PROMO.map((p) => `<option value="${p}">${p ? money(p) : 'None'}</option>`).join('')}</select></label>
        ${m.releases.some((r) => r.type === 'album') ? `<label>Deluxe of (deluxe only)<select id="rBase">${m.releases.filter((r) => r.type === 'album').map((r) => `<option value="${r.id}">${esc(r.title)} (${r.songIds.length} songs)</option>`).join('')}</select></label>` : ''}</div>
        <p class="hint">Pick the songs (in track order). Singles already out can go on a project too. A <b>deluxe edition</b> keeps every song from the album and adds the new ones you pick.</p>
        <p class="hint">Today: ${music.recordedToday()}/${music.RECORD_PER_DAY} recordings · ${music.singlesToday()}/${music.DROP_PER_DAY} singles dropped. Want to drop more at once? Make an EP (3–12) or an album (8–50).${music.songsThisYear() >= music.FATIGUE_AFTER ? ` <b>You've put out ${music.songsThisYear()} songs this year</b>: fans are tiring out, so each new one does a little worse until January.` : music.songsThisYear() >= music.FATIGUE_AFTER - 15 ? ` You've put out ${music.songsThisYear()} songs this year. Past ${music.FATIGUE_AFTER}, fans start getting tired of so much new music.` : ''}</p>
        <div class="list">${pool.map((x) => `<label class="item check"><input type="checkbox" class="rSong" value="${x.id}"><div><b>${esc(x.title)}</b>${x.diss ? ` <span class="chip red">Diss: ${esc(x.diss)}</span>` : ''}<small>${esc(music.genreName(x.genre))} · quality ${pct(x.quality)}${x.releaseId ? ` · already out (${fmt(x.stats.total)} streams)` : ''}</small></div></label>`).join('')}</div>
        <div class="row"><button class="gold" data-action="dorelease">Release now</button><span class="muted" id="rMsg"></span></div>`
      : '<p>Record a song first. Releases need recorded songs.</p>'}
      <h3>Your releases</h3><div class="list">${m.releases.slice().reverse().map((r) => `<div class="item"><div><b>${esc(r.title)}</b> <span class="chip">${music.RELEASE_TYPES[r.type].name}</span><small>Out ${esc(formatDate(r.day * 1440))} · ${fmt(r.stats.streams)} streams · first week ${fmt(r.stats.week1)} · earned ${money(r.stats.revenue)}</small></div><button data-action="reldetail" data-id="${r.id}">Stats</button></div>`).join('') || '<p>Nothing released yet.</p>'}</div>`;
  },
  reldetail() {
    const r = music.release(ui.relId);
    if (r && r.day < dayIndex()) bus.emit('uiOpened', 'results');   // the intro waits until there are numbers to look at
    const isNew = r.day === dayIndex(); if (isNew) setTimeout(() => runLive(r), 30);
    return `<div class="row"><button data-action="tab" data-v="release">← Releases</button></div>${isNew ? liveCard(r) : ''}<h3>${esc(r.title)}</h3>
      <p>${music.RELEASE_TYPES[r.type].name} · out ${esc(formatDate(r.day * 1440))} · promotion ${money(r.promo)} · you had ${fmt(r.fansAtRelease)} fans at release</p>
      <div class="stats4"><div><b>${isNew ? '…' : fmt(r.stats.day1)}</b><small>first day</small></div><div><b>${fmt(r.stats.week1)}</b><small>first week</small></div><div><b>${fmt(r.stats.streams)}</b><small>total streams</small></div><div><b>${money(r.stats.revenue)}</b><small>earned</small></div><div><b>${fmt(r.stats.likes || 0)}</b><small>likes</small></div></div>
      ${r.songIds.map((id) => { const x = music.song(id); return `<div class="sec"><b>${esc(x.title)}</b>${statsBlock(x)}</div>`; }).join('')}`;
  },
  beef() {
    const B = beef.ensureBeef(), me = beef.playerTierIdx();
    return `<p class="hint">Diss anyone: set "Diss track aimed at" on a song, then release it. Artists two or more tiers above you won't notice. One tier above gets you noticed and they'll respond. Your tier right now: <b>${esc(music.careerTier())}</b>.</p>
      ${B.beefs.length ? B.beefs.slice().reverse().map((b) => `<div class="sec"><div class="sec-h"><b>${b.status === 'active' ? '🔥' : '·'} ${esc(b.target)}</b><span class="muted">${esc(beef.target(b.target)?.tier || '')} · ${b.playerTracks} from you, ${b.theirTracks} from them</span><span class="sp"></span>${b.status === 'active' ? `<button class="mini" data-action="respond" data-n="${esc(b.target)}">Write a response</button><button class="mini" data-action="squash" data-n="${esc(b.target)}">Squash it</button>` : '<span class="muted">Over</span>'}</div>
        <div class="feed">${b.events.slice().reverse().map((e) => `<div>${esc(formatDate(e.day * 1440))}: ${esc(e.text)}${e.track ? ` <button class="mini" data-action="listen" data-id="${e.track}">▶ Listen</button>` : ''}</div>`).join('')}</div></div>`).join('') : '<p>No beef yet.</p>'}`;
  },
  listen() {
    const t = beef.npcTrack(ui.trackId);
    return `<div class="row"><button data-action="tab" data-v="beef">← Beef</button></div><h3>"${esc(t.title)}" — ${esc(t.artist)}</h3><p class="hint">Diss track aimed at you · ${esc(music.genreName(t.genre))} · ${t.beat.bpm} BPM</p>
      <div class="row"><button data-action="npcbeat">${beatPlayer.playing && beatPlayer.playing.id === 'npcbeat' ? '■ Stop beat' : '▶ Play beat'}</button>${caps.vocal && t.lyrics ? '<button data-action="npcdemo">▶ Hear it (AI voice over the beat)</button>' : ''}${!t.lyrics && caps.writer ? '<button class="gold" data-action="npcwrite">Load their lyrics</button>' : ''}${!t.lyrics && caps.writer === false ? '<span class="muted">Lyrics need the song writer, which isn\'t available here.</span>' : ''}</div>
      ${t.lyrics ? `<div class="lyr">${t.lyrics.sections.map((s) => `<p><i>${esc(s.type)}</i><br>${s.bars.map(esc).join('<br>')}</p>`).join('')}</div>` : ''}
      <div class="row"><button class="gold" data-action="respond" data-n="${esc(t.artist)}">Write your response</button></div>`;
  },
  career() {
    const c = game.state.career, h = c.history.slice(-26), max = Math.max(1, ...h.map((x) => x.listeners));
    return `<div class="stats4"><div><b>${fmt(c.fans)}</b><small>fans</small></div><div><b>${fmt(c.followers)}</b><small>followers</small></div><div><b>${fmt(c.monthlyListeners)}</b><small>monthly listeners</small></div><div><b>${c.popularity}</b><small>popularity / 100</small></div></div>
      <div class="stats4"><div><b>${fmt(c.totalStreams)}</b><small>total streams</small></div><div><b>${money(c.revenue)}</b><small>streaming earnings</small></div><div><b>${esc(music.careerTier())}</b><small>tier (until world rankings arrive)</small></div><div><b>${c.sessions}</b><small>studio sessions · skill ${pct(c.skill)}</small></div></div>
      <h3>Monthly listeners, by week</h3><div class="spark">${h.map((x) => `<i style="height:${Math.max(2, 100 * x.listeners / max)}%" title="${fmt(x.listeners)}"></i>`).join('') || '<span class="muted">Weekly history starts after your first week.</span>'}</div>
      <h3>Songs</h3><div class="list">${game.state.music.songs.filter((x) => x.stats).sort((a, b) => b.stats.total - a.stats.total).map((x) => `<div class="item"><div><b>${esc(x.title)}</b>${x.stats.cert ? ` <span class="chip gold">${x.stats.cert}</span>` : ''}<small>${fmt(x.stats.total)} streams · ${fmt(x.stats.daily.slice(-7).reduce((a, b) => a + b, 0))} this week · ${trend(x)}</small></div><button data-action="open" data-id="${x.id}">Open</button></div>`).join('') || '<p>No released songs yet.</p>'}</div>`;
  },
  genres() {
    const list = genres.ranking(game.state.cityId), ev = genres.ensureGenres().events.slice(-6).reverse();
    return `<p class="hint">Genre popularity changes every week. Hits in a genre push it up, including yours. ${esc(ui.theme.name)} has its own taste, shown on the right.</p>
      <table class="gt"><tr><th>#</th><th>Genre</th><th>Popularity</th><th>World</th><th>${esc(ui.theme.name)}</th><th>Trend</th></tr>${list.map((g) => `<tr${g.id === game.state.player.genre ? ' class="me"' : ''}><td>${g.rank}</td><td>${esc(g.name)}</td><td>${g.level}</td><td>${g.world.toFixed(1)}</td><td>${g.region.toFixed(1)}</td><td>${g.momentum > 0.4 ? '▲' : g.momentum < -0.4 ? '▼' : '–'}</td></tr>`).join('')}</table>
      ${ev.length ? `<h3>Genre news</h3><div class="feed">${ev.map((e) => `<div>Week ${e.week}: ${esc(e.text)}</div>`).join('')}</div>` : ''}`;
  },
  sim() {
    return `<p class="hint">Let time pass automatically. Everything keeps running (streams, rent, the industry). Playing days yourself usually goes better, and random things can happen while you sim.</p>
      <div class="grid2"><label>How long<select id="simDays"><option value="1">1 day</option><option value="7" selected>1 week</option><option value="14">2 weeks</option><option value="30">1 month</option><option value="next">Until the next event</option></select></label>
      <label>Daily promo budget (Promote only)<select id="simPromo"><option value="0">None</option><option value="10">$10</option><option value="40">$40</option><option value="150">$150</option></select></label></div>
      <div class="list">${Object.entries(FOCUS).map(([k, f], i) => `<label class="item check"><input type="radio" name="simFocus" value="${k}" ${i === 0 ? 'checked' : ''}><div><b>${f.name}</b><small>${esc(f.blurb)}${k === 'work' && !game.state.job ? ' (You don\'t have a job right now.)' : ''}</small></div></label>`).join('')}</div>
      <div class="row"><button class="gold" data-action="dosim">Sim</button></div>`;
  },
  simresult() {
    const r = ui.simResult;
    return `<h3>${r.days} day${r.days !== 1 ? 's' : ''} later — ${esc(formatDate())}</h3>${r.stopReason ? `<p><b>${esc(r.stopReason)}</b></p>` : ''}
      <div class="stats4"><div><b>${r.cash >= 0 ? '+' : ''}${money(r.cash)}</b><small>cash</small></div><div><b>+${fmt(r.streams)}</b><small>streams</small></div><div><b>${r.fans >= 0 ? '+' : ''}${fmt(r.fans)}</b><small>fans</small></div><div><b>${r.followers >= 0 ? '+' : ''}${fmt(r.followers)}</b><small>followers</small></div></div>
      <p>${r.recorded ? `Recorded ${r.recorded} song(s). ` : ''}${r.shifts ? `Worked ${r.shifts} shift(s), earned ${money(r.earned)}. ` : ''}${r.promoSpent ? `Spent ${money(r.promoSpent)} on promotion.` : ''}</p>
      <div class="feed">${r.log.map((l) => `<div>${esc(l)}</div>`).join('') || '<div>A quiet stretch. Nothing big happened.</div>'}</div>
      <div class="row"><button class="gold" data-action="tab" data-v="sim">Sim more</button><button data-action="close">Back to the city</button></div>`;
  },
};
function beatRow(b, shop) {
  const owned = music.ensureMusic().beats.some((q) => q.id === b.id);
  return `<div class="item"><div><b>${esc(b.name)}</b><small>${esc(b.producer)} · ${esc(music.genreName(b.genre))} · ${esc(b.mood)} · ${b.bpm} BPM · quality ${pct(b.quality)}</small></div><div class="btns"><button class="mini" data-action="beatplay" data-id="${b.id}" data-shop="${shop ? 1 : ''}">${beatPlayer.playing && beatPlayer.playing.id === b.id ? '■' : '▶'}</button>${shop ? (owned ? '<span class="muted">Owned</span>' : `<button class="mini gold" data-action="buybeat" data-id="${b.id}">${b.price ? money(b.price) : 'Free'}</button>`) : ''}</div></div>`;
}
function trend(x) { const d = x.stats.daily; if (d.length < 6) return 'new'; const a = d.slice(-3).reduce((p, q) => p + q, 0), b = d.slice(-6, -3).reduce((p, q) => p + q, 0); return a > b * 1.15 ? '▲ rising' : a < b * 0.85 ? '▼ falling' : '– steady'; }
function statsBlock(x) {
  const st = x.stats; if (!st) return '';
  return `<div class="stats4"><div><b>${fmt(st.day1)}</b><small>first day</small></div><div><b>${fmt(st.week1)}</b><small>first week</small></div><div><b>${fmt(st.month1)}</b><small>first month</small></div><div><b>${fmt(st.total)}</b><small>total streams</small></div><div><b>${fmt(st.likes || 0)}</b><small>likes</small></div></div>
    <p class="muted">${trend(x)} · peak day ${fmt(st.peakDaily)} · critics ${st.criticRec}/100 · fans ${st.fanRec}/100 · earned ${money(st.revenue)} · ${fmt(st.fansGained)} new fans${st.cert ? ` · <b>${st.cert}</b>` : ''}${st.playlists.length ? ` · playlists: ${st.playlists.map((p) => esc(p.name)).join(', ')}` : ''} · chart positions arrive with world charts (Phase 3)</p>`;
}
function wcText(x) { const st = barStats(x.sections); return x.imported ? `${st.words} words (optional for imported songs)` : `${st.words} / ${MIN_WORDS} words${st.ready ? ' ✓' : ''} · ${st.filledBars} bars written${st.hasHook ? ' · has a hook' : ''}`; }

// Inputs update the song as you type without redrawing (so the cursor stays put).
function bindInputs() {
  const card = $('panelCard'); const x = music.song(ui.songId);
  card.querySelectorAll('.barIn').forEach((el) => el.addEventListener('input', () => { const sec = x.sections[+el.dataset.s]; sec.bars[+el.dataset.b] = el.value; touched(x); const wc = $('sWC'); if (wc) { wc.textContent = wcText(x); wc.classList.toggle('ok', music.lyricState(x).ready); } }));
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, () => fn(el)); };
  on('sTitle', 'input', (el) => { x.title = el.value || 'Untitled'; });
  on('sGenre', 'change', (el) => { x.genre = el.value; touched(x); });
  on('sDiss', 'change', (el) => { const t = el.value ? beef.target(+el.value) : null; x.diss = t ? t.name : null; x.dissId = t ? t.id : null; });
  on('sBeat', 'change', (el) => { x.beatId = el.value || null; touched(x); render(); });
  on('sVoice', 'change', (el) => { x.voice = el.value; });
  card.querySelectorAll('.secType').forEach((el) => el.addEventListener('change', () => { x.sections[+el.dataset.sec].type = el.value; touched(x); }));
  on('wCustom', 'input', (el) => { ui.custom = el.value; });
  on('wMood', 'change', (el) => { ui.mood = el.value; });
  on('stImport', 'change', (el) => importFile(el.files && el.files[0]));
}
// Editing a recorded (unreleased) song means it needs recording again.
function touched(x) { if (x && x.recorded && !x.releaseId) { x.recorded = null; x.quality = null; x.status = 'draft'; } }

async function importFile(f) {
  if (!f) return;
  if (!isAudioFile(f)) return flash('Only MP3 or WAV files.');
  if (f.size > MAX_BYTES) return flash('That file is over 60 MB.');
  ui.busy = 'Importing…'; render();
  const x = music.newSong(f.name.replace(/\.(mp3|wav)$/i, '').slice(0, 60), game.state.player.genre);
  const key = `slot${currentSlot()}:${game.state.worldSeed}:${x.id}`;
  try {
    await putAudio(key, f);
    x.imported = { key, name: f.name, size: f.size, duration: await readDuration(f) };
    x.sections = [{ type: 'verse', bars: Array(16).fill('') }];
    ui.busy = ''; go('edit', { songId: x.id });
  } catch (e) { music.deleteSong(x.id); ui.busy = ''; flash('Couldn\'t store that file on this device.'); }
}
function flash(msg) { ui.busy = msg; render(); setTimeout(() => { if (ui.busy === msg) { ui.busy = ''; } }, 3000); }

async function onAction(act, ds) {
  const s = game.state, x = music.song(ui.songId);
  const sec = ds.s != null && x ? x.sections[+ds.s] : null;
  switch (act) {
    case 'tab': return go(ds.v);
    case 'newsong': { const y = music.newSong('Untitled', s.player.genre); return go('edit', { songId: y.id }); }
    case 'open': return go('edit', { songId: ds.id });
    case 'gear': { const r = music.buyGear(); flash(r.msg); if (r.ok) { ui.place = 'home'; ui.onChange && ui.onChange('gear'); } return; }
    case 'delsong': if (music.deleteSong(x.id)) return go('songs'); return;
    case 'baradd': sec.bars.push(''); touched(x); return render();
    case 'bardel': sec.bars.splice(+ds.b, 1); if (!sec.bars.length) sec.bars.push(''); touched(x); return render();
    case 'barup': case 'bardown': { const i = +ds.b, j = act === 'barup' ? i - 1 : i + 1; if (j < 0 || j >= sec.bars.length) return; [sec.bars[i], sec.bars[j]] = [sec.bars[j], sec.bars[i]]; touched(x); return render(); }
    case 'secadd': { const t = $('sAddSec').value; x.sections.push({ type: t, bars: Array(t === 'verse' ? 16 : t === 'hook' || t === 'chorus' ? 8 : 4).fill('') }); touched(x); return render(); }
    case 'secdel': if (x.sections.length > 1) { x.sections.splice(+ds.s, 1); touched(x); } return render();
    case 'secup': case 'secdown': { const i = +ds.s, j = act === 'secup' ? i - 1 : i + 1; if (j < 0 || j >= x.sections.length) return; [x.sections[i], x.sections[j]] = [x.sections[j], x.sections[i]]; touched(x); return render(); }
    case 'beatplay': {
      const all = [...music.ensureMusic().beats, ...(ui.view === 'producer' ? currentShopBeats() : [])];
      const b = all.find((q) => q.id === ds.id); if (!b) return;
      if (beatPlayer.playing && beatPlayer.playing.id === b.id) beatPlayer.stop(); else { stopDemo(); filePlayer.stop(); beatPlayer.play(b); }
      return render();
    }
    case 'playfile': { const blob = await getAudio(x.imported.key); if (!blob) return flash('The audio file isn\'t on this device. Imported audio stays on the device you imported it on.'); stopAll(); filePlayer.play(blob); return; }
    case 'demo': { const b = music.beatOf(x); try { await playDemo(x, b, { voice: x.voice || game.state.player.voice || 'buttery', rateMul: game.state.player.voiceRate || 1, gender: game.state.player.voiceGender || (game.state.player.appearance && game.state.player.appearance.gender === 'female' ? 'female' : 'male'), onLine: (i) => highlightBar(i), onEnd: () => highlightBar(-1) }); } catch (e) { flash(e.message || 'The AI voice couldn\'t play.'); } return; }
    case 'record': { const r = music.record(x, recordHere()); flash(r.msg); ui.onChange && ui.onChange('time'); return; }
    case 'write': return go('write', { topic: ui.topic || (x.diss ? 'diss' : 'flex') });
    case 'topic': ui.topic = ds.k; return render();
    case 'dowrite': return doWrite(x);
    case 'producer': return go('producer', { producerId: ds.id });
    case 'industry': if (ui.industry) { stopAll(); closePanel(); ui.industry(); } return;
    case 'freebeat': {   // one tap: a free type beat in the song's genre, put straight on the song
      const x = music.song(ui.songId); if (!x) return;
      const m = music.ensureMusic(), week = Math.floor(dayIndex() / 7), have = new Set(m.beats.map((b) => b.id));
      const b = freeBeats(week, x.genre).find((q) => q.genre === x.genre && !have.has(q.id)) || freeBeats(week, x.genre).find((q) => !have.has(q.id)) || freeBeats(week, x.genre)[0];
      music.ownBeat(b); x.beatId = b.id; touched(x); render(); return flash(`Got "${b.name}" (free type beat, ${b.bpm} BPM). It's on your song now: press ▶ Play beat to hear it.`);
    }
    case 'buybeat': { const b = currentShopBeats().find((q) => q.id === ds.id); if (!b) return; const r = music.buyBeat(b); return flash(r.msg); }
    case 'pphire': { const p = producerRoster(s.cityId).find((q) => q.id === ui.producerId); const r = crew.hire(p); flash(r.msg); return render(); }
    case 'ppfire': { const r = crew.fire(); flash(r.msg); return render(); }
    case 'ppbeat': { const bpm = Math.max(55, Math.min(170, Number($('ppBpm').value) || 120)); const r = crew.makeBeat($('ppGenre').value, $('ppMood').value, bpm); flash(r.msg); return render(); }
    case 'haggle': {
      const week = Math.floor(dayIndex() / 7), m = music.ensureMusic(); const k = `${ui.producerId}:${week}`; if (m.haggle[k]) return;
      const chance = 0.35 + (m.producerRel[ui.producerId] || 0) * 0.05 + (s.player.personality === 'charismatic' || s.player.personality === 'hustler' ? 0.1 : 0);
      m.haggle[k] = Math.random() < chance ? 'won' : 'lost'; return render();
    }
    case 'custom': {
      const p = producerRoster(s.cityId).find((q) => q.id === ui.producerId), m = music.ensureMusic();
      const bpm = Math.max(55, Math.min(170, Number($('cBpm').value) || 120));
      const b = customBeat(p, $('cGenre').value, $('cMood').value, bpm, m.customCount++, music.relDiscount(p.id));
      const r = music.buyBeat(b); if (!r.ok) m.customCount--; return flash(r.ok ? `${p.name} made you "${b.name}" (${music.genreName(b.genre)}, ${b.bpm} BPM, quality ${pct(b.quality)}).` : r.msg);
    }
    case 'dorelease': {
      const ids = [...document.querySelectorAll('.rSong:checked')].map((el) => el.value);
      const r = music.releaseMusic({ type: $('rType').value, title: $('rTitle').value.trim(), songIds: ids, promo: Number($('rPromo').value), baseId: $('rBase') ? $('rBase').value : null });
      if (!r.ok) { $('rMsg').textContent = r.msg; return; }
      ui.onChange && ui.onChange('release'); return go('reldetail', { relId: r.rel.id, busy: r.msg });
    }
    case 'reldetail': return go('reldetail', { relId: ds.id });
    case 'respond': { const y = music.newSong(`Response to ${ds.n}`.slice(0, 60), s.player.genre); y.diss = ds.n; y.dissId = beef.beefWith(ds.n)?.targetId ?? null; return go('edit', { songId: y.id }); }
    case 'squash': beef.endBeef(ds.n); return render();
    case 'listen': return go('listen', { trackId: ds.id });
    case 'npcbeat': { const t = beef.npcTrack(ui.trackId); if (beatPlayer.playing && beatPlayer.playing.id === 'npcbeat') beatPlayer.stop(); else beatPlayer.play(t.beat); return render(); }
    case 'npcwrite': return loadNpcLyrics();
    case 'npcdemo': { const t = beef.npcTrack(ui.trackId); try { await playDemo(t.lyrics, t.beat, { voice: 'rounded' }); } catch (e) { flash(e.message || 'The AI voice couldn\'t play.'); } return; }
    case 'dosim': {
      const days = Number($('simDays').value), focus = (document.querySelector('input[name="simFocus"]:checked') || {}).value || 'rest';
      const o = { promoPerDay: Number($('simPromo').value) };
      ui.simResult = $('simDays').value === 'next' ? simToNextEvent(focus, o, stopReason) : simDays(days, focus, o); ui.onChange && ui.onChange('time'); return go('simresult');
    }
  }
}
function currentShopBeats() {
  const week = Math.floor(dayIndex() / 7), m = music.ensureMusic();
  if (ui.producerId === 'free') return freeBeats(week, game.state.player.genre);
  const p = producerRoster(game.state.cityId).find((q) => q.id === ui.producerId); if (!p) return [];
  const hag = m.haggle[`${p.id}:${week}`];
  return weeklyBeats(p, week, music.relDiscount(p.id)).map((b) => ({ ...b, price: hag === 'won' ? Math.round(b.price * 0.8) : hag === 'lost' ? Math.round(b.price * 1.1) : b.price }));
}
function highlightBar(i) { document.querySelectorAll('.barIn').forEach((el, k) => el.classList.toggle('reading', k === i)); }

async function doWrite(x) {
  const s = game.state, verses = Number(($('wVerses') || {}).value || 2), mood = ($('wMood') || {}).value || 'dark';
  const customTopic = x.diss ? `A diss track aimed at the rapper "${x.diss}" (a fictional character in this game). ${ui.custom || ''}` : ui.custom;
  ui.writeAbort = new AbortController(); ui.busy = 'Writing your song…'; render();
  try {
    const out = await writeSong({ topic: x.diss ? 'diss' : ui.topic, customTopic, genre: x.genre, mood, artistName: s.player.artistName, city: ui.theme.name, verses, title: x.title !== 'Untitled' ? x.title : '', signal: ui.writeAbort.signal,
      onText: ({ text }) => { const p = $('wPreview'); if (p) p.textContent = text.slice(-1200); } });
    x.sections = out.sections; if (out.title && (x.title === 'Untitled' || x.title.startsWith('Response to'))) x.title = out.title;
    x.aiWritten = true; touched(x); ui.busy = ''; go('edit', { songId: x.id });
  } catch (e) {
    ui.busy = e && e.code === 'rate_limited' ? 'The writer is busy. Wait a minute and try again.' : e && e.code === 'not_granted' ? 'The song writer is turned off for this page.' : (e && e.message) || 'The writer couldn\'t finish. Try again.';
    render();
  } finally { ui.writeAbort = null; }
}
async function loadNpcLyrics() {
  const s = game.state, t = beef.npcTrack(ui.trackId);
  ui.busy = `Loading "${t.title}"…`; render();
  try {
    const out = await writeSong({ topic: 'diss', customTopic: `A diss track by the rapper "${t.artist}" aimed at the newer rapper "${s.player.artistName}" (both fictional characters in this game), mocking them as a newcomer.`, genre: t.genre, mood: 'aggressive', artistName: t.artist, city: ui.theme.name, verses: 1, title: t.title });
    t.lyrics = { sections: out.sections }; ui.busy = ''; render();
  } catch (e) { ui.busy = (e && e.message) || 'Couldn\'t load the lyrics.'; render(); }
}
