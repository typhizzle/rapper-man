// Guided intro for a brand-new career: a short welcome, then one objective at a time that walks the
// player through the basics. Each step finishes when the player actually does the thing (checked
// from the save state), shows the right buttons for keyboard, controller or touch, and points
// toward where to go with a gold marker on the minimap and a direction/distance readout.
import * as goals from './goals.js';
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { GEAR_PRICE as GEAR } from './music.js';

let ctx = null, card = null, last = '', tick = 0;
// On phones the card shrinks to one line; it opens for a few seconds whenever the tip changes, and a tap toggles it.
let lastTitle = '', openUntil = 0, pinned = false;
const phone = () => matchMedia('(max-width:760px)').matches;

// ctx: { device(): 'kb'|'pad'|'touch', inInterior(), playerPos(), camYaw(), nearest(kind) -> {x,z}|null,
//        cityName(), hasGear(), canEat() }
export function initIntro(c) {
  ctx = c;
  bus.on('uiOpened', (what) => { const s = game.state; if (!s || !s.intro) return; s.intro.seen ||= {}; s.intro.seen[what] = true; });
  bus.on('newDay', () => { const s = game.state; if (s && s.intro && !s.intro.done) { s.intro.seen ||= {}; if (STEPS[s.intro.step] && STEPS[s.intro.step].id === 'sleep') s.intro.seen.newDay = true; } });   // only a day ended on the last step counts
}

export function startIntro(s) { s.intro = { step: 0, at: STEPS[0].id, v2: true, done: false, skipped: false, seen: {} }; }
// Any save that has never had the intro (made before it existed) gets it once. Steps already done tick off on their own.
export function freshCareer(s) { return !!s && !s.intro && !s.dead && !(s.career && s.career.established); }
export function introActive() { const s = game.state; return !!(s && s.intro && !s.intro.done); }

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const K = {
  use: { kb: 'E', pad: 'A', touch: 'Use' }, map: { kb: 'M', pad: 'View (⧉)', touch: 'Map' }, music: { kb: 'N', pad: 'X', touch: 'Music' },
  phone: { kb: 'P', pad: 'Y', touch: 'Phone' }, menu: { kb: 'Esc', pad: 'Start (☰)', touch: 'Menu' }, industry: { kb: 'K', pad: 'Y → Industry', touch: 'Phone → Industry' },
};
const key = (k) => `<kbd>${K[k][ctx.device()]}</kbd>`;
const songs = (s) => (s.music && s.music.songs) || [];
const lastSong = (s) => songs(s).filter((x) => !x.releaseId).slice(-1)[0] || songs(s).slice(-1)[0];
const wordsOf = (x) => (x.sections || []).reduce((n, sec) => n + (sec.bars || []).join(' ').split(/\s+/).filter(Boolean).length, 0);

// Device-aware phrasing: "Tap Music" on a phone, "Press N" on a keyboard, "Press X" on a controller.
const touch = () => ctx.device() === 'touch';
const open = (k) => touch() ? `tap ${key(k)}` : `press ${key(k)}`;
const Open = (k) => { const t = open(k); return t[0].toUpperCase() + t.slice(1); };
const use = () => touch() ? `tap ${key('use')}` : `press ${key('use')}`;
const tapB = (label) => `${touch() ? 'tap' : 'click'} <b>${label}</b>`;
const TapB = (label) => `${touch() ? 'Tap' : 'Click'} <b>${label}</b>`;

// Five things, one or two short sentences each. Everything else lives in the Game guide (MORE, below).
export const STEPS = [
  { id: 'write', title: 'Write a song', text: (s) => { const x = s && lastSong(s);
      if (!x) return `${Open('music')}, then ${tapB('New song')}.`;
      if (!x.imported && !x.beatId) return `${TapB('Get a free beat')}. (Closed it? ${Open('music')}, then ${tapB('Open')}.)`;
      return `Fill in the bars: <b>${wordsOf(x)} of 75 words</b>. Stuck? ${TapB('Write it for me')}.`; },
    done: (s) => songs(s).some((x) => x.imported || x.recorded || (x.beatId && ((x.lyrics && x.lyrics.words >= 75) || wordsOf(x) >= 75))) },
  { id: 'record', title: 'Record it',
    text: () => ctx.hasGear() ? (ctx.inInterior() ? `Go to your desk (gold ring), ${use()}, then ${tapB('Record here')}.` : `Go home (gold beam), then use your desk to record.`)
      : ctx.inInterior() ? `Go out your front door (gold ring) and ${use()}. The studio is outside.`
      : `Go to the studio (gold beam), ${use()}, then ${tapB('Record here')}. About $60.`,
    target: () => ctx.hasGear() ? ctx.nearest(ctx.inInterior() ? 'homestudio' : 'home') : ctx.nearest('studio'),
    done: (s) => songs(s).some((x) => x.recorded || x.imported),
    popup: () => ctx.hasGear() ? null : ({ title: 'Where will you record?', html: `<p>You have <b>${money(game.state.finances.cash)}</b>.</p>
      <ul><li><b>At home:</b> ${money(GEAR)} once, then it's free. Sounds rougher.</li><li><b>City studio:</b> about $60 each time. Sounds better.</li></ul>`,
      buttons: [['studio', 'Go to a studio', true], ['gear', `Buy home gear (${money(GEAR)})`]],
      pick: (v) => { if (v !== 'gear') return 'Head out your front door and follow the gold beam.'; const r = ctx.buyGear(); return r.ok ? 'Your gear is on your desk. Follow the gold ring.' : r.msg; } }) },
  { id: 'release', title: 'Drop it', text: () => `${Open('music')}, ${tapB('Release')}, tick your song, then ${tapB('Release now')}.`,
    done: (s) => songs(s).some((x) => x.releaseId) },
  { id: 'job', title: 'Get a job', text: () => `Rent is due every Monday. Go to the gold beam, ${use()}, then ${tapB('Apply')}.`,
    target: () => ctx.nearest('work'), done: (s) => !!s.job },
  { id: 'sleep', title: 'Go to sleep', text: () => ctx.inInterior() ? `Go to your bed (gold ring) and ${use()}. Your song's plays come in overnight.` : `Go home (gold beam) and use your bed. Your song's plays come in overnight.`,
    target: () => ctx.inInterior() ? ctx.nearest('sleep') || ctx.nearest('home') : ctx.nearest('home'), done: (s) => !!s.intro.seen.newDay },
];
// The rest of the basics: in the menu's Game guide, for when you want it.
const MORE = () => [
  ['Moving', { kb: 'Walk with <kbd>W A S D</kbd>, hold <kbd>Shift</kbd> to run, drag the mouse to look.', pad: 'Left stick walks (click it to run), right stick looks.', touch: 'Drag the left half of the screen to walk and the right half to look. Tap <kbd>Run</kbd> to run.' }[ctx.device()]],
  ['Rings on the ground', `Red rings are doors you can go in: stand in one and ${use()}. The gold one is where your current tip wants you. When you're wanted, a big circle around a cop shows how far they can see: <b>red</b> means they see you.`],
  ['Food and energy', `Buy food at a red <b>$</b> store and eat it from your <b>Bag</b>. Sleep in your bed to get energy back.`],
  ['Map and fast travel', `${Open('map')}. Tap anywhere to drop a marker. Tap a pin with a gold ring to fast travel there.`],
  ['See how a song did', `${Open('music')}, ${tapB('Release')}, then ${tapB('Stats')}. Plays are counted at midnight.`],
  ['Social media', `${Open('phone')}, then ${tapB('Clout')}. Post, read messages and reply.`],
  ['Charts and your rank', `${Open('phone')}, ${tapB('More')}, then ${tapB('Industry')}.`],
  ['Shows', `Book one at the <b>★</b> on your map, then come back that night after 8 PM to perform.`],
  ['Work', `Shifts are Monday to Friday. Your schedule is in the <b>Work</b> app on your phone. Miss 3 in a row and you're fired.`],
  ['Beyond that', `Cars at <b>C</b>, gas at <b>G</b>, repairs at <b>M</b>, clubs at <b>♪</b>, rap battles at <b>B</b>. Labels, features, videos and tours are on your phone and in Music.`],
];

// Tips as you go: one short tip at a time, the first time it matters. `when` = time to show it, `done` = you've already got it.
// urgent tips (food, sleep) may cut in during the five starter steps.
const released = (s) => songs(s).some((x) => x.releaseId);
const day = (s) => Math.floor(s.calendar.minutes / 1440);
export const TIPS = [
  { id: 'eat', urgent: true, title: 'Get some food', when: (s) => s.needs.hunger < 25, done: (s) => s.needs.hunger > 45,
    text: () => ctx.canEat() ? `You're hungry. Open your <b>Bag</b> and eat something.` : `You're hungry. Buy food at a red <b>$</b> store, then eat it from your <b>Bag</b>.`, target: () => ctx.canEat() ? null : ctx.nearest('store') },
  { id: 'rest', urgent: true, title: 'You\'re worn out', when: (s) => s.needs.energy < 15, done: (s) => s.needs.energy > 40,
    text: () => `Sleep in your bed at home to get your energy back.`, target: () => ctx.inInterior() ? ctx.nearest('sleep') || ctx.nearest('home') : ctx.nearest('home') },
  { id: 'stats', title: 'See how your song did', when: (s) => songs(s).some((x) => x.releaseId && x.stats && x.stats.total > 0), done: (s) => seen(s, 'results'),
    text: () => `${Open('music')}, ${tapB('Release')}, then ${tapB('Stats')}.` },
  { id: 'clout', title: 'Tell people about it', when: released, done: (s) => !!(s.social && s.social.posts && s.social.posts.length),
    text: () => `${Open('phone')}, then ${tapB('Clout')}. Post something about your song.` },
  { id: 'map', title: 'Get around faster', when: (s) => day(s) >= 1, done: (s) => seen(s, 'map'),
    text: () => `${Open('map')}. Tap a pin with a gold ring to fast travel, or tap anywhere else to drop a marker.` },
  { id: 'show', title: 'Play a show', when: (s) => released(s) && day(s) >= 2, done: (s) => !!(s.shows && ((s.shows.booked || []).length || (s.shows.history || []).length)),
    text: () => `Go to the gold beam, ${use()}, and book <b>Open mic night</b>. Come back that night after 8 PM.`, target: () => ctx.nearest('stage') },
  { id: 'rank', title: 'Check your rank', when: (s) => released(s) && day(s) >= 3, done: (s) => seen(s, 'industry'),
    text: () => `${Open('phone')}, ${tapB('More')}, then ${tapB('Industry')}.` },
];
const seen = (s, k) => !!((s.intro && s.intro.seen) || {})[k];
let tipGapUntil = 0;
// The tip to show now, or null. A tip counts as learned once its thing is done or you tap Got it.
function currentTip(s) {
  const I = s.intro; if (I.tipsOff || I.skipped || I.finished) return null;
  const got = I.tips ||= {};
  const hot = TIPS.find((t) => t.urgent && !got[t.id] && t.when(s)); if (hot && I.tip !== hot.id && !(TIPS.find((t) => t.id === I.tip) || {}).urgent) I.tip = hot.id;   // hunger and sleep cut in
  if (I.tip) { const t = TIPS.find((x) => x.id === I.tip); if (t && !got[t.id] && !t.done(s)) return I.done || t.urgent ? t : null; if (t) got[t.id] = true; I.tip = null; tipGapUntil = performance.now() + 20000; }
  for (const t of TIPS) { if (got[t.id] || (!I.done && !t.urgent) || (!t.urgent && performance.now() < tipGapUntil)) continue; if (!t.when(s)) continue; if (t.done(s)) { got[t.id] = true; continue; } I.tip = t.id; return t; }
  return null;
}

// While you're working (or your shift is about to start), the card coaches the shift instead of the next step.
// ctx.work() → { kind, place, target, start, end } or null.
function workTip() {
  const w = ctx.work && ctx.work(); if (!w) return null;
  const T = {
    soon: ['Head to work', `Your shift at <b>${w.place}</b> starts at <b>${w.start}</b>. Follow the gold beam.`],
    clockin: ['Clock in', `Your shift at <b>${w.place}</b> has started. At the door, ${use()}, then ${tapB('Clock in')}.`],
    minigame: ['On the clock', `Follow the instructions on screen. You get paid at the end.`],
    getvan: ['Get in the work van', `It's the white van out front. Walk up and ${use()}.`],
    drive: ['Make your deliveries', `Drive to the <b>orange beam</b>, park, and ${use()} to get out. Your shift ends at <b>${w.end}</b>.`],
    unload: ['Find the package', `${w.holding != null ? `You're holding #${w.holding}: put it back first. ` : ''}Go to the <b>back of the van</b>, ${use()}, and take package <b>#${w.pkg}</b>.`],
    drop: ['Drop the package', `Take package <b>#${w.pkg}</b> to the door at the orange beam and ${use()}.`],
    backinvan: ['Get back in the van', w.returning ? `Your shift is over. The van goes back to the depot.` : `Your next drop is waiting.`],
    return: ['Return the van', `Park it at <b>${w.place}</b> (blue beam) to clock out and get paid.${w.called ? ' Your manager already called, so hurry.' : ''}`],
  }[w.kind];
  const van = w.vanAway != null && ['drop', 'drive', 'unload'].includes(w.kind) ? `<span class="iVan">🚐 ${w.vanAway} m</span>` : '';
  return T && { title: T[0], text: T[1] + (w.vanAway != null ? ` Van: <b>${w.vanAway} m</b> away (white car on your map).` : ''), target: w.target, timer: (w.timer || '') + van };
}
// Once the intro is done, the card shows the goal you're chasing.
function goalNow(s) { return s.intro.done && !s.intro.finished && s.goals && !s.goals.off && !ctx.inInterior() ? goals.current(s) : null; }
function goalHtml(g, s) {
  const t = goals.progressText(g, s), tg = g.where && ctx.nearest(g.where);
  return `<div class="iHead"><span class="iNum">Goal</span><b>${g.title}</b>${arrow(s.intro.markerOff ? null : tg)}</div><p>${g.text}</p>${t ? `<div class="iBar"><i style="width:${goals.progressPct(g, s)}%"></i></div><span class="iSmall">${t}</span>` : ''}<div class="iRow">${tg ? `<button data-i="marker" class="iLink">${s.intro.markerOff ? 'Show marker' : 'Hide marker'}</button>` : ''}<button data-i="goaloff" class="iLink">Hide goal</button></div>`;
}
function ensureCard() {
  if (card) return card;
  card = document.createElement('div'); card.id = 'introCard';
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button'), s = game.state;
    if (!b) { if (phone()) { pinned = !el().classList.contains('compact') ? false : true; openUntil = 0; render(true); } return; }
    if (b.dataset.i === 'skip') { if (s.intro.confirmSkip) { s.intro.done = true; s.intro.skipped = true; s.intro.tipsOff = true; render(true); } else { s.intro.confirmSkip = true; render(true); } }
    if (b.dataset.i === 'noskip') { s.intro.confirmSkip = false; render(true); }
    if (b.dataset.i === 'marker') { s.intro.markerOff = !s.intro.markerOff; bus.emit('toast', s.intro.markerOff ? 'Quest marker off. Turn it back on from the tip card.' : 'Quest marker on. Follow the gold arrow.'); render(true); }
    if (b.dataset.i === 'gottip') { (s.intro.tips ||= {})[s.intro.tip] = true; render(true); }
    if (b.dataset.i === 'goaloff') { s.goals.off = true; bus.emit('toast', 'Goal hidden. It\'s still in the Goals app on your phone.'); render(true); }
    if (b.dataset.i === 'tipsoff') { s.intro.tipsOff = true; bus.emit('toast', 'Tips off. Find them all under Help in the menu.'); render(true); }
    if (b.dataset.i === 'finish') { s.intro.finished = false; render(true); }
  });
  document.getElementById('hud').appendChild(card);
  return card;
}

function arrow(t) {
  const p = ctx.playerPos(); if (!t || !p) return '';
  const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz); if (d < (t.inside ? 1.6 : 6)) return '<span class="iArrow">You\'re here</span>';
  // angle relative to where the camera faces (camera looks along -sin(yaw), -cos(yaw))
  const ang = Math.atan2(dx, dz) - (ctx.camYaw() + Math.PI);
  return `<span class="iArrow"><svg viewBox="0 0 12 12" width="14" height="14" style="transform:rotate(${(-ang * 180 / Math.PI).toFixed(0)}deg)"><path d="M6 0 L11 11 L6 8 L1 11 Z" fill="currentColor"/></svg>${Math.round(d)} m</span>`;
}

const el = () => card;
function render(force) {
  const s = game.state, el = ensureCard();
  if (!s || !s.intro || (s.intro.done && !s.intro.finished && !workTip() && !currentTip(s) && !goalNow(s))) { el.classList.add('hidden'); document.body.classList.remove('introDock', 'introwork'); return; }
  let html;
  if (s.intro.finished) {
    html = `<div class="iHead"><b>That's the basics</b></div><p>Keep making music and show up to work. I'll give you a quick tip when something new comes up.</p><div class="iRow"><button data-i="finish" class="gold">Got it</button></div>`;
  } else {
    const wt = workTip(), tip = !wt && currentTip(s), goal = !wt && !tip && goalNow(s), st = tip || goal || STEPS[s.intro.step];
    const title = wt ? wt.title : st.title;
    if (title !== lastTitle) { lastTitle = title; openUntil = performance.now() + 7000; pinned = false; }
    const mk = `<button data-i="marker" class="iLink">${s.intro.markerOff ? 'Show marker' : 'Hide marker'}</button>`;
    html = goal ? goalHtml(goal, s) : wt ? `<div class="iHead"><span class="iNum work">💼<span class="iW"> Work</span></span><b>${wt.title}</b>${wt.timer ? `<span class="iTimer">${wt.timer}</span>` : ''}${arrow(wt.target)}</div><p>${wt.text}</p>${wt.target ? `<div class="iRow">${mk}</div>` : ''}`
      : `<div class="iHead"><span class="iNum">${tip ? 'Tip' : `${s.intro.step + 1}/${STEPS.length}`}</span><b>${st.title}</b>${arrow(st.target && st.target())}</div><p>${st.text(s)}</p>
      ${tip ? `<div class="iRow">${st.target && st.target() ? mk : ''}<button data-i="gottip" class="iLink">Got it</button><button data-i="tipsoff" class="iLink">No more tips</button></div>` : s.intro.confirmSkip ? '<div class="iRow"><span class="iSmall">Skip the intro?</span><button data-i="skip">Yes, skip</button><button data-i="noskip">Keep going</button></div>' : `<div class="iRow">${st.target ? mk : ''}<button data-i="skip" class="iLink">Skip intro</button></div>`}`;
  }
  if (force || html !== last) { el.innerHTML = html; last = html; }
  // With a menu open (Music, Phone…), the tip docks at the top of the screen above it, so you can read it while you follow it.
  const pnl = document.getElementById('panel'), dock = !!(pnl && !pnl.classList.contains('hidden')) && !s.intro.finished && !(goalNow(s) && !workTip() && !currentTip(s));
  const home = dock ? document.body : document.getElementById('hud');
  if (el.parentNode !== home) home.appendChild(el);
  el.classList.toggle('dock', dock); document.body.classList.toggle('introDock', dock);
  if (dock) document.body.style.setProperty('--dockH', `${el.offsetHeight + 14}px`);
  const compact = !dock && phone() && !s.intro.finished && !s.intro.confirmSkip && !pinned && performance.now() > openUntil;
  el.classList.toggle('compact', compact);
  document.body.classList.toggle('introwork', !!(!s.intro.finished && workTip()));
  el.classList.remove('hidden');
}

// Called every frame from the game loop.
export function updateIntro(dt) {
  const s = game.state; if (!ctx || !s || !s.intro) { if (card) { card.classList.add('hidden'); document.body.classList.remove('introDock'); } return; }
  tick += dt; if (tick < 0.25) return; tick = 0;
  if (!s.intro.done) {
    // The steps were reordered (music first): older saves re-check from the top, and finished steps tick off on their own.
    if (!s.intro.v2) { s.intro.v2 = true; s.intro.step = 0; }
    // Your place is remembered by the step's name, not its number, so reordering steps can never skip one.
    // Saves without a name yet restart from the top; finished steps check themselves off quietly.
    let quiet = false;
    if (!s.intro.at) { s.intro.step = 0; quiet = true; }
    else if (!STEPS[s.intro.step] || STEPS[s.intro.step].id !== s.intro.at) { s.intro.step = Math.max(0, STEPS.findIndex((x) => x.id === s.intro.at)); quiet = true; }
    let guard = 0;
    while (s.intro.step < STEPS.length && STEPS[s.intro.step].done(s) && guard++ < STEPS.length) {
      s.intro.step++;
      if (!quiet) bus.emit('toast', s.intro.step < STEPS.length ? `✔ ${STEPS[s.intro.step - 1].title}` : '✔ Intro complete');
    }
    // Some steps open with a popup the first time you reach them.
    const cur = STEPS[s.intro.step]; if (cur) s.intro.at = cur.id;
    if (cur && cur.popup && !(s.intro.popped || {})[cur.id] && ctx.popup && !ctx.busy()) { (s.intro.popped ||= {})[cur.id] = true; const P = cur.popup(); if (P) ctx.popup(P.title, P.html, P.buttons, P.pick); }
    if (s.intro.step >= STEPS.length) { s.intro.done = true; s.intro.finished = true; }
  }
  render(false);
}

// The current target for the minimap marker, or null.
export function introTarget() {
  const s = game.state; if (!ctx || !s || !s.intro || s.intro.markerOff) return null;   // the player can switch the gold marker off
  const wt = workTip(); if (wt) return wt.target || null;
  const st = currentTip(s) || (s.intro.done ? null : STEPS[s.intro.step]); if (!st) { const g = goalNow(s); return g && g.where ? ctx.nearest(g.where) : null; } return st.target ? st.target() : null;
}

// The help page in the menu: the five starter steps in one line, then short how-tos.
export function guideHtml() {
  const row = ([t, x]) => `<div class="item col"><div><b>${t}</b><small>${x}</small></div></div>`;
  return `<h2>Game guide</h2><div class="list">${[['Making music', `Write a song, record it at a studio (<b>R</b>) or on your own gear, then release it. ${Open('music')} to do all of it.`], ['Get a job', `Apply at a blue <b>J</b> on your map.`], ...MORE()].map(row).join('')}</div>`;
}
export function restartIntro() { const s = game.state; startIntro(s); s.intro.step = 0; }
