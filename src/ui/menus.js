// The look of the big menus: the pause menu frame (tabs across the top, like a console game), the
// Life screen (who you are, need bars, your story by age), the Goals screen and the phone's home screen.
import { game } from '../core/state.js';
import * as cal from '../systems/calendar.js';
import { money } from '../systems/economy.js';
import * as P from '../industry/population.js';
import * as ind from '../industry/industry.js';
import * as goals from '../systems/goals.js';
import * as daily from '../systems/challenges.js';
import * as rv from '../systems/rival.js';
import * as lvl from '../systems/level.js';
import { ensureJournal } from '../systems/journal.js';
import { esc } from './panels.js';

const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
let portrait = () => '';
export const setPortrait = (f) => { portrait = f; };
export const face = (cls = '') => { const u = portrait(); return u ? `<img class="face ${cls}" src="${u}" alt="">` : `<div class="face ${cls}">🎤</div>`; };
// A needs bar: green when it's good, yellow, then red.
export function bar(label, v, text) { const p = Math.max(0, Math.min(100, v)); return `<div class="nb"><span>${label}</span><i><b class="${p < 25 ? 'lo' : p < 55 ? 'mid' : ''}" style="width:${p}%"></b></i>${text != null ? `<em>${text}</em>` : ''}</div>`; }
const meter = (label, v, text) => `<div class="nb gold"><span>${label}</span><i><b style="width:${Math.max(0, Math.min(100, v))}%"></b></i>${text != null ? `<em>${text}</em>` : ''}</div>`;

const TABS = [['main', 'Life'], ['career', 'Career'], ['goals', 'Goals'], ['people', 'People'], ['money', 'Money'], ['settings', 'Settings'], ['guide', 'Help']];
export function frame(view, body) {
  const s = game.state, on = view === 'backup' ? 'settings' : view;
  return `<div class="pm"><div class="pmHead">${face('sm')}<div class="pmWho"><b>${esc(s.player.artistName)}</b><small>${cal.formatDate()} · ${cal.formatTime()}</small></div><div class="pmCash">${money(s.finances.cash)}</div></div>
    <div class="pmTabs">${TABS.filter(([k]) => k !== 'goals' || s.goals).map(([k, n]) => `<button data-action="v" data-v="${k}" class="${on === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="pmBody">${body}</div></div>`;
}
export function lifeView({ place, personality, genre }) {
  const s = game.state, lv = lvl.progress(s).pct * 100, fame = Math.min(100, ind.playerScore()), j = ensureJournal(s), ages = [];
  for (const e of j.slice(-60).reverse()) { const g = ages[ages.length - 1]; if (g && g.age === e.age) g.list.push(e); else ages.push({ age: e.age, list: [e] }); }
  const health = s.body && s.body.health != null ? s.body.health : 100;
  return `<div class="lifeTop">${face('lg')}<div class="lifeInfo"><p>${cal.playerAge()} years old · ${esc(personality)} · ${esc(genre)}<br>${esc(ind.playerTierName())} rapper · ${esc(place)}</p>
      <div class="bars">${bar('Hunger', s.needs.hunger)}${bar('Energy', s.needs.energy)}${bar('Health', health)}${meter('Fame', fame)}${meter(`Level ${s.career.level || 1}`, lv)}</div></div></div>
    <div class="tiles"><button data-action="music"><span>🎙️</span>Music</button><button data-action="industry"><span>📊</span>Industry</button><button data-action="phone" data-app="contacts"><span>💬</span>Contacts</button><button data-action="phone" data-app="work"><span>💼</span>Job</button><button data-action="phone" data-app="homes"><span>🏠</span>Homes</button><button data-action="phone" data-app="garage"><span>🚗</span>Cars</button></div>
    <h3>Your story</h3><div class="story">${ages.map((g) => `<div class="ageH">Age ${g.age}</div>${g.list.map((e) => `<div class="ev"><span>${e.icon}</span><div>${esc(e.text)}<small>${esc(cal.formatDate(e.day * 1440))}</small></div></div>`).join('')}`).join('')}</div>`;
}
// ---------- goals ----------
function goalCard(g, cls = '') {
  const t = goals.progressText(g);
  return `<div class="goal ${cls}"><div class="gT"><b>${esc(g.title)}</b><em>${goals.rewardText(g)}</em></div><p>${g.text}</p>${meter('', goals.progressPct(g), t || `${goals.progressPct(g)}%`)}</div>`;
}
export function dailyHtml() {
  const T = daily.today(); if (!T) return '<p class="hint">Daily challenges start on your third day.</p>';
  return `<div class="dailies">${T.list.map((c) => `<div class="daily ${c.done ? 'done' : ''}"><span>${c.done ? '✔' : '○'}</span><div>${esc(c.text)}<small>${daily.progress(c).toLocaleString('en-US')} / ${c.n.toLocaleString('en-US')}</small></div><em>${daily.reward(c)}</em></div>`).join('')}<p class="hint">Finish all three for an extra ${money(daily.bonus())}.</p></div>`;
}
export function goalsView() {
  const s = game.state; if (!s.goals) return '<p>No goals yet.</p>'; const c = goals.current(s), n = Object.keys(s.goals.done).length;
  return `<h3>Chasing now</h3>${c ? goalCard(c, 'now') : '<p>You did everything. You\'re the GOAT.</p>'}
    <h3>Today's challenges</h3>${dailyHtml()}
    <h3>Coming up</h3><div class="soon">${goals.upNext(s).map((g) => `<div><b>${esc(g.title)}</b><em>${goals.rewardText(g)}</em></div>`).join('')}</div>
    <div class="row"><span class="muted">${n} of ${goals.GOALS.length} goals done</span><button class="ghost" data-action="goalCard">${s.goals.off ? 'Show goal on screen' : 'Hide goal on screen'}</button></div>`;
}
// ---------- the rival ----------
export function rivalView() {
  const s = game.state, r = rv.rival(); if (!r || !r.met) return '<h2>🆚 Rival</h2><p>You don\'t have a rival yet.</p>';
  const me = s.career.monthlyListeners, max = Math.max(1, me, r.ml), pr = P.hometownOf(r.id);
  const unreleased = s.music.songs.filter((x) => x.recorded && !x.releaseId && !x.feat);
  return `<h2>🆚 ${esc(r.name)}</h2><p class="muted">${esc(P.tierName(ind.tierIdxOf(r.id)))} · ${esc(P.GENRE_NAMES[P.genreOf(ind.world(), r.id)] || '')} · from ${esc(pr.city)} · <b>${rv.mood(r)}</b></p>
    <div class="vs"><div class="${me >= r.ml ? 'win' : ''}">${face('sm')}<b>You</b><span>${fmt(me)}</span></div><em>monthly<br>listeners</em><div class="${r.ml > me ? 'win' : ''}"><div class="face sm">😤</div><b>${esc(r.name)}</b><span>${fmt(r.ml)}</span></div></div>
    ${meter('You', me / max * 100)}${meter('Them', r.ml / max * 100)}
    ${r.lastDrop ? `<p>Their latest: <b>"${esc(r.lastDrop.title)}"</b>, ${esc(cal.formatDate(r.lastDrop.day * 1440))}.</p>` : ''}
    <div class="tiles"><button data-action="rTrash"><span>😤</span>Talk trash</button><button data-action="rDiss"><span>🔥</span>Diss track</button><button data-action="rRespect"><span>🤝</span>Show respect</button><button data-action="rProfile"><span>📊</span>Profile</button></div>
    ${r.heat <= -35 ? `<h3>Team up</h3>${unreleased.length ? `<div class="row"><select id="rvSong">${unreleased.map((x) => `<option value="${x.id}">${esc(x.title)}</option>`).join('')}</select><button class="gold" data-action="rTeam">Get them on it</button></div>` : '<p class="hint">You\'re friends now. Record a song and don\'t drop it yet, then come back to put them on it for free.</p>'}` : '<p class="hint">Show respect over time and you can become friends and team up on songs. They also battle at battle night.</p>'}
    <h3>Lately</h3><div class="story">${r.log.slice(-8).reverse().map((e) => `<div class="ev"><div>${esc(e.text)}<small>${esc(cal.formatDate(e.day * 1440))}</small></div></div>`).join('')}</div>`;
}
// ---------- phone home screen ----------
const COLORS = { music: '#e8322b', work: '#3a7bd5', clout: '#1da1a8', shows: '#8a3ffc', contacts: '#2ba84a', bank: '#1d8a5a', homes: '#e08a1e', calendar: '#d64545', goals: '#c79a10', rival: '#b3202a', biz: '#6a5acd', travel: '#2f8fe0', family: '#e86aa0', garage: '#556070', videos: '#a03ac0', awards: '#b8860b', industry: '#34495e' };
export const icon = (id, i) => `<span style="background:${COLORS[id] || '#444'}">${i}</span>`;
export function phoneTop() { return `<div class="phBar"><b>${cal.formatTime()}</b><span>${cal.formatDate()}</span><span>▮▮▮ 🔋</span></div>`; }
export function phoneWidget() {
  const s = game.state; if (!s.goals || (s.intro && !s.intro.done)) return ''; const c = goals.current(s), T = daily.today(); if (!c) return '';
  return `<button class="phWidget" data-action="app" data-app="goals"><small>NEXT GOAL</small><b>${esc(c.title)}</b>${meter('', goals.progressPct(c, s))}${T ? `<small>Today: ${T.list.filter((x) => x.done).length} of 3 challenges done</small>` : ''}</button>`;
}
