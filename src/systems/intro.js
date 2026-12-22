// Guided intro for a brand-new career: a short welcome, then one objective at a time that walks the
// player through the basics. Each step finishes when the player actually does the thing (checked
// from the save state), shows the right buttons for keyboard, controller or touch, and points
// toward where to go with a gold marker on the minimap and a direction/distance readout.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';

let ctx = null, card = null, last = '', tick = 0, moved = 0, lastPos = null;
// On phones the card shrinks to one line; it opens for a few seconds whenever the tip changes, and a tap toggles it.
let lastTitle = '', openUntil = 0, pinned = false;
const phone = () => matchMedia('(max-width:760px)').matches;

// ctx: { device(): 'kb'|'pad'|'touch', inInterior(), playerPos(), camYaw(), nearest(kind) -> {x,z}|null,
//        cityName(), hasGear(), openHelp() }
export function initIntro(c) {
  ctx = c;
  bus.on('uiOpened', (what) => { const s = game.state; if (!s || !s.intro || s.intro.done) return; s.intro.seen ||= {}; s.intro.seen[what] = true; });
  bus.on('newDay', () => { const s = game.state; if (s && s.intro && !s.intro.done) { s.intro.seen ||= {}; s.intro.seen.newDay = true; } });
}

export function startIntro(s) { s.intro = { step: 0, done: false, skipped: false, seen: {} }; }
// Any save that has never had the intro (made before it existed) gets it once. Steps already done tick off on their own.
export function freshCareer(s) { return !!s && !s.intro && !s.dead && !(s.career && s.career.established); }
export function introActive() { const s = game.state; return !!(s && s.intro && !s.intro.done); }

const K = {
  use: { kb: 'E', pad: 'A', touch: 'Use' }, map: { kb: 'M', pad: 'View (⧉)', touch: 'Map' }, music: { kb: 'N', pad: 'X', touch: 'Music' },
  phone: { kb: 'P', pad: 'Y', touch: 'Phone' }, menu: { kb: 'Esc', pad: 'Start (☰)', touch: '☰' }, industry: { kb: 'K', pad: 'X → Industry', touch: 'Music → Industry' },
};
const key = (k) => `<kbd>${K[k][ctx.device()]}</kbd>`;
const songs = (s) => (s.music && s.music.songs) || [];

export const STEPS = [
  { id: 'move', title: 'Get moving',
    text: () => ({ kb: 'Walk with <kbd>W A S D</kbd> and look around by dragging the mouse. Hold <kbd>Shift</kbd> to run.', pad: 'Walk with the <kbd>left stick</kbd> and look with the <kbd>right stick</kbd>. Click the left stick to run.', touch: 'Drag on the <b>left</b> side of the screen to walk and on the <b>right</b> side to look around.' })[ctx.device()],
    done: (s) => moved > 2.5 || !!(s.stats && s.stats.metersWalked > 50) },
  { id: 'outside', title: 'Step outside', text: () => `This is your place. Walk to the front door (follow the gold arrow) and press ${key('use')} to head out into ${ctx.cityName()}.`,
    target: () => ctx.nearest('exit'), done: () => !ctx.inInterior() },
  { id: 'map', title: 'Check your map', text: () => `Press ${key('map')} to open the city map. <b>H</b> is home, blue <b>J</b>s are jobs, the gold <b>★</b> is where shows happen, and pink <b>♪</b>s are clubs and parties. You can also take a taxi from there.`,
    done: (s) => !!s.intro.seen.map },
  { id: 'job', title: 'Get a day job', text: () => `Rent comes out every Monday, and music won't pay at first. Follow the gold marker to a blue <b>J</b> and press ${key('use')} to apply. Each job has set shift times: be there when your shift starts and clock in.`,
    target: () => ctx.nearest('work'), done: (s) => !!s.job },
  { id: 'write', title: 'Write your first song', text: () => `Press ${key('music')} to open the studio app. Make a new song, then fill in the bars (75 words or more) or let the AI songwriter draft it for you. You can also import your own MP3 or WAV.`,
    done: (s) => songs(s).some((x) => x.imported || (x.lyrics && x.lyrics.words >= 75) || x.recorded || (x.sections || []).some((sec) => (sec.bars || []).join(' ').split(/\s+/).filter(Boolean).length >= 75)) },
  { id: 'record', title: 'Record it',
    text: () => ctx.hasGear() ? `You've got gear at home. Go to your recording setup and press ${key('use')}, then record the song.` : `You don't have gear at home yet. Follow the gold marker to a studio and press ${key('use')} to book time and record.`,
    target: () => ctx.hasGear() ? ctx.nearest('home') : ctx.nearest('studio'), done: (s) => songs(s).some((x) => x.recorded || x.imported) },
  { id: 'release', title: 'Drop it', text: () => `Open ${key('music')} and go to <b>Release</b>. Put the song out as a single. A small promo budget helps it get heard. Most first songs start slow, and that's normal.`,
    done: (s) => songs(s).some((x) => x.releaseId) },
  { id: 'post', title: 'Tell the world', text: () => `Press ${key('phone')} and open the social app. Post about your new single to pull in listeners and followers.`,
    done: (s) => !!(s.social && s.social.posts && s.social.posts.length) },
  { id: 'rank', title: 'See where you stand', text: () => `Open Industry (${key('industry')}) to see the charts and your world rank among 12.56 million artists. Everyone else's careers keep moving too.`,
    done: (s) => !!s.intro.seen.industry },
  { id: 'show', title: 'Book a show', text: () => `Follow the gold marker to the <b>★</b> stage and press ${key('use')}. Book an open mic, then come back that night and perform it live in the rhythm game.`,
    target: () => ctx.nearest('stage'), done: (s) => !!(s.shows && ((s.shows.booked || []).length || (s.shows.history || []).length)) },
  { id: 'sleep', title: 'End the day', text: () => `Head home and use your bed to sleep, or open ${key('music')} → <b>Sim</b> to skip ahead a week. The game saves on its own.`,
    target: () => ctx.nearest('home'), done: (s) => !!s.intro.seen.newDay },
];

// While you're working (or your shift is about to start), the card coaches the shift instead of the next step.
// ctx.work() → { kind, place, target, start, end } or null.
function workTip() {
  const w = ctx.work && ctx.work(); if (!w) return null;
  const T = {
    soon: ['Head to work', `Your shift at <b>${w.place}</b> starts at <b>${w.start}</b>. Follow the gold marker and be there on time. The next step of the intro will wait.`],
    clockin: ['Clock in', `Your shift at <b>${w.place}</b> has started. Walk up to the door and press ${key('use')}, then tap <b>Clock in</b>. You can be up to an hour late, but it hurts your rating.`],
    minigame: ['On the clock', `Work the shift: follow the instructions on screen. When it's over you get paid and the intro picks back up.`],
    getvan: ['Get in the work van', `The white company van is parked out front. Walk up to it and press ${key('use')} to get in.`],
    drive: ['Make your deliveries', `Drive to the <b>orange beam</b>. Park close, get out (${key('use')}), and walk up to the door to drop the package before the timer runs out. Your shift ends at <b>${w.end}</b>.`],
    drop: ['Drop the package', `Get out of the van and walk to the door under the orange beam, then press ${key('use')} to deliver it.`],
    backinvan: ['Get back in the van', `Walk back to the work van and press ${key('use')} to get in. ${w.returning ? 'Your shift is over: the van goes back to the depot.' : 'Your next drop is waiting.'}`],
    return: ['Return the van', `Your shift is over. Drive the van back to <b>${w.place}</b> (blue beam) and park it out front to clock out and get paid.${w.called ? ' Your manager already called — hurry.' : ''}`],
  }[w.kind];
  const van = w.vanAway != null && ['drop', 'drive'].includes(w.kind) ? `<span class="iVan">🚐 ${w.vanAway} m</span>` : '';
  return T && { title: T[0], text: T[1] + (w.vanAway != null ? ` Your van is <b>${w.vanAway} m</b> away (the white car on your map).` : ''), target: w.target, timer: (w.timer || '') + van };
}
function ensureCard() {
  if (card) return card;
  card = document.createElement('div'); card.id = 'introCard';
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button'), s = game.state;
    if (!b) { if (phone()) { pinned = !el().classList.contains('compact') ? false : true; openUntil = 0; render(true); } return; }
    if (b.dataset.i === 'skip') { if (s.intro.confirmSkip) { s.intro.done = true; s.intro.skipped = true; render(true); } else { s.intro.confirmSkip = true; render(true); } }
    if (b.dataset.i === 'noskip') { s.intro.confirmSkip = false; render(true); }
    if (b.dataset.i === 'help') ctx.openHelp();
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
  if (!s || !s.intro || (s.intro.done && !s.intro.finished)) { el.classList.add('hidden'); return; }
  let html;
  if (s.intro.finished) {
    html = `<div class="iHead"><b>That's the basics</b></div><p>You're on your own now. A few more things to try: buy a car at a <b>C</b> dealership, meet people and date through your contacts, hit the <b>♪</b> clubs and parties, sign with a label, shoot music videos, and battle at the <b>B</b>.</p><p class="iSmall">Open the menu (${key('menu')}) → <b>Game guide</b> any time to read these tips again.</p><div class="iRow"><button data-i="finish" class="gold">Got it</button></div>`;
  } else {
    const wt = workTip(), st = STEPS[s.intro.step];
    const title = wt ? wt.title : st.title;
    if (title !== lastTitle) { lastTitle = title; openUntil = performance.now() + 7000; pinned = false; }
    html = wt ? `<div class="iHead"><span class="iNum work">💼<span class="iW"> Work</span></span><b>${wt.title}</b>${wt.timer ? `<span class="iTimer">${wt.timer}</span>` : ''}${arrow(wt.target)}</div><p>${wt.text}</p>`
      : `<div class="iHead"><span class="iNum">${s.intro.step + 1}/${STEPS.length}</span><b>${st.title}</b>${arrow(st.target && st.target())}</div><p>${st.text()}</p>
      ${s.intro.confirmSkip ? '<div class="iRow"><span class="iSmall">Skip the intro?</span><button data-i="skip">Yes, skip</button><button data-i="noskip">Keep going</button></div>' : '<div class="iRow"><button data-i="help" class="iLink">All tips</button><button data-i="skip" class="iLink">Skip intro</button></div>'}`;
  }
  if (force || html !== last) { el.innerHTML = html; last = html; }
  const compact = phone() && !s.intro.finished && !s.intro.confirmSkip && !pinned && performance.now() > openUntil;
  el.classList.toggle('compact', compact);
  document.body.classList.toggle('introwork', !!(!s.intro.finished && workTip()));
  el.classList.remove('hidden');
}

// Called every frame from the game loop.
export function updateIntro(dt) {
  const s = game.state; if (!ctx || !s || !s.intro) { if (card) card.classList.add('hidden'); return; }
  const p = ctx.playerPos();
  if (p && lastPos) moved += Math.min(2, Math.hypot(p.x - lastPos.x, p.z - lastPos.z)); lastPos = p ? { x: p.x, z: p.z } : null;
  tick += dt; if (tick < 0.25) return; tick = 0;
  if (!s.intro.done) {
    let guard = 0;
    while (s.intro.step < STEPS.length && STEPS[s.intro.step].done(s) && guard++ < STEPS.length) {
      s.intro.step++; moved = 0;
      bus.emit('toast', s.intro.step < STEPS.length ? `✔ ${STEPS[s.intro.step - 1].title}` : '✔ Intro complete');
    }
    if (s.intro.step >= STEPS.length) { s.intro.done = true; s.intro.finished = true; }
  }
  render(false);
}

// The current target for the minimap marker, or null.
export function introTarget() {
  const s = game.state; if (!ctx || !s || !s.intro || s.intro.done) return null;
  const wt = workTip(); if (wt) return wt.target || null;
  const st = STEPS[s.intro.step]; return st && st.target ? st.target() : null;
}

// The help page: every step's tip, for the Game guide in the menu.
export function guideHtml() {
  return `<h2>Game guide</h2><div class="list">${STEPS.map((st) => `<div class="item col"><div><b>${st.title}</b><small>${st.text()}</small></div></div>`).join('')}
    <div class="item col"><div><b>Beyond the basics</b><small>Cars at <b>C</b> dealerships, gas at <b>G</b>, fixes at <b>M</b>. Meet people on the street and keep in touch through your phone. Clubs and parties are <b>♪</b>. Labels, features, producers, music videos and tours are all in the studio app. Rap battles are at the <b>B</b>.</small></div></div></div>`;
}
export function restartIntro() { const s = game.state; startIntro(s); s.intro.step = 0; }
