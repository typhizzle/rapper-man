// Life screens: the phone (contacts & dating, Clout social app, bank, properties, businesses,
// travel, calendar) plus the panels you get at venues, the realtor, the furniture store and the hotel.
// main.js passes in a small context (travel, sleep, rebuild home) so this file never touches the 3D scene.
import { game } from '../core/state.js';
import * as cal from '../systems/calendar.js';
import { money, transact, spend } from '../systems/economy.js';
import * as cars from './carsui.js';
import { restore } from '../systems/needs.js';
import { CITIES } from '../data/cities.js';
import * as rel from '../systems/relations.js';
import * as sm from '../systems/socialmedia.js';
import * as inbox from '../systems/inbox.js';
import * as prop from '../systems/property.js';
import { bus } from '../core/events.js';
import * as biz from '../systems/business.js';
import * as night from '../systems/nightlife.js';
import * as P from '../industry/population.js';
import * as ind from '../industry/industry.js';
import { openPanel, closePanel, openDialog, closeDialog, esc } from './panels.js';
import { toast } from './hud.js';
import { openArtist } from './industryui.js';
import * as stage from './stageui.js';
import * as shows from '../systems/shows.js';
import * as agenda from '../systems/agenda.js';
import * as jobs from '../systems/jobs.js';
import * as menus from './menus.js';
import * as rv from '../systems/rival.js';
import * as music from '../systems/music.js';

let ctx = {};
export function initLife(c) { ctx = c; }
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const back = (to = 'home') => `<button class="ghost" data-action="app" data-app="${to}">Back</button>`;
const msg = (r) => toast(r.text || r.msg || '', 3500);

// ---------------- net worth ----------------
export function netWorth() {
  const s = game.state;
  const parts = { cash: s.finances.cash, property: prop.equity(), business: biz.bizValue() };
  return { ...parts, total: parts.cash + parts.property + parts.business };
}

// ---------------- the phone ----------------
const APPS = [
  ['contacts', 'Contacts', '👥'], ['clout', 'Clout', '📣'], ['calendar', 'Calendar', '📅'], ['work', 'Work', '💼'], ['bank', 'Bank', '💵'],
  ['homes', 'Homes', '🏠'], ['biz', 'Business', '🏪'], ['travel', 'Travel', '✈️'], ['family', 'Family', '👶'],
  ['garage', 'Garage', '🚗'], ['shows', 'Shows', '🎤'], ['videos', 'Videos', '🎬'], ['awards', 'Awards', '🏆'],
];
// What a new player needs; everything else is under More.
const MAIN_APPS = ['work', 'clout', 'shows', 'contacts', 'bank', 'homes'];
export function openPhone(app = 'home', arg) {
  bus.emit('uiOpened', 'phone');
  const s = game.state; rel.ensureSocial(s);
  if (app === 'shows') return stage.openShows(shows.tonight() ? 'upcoming' : 'book');
  if (app === 'videos') return stage.openVideos();
  if (app === 'awards') return stage.openAwards();
  const views = { home: phoneHome, work: workApp, contacts, contact: contactView, clout, calendar, bank, homes, biz: bizApp, travel, family, wedplan, wedding, garage: () => cars.garageView(), goals: goalsApp, rival: rivalApp };
  const v = (views[app] || phoneHome)(arg);
  openPanel(`<div class="phone${app === 'home' || !views[app] ? ' handset' : ''}">${v.html}</div>`, (act, ds, el) => {
    if (act === 'app' && ds.app === 'shows') return stage.openShows(shows.tonight() ? 'upcoming' : 'book');
    if (act === 'app' && ds.app === 'videos') return stage.openVideos();
    if (act === 'app' && ds.app === 'awards') return stage.openAwards();
    if (act === 'moreapps') { document.querySelector('.phone .apps').classList.add('all'); return; }
    if (act === 'app') return openPhone(ds.app, ds.arg);
    if (act === 'ext') { closePanel(); return ctx[ds.fn] && ctx[ds.fn](); }
    v.on && v.on(act, ds, el);
  }, null, { wide: app !== 'home', plain: true });
  document.getElementById('panelCard').classList.toggle('phoneCard', app === 'home' || !views[app]);
}
function goalsApp() {
  return { html: `<h2>⭐ Goals</h2>${menus.goalsView()}<div class="row">${back()}</div>`, on: (a) => { if (a === 'goalCard') { const g = game.state.goals; g.off = !g.off; openPhone('goals'); } } };
}
function rivalApp() {
  return { html: `${menus.rivalView()}<div class="row">${back()}</div>`, on: (a) => {
    const r = rv.rival(); if (!r) return;
    if (a === 'rTrash') { toast(rv.trashTalk(), 4000); return openPhone('rival'); }
    if (a === 'rRespect') { toast(rv.respect(), 4000); return openPhone('rival'); }
    if (a === 'rProfile') { closePanel(); return openArtist(r.id); }
    if (a === 'rDiss') { const y = music.newSong(`Diss for ${r.name}`.slice(0, 60), game.state.player.genre); y.diss = r.name; y.dissId = r.id; closePanel(); return ctx.song(y.id); }
    if (a === 'rTeam') { const q = rv.teamUp(document.getElementById('rvSong').value); toast(q.msg, 4500); ctx.save(); return openPhone('rival'); }
  } };
}
function phoneHome() {
  const s = game.state, p = rel.partner();
  const app = (id, n, i, more, badge = '') => `<button class="appbtn${more ? ' more' : ''}" data-action="app" data-app="${id}">${menus.icon(id, i)}${n}${badge}</button>`;
  const extra = [...(s.goals && (!s.intro || s.intro.done) ? [app('goals', 'Goals', '⭐')] : []), ...(s.rival && s.rival.met && !s.rival.gone ? [app('rival', 'Rival', '🆚')] : [])].join('');
  return { html: `${menus.phoneTop()}<div class="phCash">${money(s.finances.cash)}${p ? `<small>❤ ${esc(p.name)}</small>` : ''}</div>${menus.phoneWidget()}
    <div class="apps"><button class="appbtn first" data-action="ext" data-fn="music">${menus.icon('music', '🎙️')}Music</button>${[...APPS].sort((a, b) => MAIN_APPS.includes(b[0]) - MAIN_APPS.includes(a[0])).map(([id, n, i]) => (id === APPS.find((a) => !MAIN_APPS.includes(a[0]))[0] ? extra : '') + app(id, n, i, !MAIN_APPS.includes(id), id === 'calendar' && night.invitedTonight() ? '<b class="badge">•</b>' : id === 'clout' && inbox.unread() ? `<b class="badge">${inbox.unread()}</b>` : '')).join('')}
    <button class="appbtn more" data-action="ext" data-fn="industry">${menus.icon('industry', '📊')}Industry</button><button class="appbtn moretoggle" data-action="moreapps">${menus.icon('more', '⋯')}More</button></div>
    <button class="phHome" data-action="close" aria-label="Put phone away"></button>` };
}

// ---------------- contacts & relationships ----------------
function statusLine(k) {
  const st = rel.STATUS[k.status] || '';
  return `${st ? `<b>${st}</b> · ` : ''}${esc(rel.label(k))} · friendship ${Math.round(k.friendship)} · trust ${Math.round(k.trust)} · loyalty ${Math.round(k.loyalty || 0)}${rel.isRomantic(k) || k.romance > 5 ? ` · romance ${Math.round(k.romance)}` : ''} · compatibility ${Math.round(k.compat)}`;
}
function contacts() {
  const s = game.state, list = Object.values(s.contacts).sort((a, b) => (rel.isRomantic(b) - rel.isRomantic(a)) || b.friendship - a.friendship);
  return { html: `<h2>👥 Contacts</h2><p class="muted">Meet people by talking to them around the city, at clubs and parties.</p>
    <div class="list">${list.map((k) => `<div class="item"><div><b>${esc(k.name)}</b>${k.artistId != null ? ' <span class="tag">artist</span>' : ''}${menus.bar(rel.isRomantic(k) ? 'Romance' : 'Friendship', rel.isRomantic(k) ? k.romance : Math.max(0, k.friendship))}<small>${statusLine(k)} · ${esc(k.job || '')}</small></div><button data-action="app" data-app="contact" data-arg="${esc(k.key)}">Open</button></div>`).join('') || '<p>No contacts yet.</p>'}</div>
    <div class="row">${back()}</div>` };
}
function contactView(key) {
  const k = rel.contact(key); if (!k) return contacts();
  const s = game.state, st = k.status, rom = rel.isRomantic(k), att = rel.attracted(k), other = rel.partner();
  const act = (a, label, extra = '', dis = false) => `<button data-action="${a}" data-key="${esc(key)}" ${extra} ${dis ? 'disabled' : ''}>${label}</button>`;
  const rows = [];
  rows.push(`<div class="row">${act('text', 'Text')}${Object.entries(rel.HANGOUTS).map(([id, H]) => act('hang', `${H.name}${H.cost ? ` (${money(H.cost)})` : ''}`, `data-kind="${id}"`)).join('')}</div>`);
  rows.push(`<div class="row">${rel.GIFTS.map((g) => act('gift', `Gift: ${g.name} (${money(g.cost)})`, `data-gift="${g.id}"`)).join('')}</div>`);
  if (att && !rom) rows.push(`<div class="row">${act('flirt', 'Flirt')}${act('askout', 'Ask out', '', !!other)}</div>`);
  if (rom) {
    rows.push(`<div class="row">${Object.entries(rel.DATES).map(([id, D]) => act('date', `${D.name} (${money(D.cost)})`, `data-kind="${id}"`)).join('')}${act('flirt', 'Flirt')}</div>`);
    const r2 = [];
    if (st === 'dating') r2.push(act('official', 'Make it official'));
    if (st === 'partner') r2.push(...rel.RINGS.map((x) => act('propose', `Propose: ${x.name} (${money(x.cost)})`, `data-ring="${x.id}"`)));
    if (st === 'engaged') r2.push(s.family.plannedWedding ? `<button data-action="app" data-app="family">Wedding planned: ${esc(cal.formatDate(s.family.plannedWedding.day * 1440))}</button>` : `<button class="gold" data-action="app" data-app="wedplan" data-arg="${esc(key)}">Plan the wedding</button>`, act('wed', `Courthouse today (${money(500)})`, 'data-kind="courthouse"'), `<label class="chk"><input type="checkbox" id="prenup"> Prenup</label>`);
    if (['partner', 'engaged', 'married'].includes(st)) r2.push(act('baby', 'Try for a baby'));
    r2.push(st === 'married' ? act('divorce', `Divorce (about ${money(rel.divorceCost(k))})`) : act('breakup', 'Break up'));
    rows.push(`<div class="row">${r2.join('')}</div>`);
  }
  if (k.artistId != null) rows.push(`<div class="row"><button data-action="artist" data-id="${k.artistId}">Artist profile</button></div>`);
  return {
    html: `<h2>${esc(k.name)}</h2><p>${statusLine(k)}</p><p class="muted">${k.age ? `${k.age} · ` : ''}${esc(k.job || '')}${k.knowsYouRap ? ' · knows you rap' : ''}${k.since != null && rom ? ` · together ${cal.dayIndex() - k.since} days` : ''}</p>
      ${rows.join('')}
      <h3>Memories</h3><div class="list">${(k.notes || []).slice().reverse().map((n) => `<div class="item"><small>${esc(n)}</small></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</div>
      <div class="row">${back('contacts')}</div>`,
    on: (a, ds) => {
      let r;
      if (a === 'artist') { closePanel(); return openArtist(Number(ds.id)); }
      if (a === 'text') r = rel.text(key);
      if (a === 'hang') r = rel.hangOut(key, ds.kind);
      if (a === 'gift') r = rel.gift(key, ds.gift);
      if (a === 'flirt') r = rel.flirt(key);
      if (a === 'askout') r = rel.askOut(key);
      if (a === 'date') r = rel.date(key, ds.kind);
      if (a === 'official') r = rel.makeOfficial(key);
      if (a === 'propose') r = rel.propose(key, ds.ring);
      if (a === 'wed') r = rel.wed(key, ds.kind, !!document.getElementById('prenup')?.checked);
      if (a === 'baby') r = rel.tryForBaby(key);
      if (a === 'breakup') { if (!confirm(`Break up with ${k.name}?`)) return; r = rel.breakUp(key); }
      if (a === 'divorce') { if (!confirm(`Divorce ${k.name}? It will cost about ${money(rel.divorceCost(k))}.`)) return; r = rel.divorce(key); }
      if (r) { msg(r); ctx.save && ctx.save(); openPhone('contact', key); }
    },
  };
}
const dayStr = (d) => cal.formatDate(d * 1440);
function wedplan(key) {
  const s = game.state, k = rel.contact(key); if (!k || k.status !== 'engaged') return family();
  const guests = Object.values(s.contacts).filter((c) => c.key !== key && c.friendship >= 15 && !rel.isRomantic(c));
  const d0 = cal.dayIndex(), dates = []; for (let n = 3; n <= 365; n += n < 30 ? 1 : 7) dates.push(d0 + n);
  return { html: `<h2>💍 Plan your wedding</h2><p class="muted">With <b>${esc(k.name)}</b>. You pay when you book. Be there on the day: the ceremony starts when you open the Family app or your calendar that day. Miss it and ${esc(k.name.split(' ')[0])} gets left at the altar.</p>
    <div class="row tight"><label>Kind <select id="wKind">${rel.WEDDINGS.map((w) => `<option value="${w.id}">${esc(w.name)} — ${money(w.cost)} (plan ${rel.WEDDING_LEAD[w.id]}+ days)</option>`).join('')}</select></label>
      <label>Date <select id="wDay">${dates.map((d) => `<option value="${d}">${esc(dayStr(d))}</option>`).join('')}</select></label>
      <label class="chk"><input type="checkbox" id="wPrenup"> Prenup</label></div>
    <h3>Guest list</h3><p class="muted">Guests cost extra per head at bigger weddings. Friends you invite get closer; famous guests bring attention.</p>
    <div class="row tight">${guests.map((c) => `<label class="chk"><input type="checkbox" class="wGuest" value="${esc(c.key)}" checked> ${esc(c.name)}${c.artistId != null ? ' ★' : ''}</label>`).join('') || '<span class="muted">No close friends yet: it can be just the two of you.</span>'}</div>
    <div class="row"><button class="gold" data-action="book">Book the wedding</button>${back('contacts')}</div>`,
    on: (a) => { if (a !== 'book') return; const kind = document.getElementById('wKind').value, day = Number(document.getElementById('wDay').value), lead = rel.WEDDING_LEAD[kind];
      const g = [...document.querySelectorAll('.wGuest:checked')].map((x) => x.value);
      const r = rel.planWedding(key, kind, Math.max(day, cal.dayIndex() + lead), !!document.getElementById('wPrenup').checked, g); msg(r); if (r.ok) { ctx.save && ctx.save(); openPhone('family'); } } };
}
function wedding() {
  const w = rel.weddingToday(); if (!w) return family(); const k = rel.contact(w.key), W = rel.WEDDINGS.find((x) => x.id === w.kind);
  return { html: `<h2>💒 Your wedding day</h2><p>${esc(W.name)} · ${w.guests.length} guests are here. ${esc(k.name)} is waiting at the end of the aisle.</p>
    <p class="muted">Pick your vows:</p><div class="list">
      <div class="item"><div><b>Heartfelt</b><small>Say everything you feel. Safe and moving.</small></div><button data-action="vow" data-v="heartfelt">Say these</button></div>
      <div class="item"><div><b>Funny</b><small>Make the room laugh. Big win if it lands, awkward if it doesn't.</small></div><button data-action="vow" data-v="funny">Say these</button></div>
      <div class="item"><div><b>Short and sweet</b><small>Keep it simple.</small></div><button data-action="vow" data-v="short">Say these</button></div></div>`,
    on: (a, ds) => { if (a !== 'vow') return; const r = rel.attendWedding(ds.v); msg(r); ctx.save && ctx.save(); openPhone('family'); } };
}
function family() {
  const s = game.state, p = rel.partner(), preg = s.family.pregnancy, pw = s.family.plannedWedding, wt = rel.weddingToday();
  const wedHtml = pw ? `<div class="statcard"><b>💍 Wedding: ${esc(dayStr(pw.day))}</b> · ${esc(rel.WEDDINGS.find((x) => x.id === pw.kind).name)} · ${pw.guests.length} guests${pw.prenup ? ' · prenup' : ''}
      <div class="row">${wt ? '<button class="gold" data-action="app" data-app="wedding">It\'s today — go to your wedding</button>' : `<span class="muted">${pw.day - cal.dayIndex()} days to go</span>`}<button class="ghost" data-action="cancelwed">Call it off</button></div></div>` : '';
  const babyHtml = preg ? `<div class="statcard"><b>👶 Baby due ${esc(dayStr(preg.dueDay))}</b> (${preg.dueDay - cal.dayIndex()} days)
      <div class="row tight"><label>If it's a boy <input id="nBoy" value="${esc(preg.names?.male || '')}" placeholder="Name"></label><label>If it's a girl <input id="nGirl" value="${esc(preg.names?.female || '')}" placeholder="Name"></label><button data-action="names">Save names</button></div></div>` : '';
  return { on: (a) => {
      if (a === 'cancelwed') { if (!confirm('Call off the wedding? You only get part of the money back.')) return; msg(rel.cancelWedding()); ctx.save && ctx.save(); return openPhone('family'); }
      if (a === 'names') { const b = document.getElementById('nBoy').value, g = document.getElementById('nGirl').value; if (b) rel.nameBaby('male', b); if (g) rel.nameBaby('female', g); toast('Names saved.'); ctx.save && ctx.save(); return openPhone('family'); }
    }, html: `<h2>👶 Family</h2>
    <p>${p ? `${esc(rel.STATUS[p.status])}: <b>${esc(p.name)}</b>` : 'Single.'}</p>${wedHtml}${babyHtml}
    <div class="list">${s.children.map((c) => `<div class="item"><div><b>${esc(c.name)}</b><small>${rel.childAge(c)} years old · ${c.gender === 'male' ? 'son' : 'daughter'} · born ${esc(dayStr(c.bornDay))}</small></div></div>`).join('') || '<p class="muted">No kids yet.</p>'}</div>
    ${s.children.length ? `<p class="muted">Childcare: ${money(rel.CHILD_WEEKLY * s.children.length)}/week.</p>` : ''}
    ${s.family.weddings.length ? `<p class="muted">Married ${esc(dayStr(s.family.weddings.slice(-1)[0].day))}${s.family.weddings.length > 1 ? ` · ${s.family.weddings.length} weddings` : ''}</p>` : ''}
    <div class="row">${back()}</div>` };
}

// ---------------- Clout (social media) ----------------
let photoData = null, cloutTab = 'feed', dmOpen = null;
const dmWho = (f) => `${f.verified ? '✔ ' : ''}${esc(f.name)} <small class="muted">${esc(f.handle || '')}</small>`;
function clout() {
  const so = inbox.ensureInbox(), un = inbox.unread();
  const tabs = `<h2>📣 Clout</h2><div class="row tight ctabs">${[['feed', 'Feed'], ['dms', `Messages${un ? ` (${un})` : ''}`], ['mine', 'Your posts']].map(([k, n]) => `<button class="${cloutTab === k ? 'gold' : ''}" data-action="ctab" data-v="${k}">${n}</button>`).join('')}</div>`;
  const common = (a, ds) => {
    if (a === 'ctab') { cloutTab = ds.v; dmOpen = null; return openPhone('clout'), true; }
    if (a === 'artist') { closePanel(); return openArtist(Number(ds.id)), true; }
    return false;
  };
  if (cloutTab === 'dms' && dmOpen) {
    const m = so.dms.find((x) => x.id === dmOpen); if (m) inbox.markRead(m.id);
    return { html: `${tabs}<div class="row tight"><button class="ghost" data-action="dmback">← Messages</button></div>
      <h3>${m ? dmWho(m.from) : ''}</h3>${m && m.from.artistId != null ? `<p><a class="alink" data-action="artist" data-id="${m.from.artistId}">View profile</a></p>` : ''}
      <div class="dmthread">${m ? m.thread.map((t) => `<div class="bub ${t.me ? 'me' : ''}">${esc(t.text)}</div>`).join('') : '<p>That message is gone.</p>'}</div>
      ${m ? `<div class="row tight"><input id="dmText" maxlength="280" placeholder="Write a reply…" style="flex:1"><button class="gold" data-action="dmsend">Send</button></div>` : ''}`,
      on: (a, ds) => { if (common(a, ds)) return; if (a === 'dmback') { dmOpen = null; return openPhone('clout'); }
        if (a === 'dmsend') { const r = inbox.reply(dmOpen, document.getElementById('dmText').value); msg(r); ctx.save && ctx.save(); return openPhone('clout'); } } };
  }
  if (cloutTab === 'dms') {
    const list = so.dms.slice().reverse();
    return { html: `${tabs}<p class="muted">${list.length ? 'Tap a message to read it and reply.' : 'No messages yet. Drop music and post, and people will start sliding in.'}${so.knownBy.length ? ` · ${so.knownBy.length} celebrit${so.knownBy.length === 1 ? 'y knows' : 'ies know'} who you are` : ''}</p>
      <div class="list">${list.slice(0, 60).map((m) => `<button class="item dmrow ${m.read ? '' : 'unread'}" data-action="dmopen" data-id="${m.id}"><div><b>${dmWho(m.from)}</b><small>${esc(m.thread[m.thread.length - 1].text).slice(0, 90)}</small></div><small class="muted">${cal.dayIndex() - m.day ? `${cal.dayIndex() - m.day}d` : 'today'}</small></button>`).join('')}</div>
      ${list.some((m) => !m.read) ? '<div class="row"><button class="ghost" data-action="readall">Mark all read</button></div>' : ''}`,
      on: (a, ds) => { if (common(a, ds)) return; if (a === 'dmopen') { dmOpen = ds.id; return openPhone('clout'); } if (a === 'readall') { so.dms.forEach((m) => { m.read = true; }); return openPhone('clout'); } } };
  }
  if (cloutTab === 'mine') {
    const posts = so.posts.filter((p) => p.kind !== 'reply').slice(-20).reverse();
    return { html: `${tabs}<p class="muted">Your posts and what people are saying. Reply to any comment.</p>
      <div class="list">${posts.length ? posts.map((p) => `<div class="item col"><div>${esc(p.text)}</div>${p.photo ? `<img src="${p.photo}" style="max-width:220px;border-radius:8px">` : ''}<small class="muted">${fmt(p.likes)} likes · ${fmt(p.comments)} comments · ${fmt(p.shares)} shares${p.viral ? ' · 🔥 viral' : ''}${p.backlash ? ' · 👎 backlash' : ''}</small>
        ${(p.thread || []).map((c) => `<div class="cmt"><b>${dmWho(c.from)}</b> ${esc(c.text)}${c.replies.map((q) => `<div class="cmt sub"><b>${q.me ? 'You' : esc(c.from.name)}</b> ${esc(q.text)}</div>`).join('')}
          <div class="row tight"><input id="cr_${esc(c.id)}" maxlength="200" placeholder="Reply…"><button data-action="creply" data-post="${esc(p.id)}" data-c="${esc(c.id)}">Reply</button></div></div>`).join('')}</div>`).join('') : '<p>You haven\'t posted yet. Go to Feed and post something.</p>'}</div>`,
      on: (a, ds) => { if (common(a, ds)) return; if (a === 'creply') { const r = inbox.replyComment(ds.post, ds.c, document.getElementById('cr_' + ds.c).value); msg(r); ctx.save && ctx.save(); return openPhone('clout'); } } };
  }
  const F = cloutFeed();
  return { html: tabs + F.html.replace('<h2>📣 Clout</h2>', ''), on: (a, ds) => { if (common(a, ds)) return; return F.on(a, ds); } };
}
function cloutFeed() {
  const s = game.state, so = sm.ensureSocialMedia(s), tr = sm.trends();
  const targets = [...new Set([...(s.industry?.followed || []), ...Object.values(s.contacts).filter((k) => k.artistId != null).map((k) => k.artistId), ...(s.beef?.beefs || []).map((b) => b.targetId)])].filter((id) => id != null).slice(0, 40);
  const rels = (s.music.releases || []).slice(-6).reverse();
  const feed = sm.feed(30);
  return {
    html: `<h2>📣 Clout</h2><p class="muted">${fmt(s.career.followers)} followers · reputation ${Math.round(s.career.reputation || 0)} · buzz ×${sm.buzzMult().toFixed(2)} · trending: ${tr.map(esc).join(' ')}</p>
      <div class="statcard"><div class="row tight"><select id="cKind">${Object.entries(sm.KINDS).filter(([k]) => k !== 'reply').map(([k, K]) => `<option value="${k}">${K.name}</option>`).join('')}</select>
        <select id="cTrend">${tr.map((t) => `<option>${esc(t)}</option>`).join('')}</select>
        <select id="cTarget"><option value="">— artist (for call-outs) —</option>${targets.map((id) => `<option value="${id}">${esc(P.nameOf(id))}</option>`).join('')}</select>
        <select id="cRel"><option value="">— release (for announcements) —</option>${rels.map((r) => `<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select></div>
        <textarea id="cText" rows="3" maxlength="280" placeholder="What's on your mind?" style="width:100%"></textarea>
        <div class="row tight"><label class="btn">📷 Picture<input type="file" id="cPhoto" accept="image/*" hidden></label><span id="cPhotoName" class="muted">${photoData ? 'picture attached' : ''}</span>
        <button data-action="hottake">Hot take idea</button><button class="gold" data-action="post">Post</button></div></div>
      <h3>Feed</h3><div class="list">${feed.map((f) => `<div class="item col"><div><b>${f.mine ? 'You' : `<a class="alink" data-action="artist" data-id="${f.artistId}">${esc(f.name)}</a>`}</b>${f.aboutYou ? ' <span class="chip">about you</span>' : ''} <small>· ${fmt(f.likes)} likes${f.viral ? ' · 🔥 viral' : ''}${f.backlash ? ' · 👎 backlash' : ''}</small></div><div>${esc(f.text)}</div>${f.photo ? `<img src="${f.photo}" style="max-width:220px;border-radius:8px">` : ''}${!f.mine && f.artistId != null ? `<div class="row tight"><input id="r_${esc(f.id)}" placeholder="Reply…" maxlength="200"><button data-action="reply" data-id="${f.artistId}" data-post="${esc(f.id)}">Reply</button></div>` : ''}</div>`).join('')}</div>
      <div class="row">${back()}</div>`,
    on: (a, ds) => {
      if (a === 'artist') { closePanel(); return openArtist(Number(ds.id)); }
      if (a === 'hottake') { const h = sm.hotTakes(); document.getElementById('cText').value = h[Math.floor(Math.random() * h.length)]; document.getElementById('cKind').value = 'hottake'; return; }
      if (a === 'post') {
        const kind = document.getElementById('cKind').value, target = document.getElementById('cTarget').value, relId = document.getElementById('cRel').value;
        let text = document.getElementById('cText').value;
        if (kind === 'trend') text = `${text} ${document.getElementById('cTrend').value}`.trim();
        if (kind === 'callout' && !target) return toast('Pick who you are calling out.');
        if (kind === 'announce' && !relId) return toast('Pick the release you are announcing.');
        const r = sm.post({ kind, text, photo: photoData, targetId: target ? Number(target) : null, releaseId: relId || null, trend: kind === 'trend' ? document.getElementById('cTrend').value : null });
        if (r.ok) photoData = null; msg(r); ctx.save && ctx.save(); return openPhone('clout');
      }
      if (a === 'reply') {
        const t = document.getElementById('r_' + ds.post)?.value || '';
        const r = sm.post({ kind: 'reply', text: t, targetId: Number(ds.id), replyTo: ds.post }); msg(r); return openPhone('clout');
      }
    },
  };
}
// Picture upload: shrink to 320px so saves stay small.
document.addEventListener('change', (e) => {
  if (e.target.id !== 'cPhoto' || !e.target.files[0]) return;
  const img = new Image(), url = URL.createObjectURL(e.target.files[0]);
  img.onload = () => { const sc = Math.min(1, 320 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * sc; c.height = img.height * sc; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); photoData = c.toDataURL('image/jpeg', 0.7); URL.revokeObjectURL(url); const n = document.getElementById('cPhotoName'); if (n) n.textContent = 'picture attached'; };
  img.src = url;
});

// ---------------- work schedule ----------------
function workApp() {
  const s = game.state, j = s.job, d = cal.dayIndex(), mon = d - (((d % 7) + 7) % 7);
  if (!j) return { html: `<h2>💼 Work</h2><p>You don't have a day job. Every job works Monday to Friday with weekends off. Apply at a blue <b>J</b> on the map.</p>
    <div class="list">${Object.entries(jobs.JOBS).map(([id, J]) => `<div class="item"><div><b>${esc(J.title)}</b> · ${esc(R_THEME().work[id])}<small>${esc(jobs.scheduleText(id))} · ${id === 'delivery' ? `${money(J.perDrop)} per drop + tips` : `${money(J.wage)}/hour`}</small></div></div>`).join('')}</div>` };
  const J = jobs.JOBS[j.id], nx = jobs.nextShift();
  const label = { good: '✅ Worked', worked: '✔ Worked', missed: '❌ Missed' };
  const cells = [];
  for (let k = 0; k < 7; k++) {
    const day = mon + k, sh = jobs.shiftOn(j.id, day), st = jobs.dayStatus(j, day);
    const when = cal.formatDate(day * 1440).replace(/, \d{4}$/, '');
    const what = !sh ? '<span class="off">Off</span>' : `${cal.formatTime(sh.start)} – ${cal.formatTime(sh.end)}`;
    const tag = st ? label[st] : day === d && j.task ? '🟢 Working now' : day === d && sh && cal.totalMinutes() < sh.start + jobs.START_WINDOW ? '⏰ Today' : day < d && sh && day >= j.hiredDay ? '—' : '';
    cells.push(`<div class="item wday${day === d ? ' today' : ''}${!sh ? ' dayoff' : ''}"><div><b>${when}</b><small>${what}</small></div><span>${tag}</span></div>`);
  }
  return { html: `<h2>💼 Work</h2><p><b>${esc(J.title)}</b> at ${esc(R_THEME().work[j.id])}<br><small>${esc(jobs.scheduleText(j.id))} · weekends off</small></p>
    <div class="nextshift">Next shift: <b>${esc(nx ? jobs.shiftLabel(nx) : 'none')}</b></div>
    <h3>This week</h3><div class="list">${cells.join('')}</div>
    <p class="hint">Clock in at ${esc(R_THEME().work[j.id])} when your shift starts (up to an hour late is allowed). Miss ${jobs.MISSES_TO_FIRE} shifts in a row and you're fired.${j.missStreak ? ` You've missed ${j.missStreak} in a row.` : ''}</p>
    <p><small>${j.shifts} shifts · ${money(j.earned)} earned · rating ${j.rating}/100</small></p>
    <div class="row"><button data-action="howto">How this job works</button></div>`,
    on: (act) => { if (act === 'howto') { closePanel(); ctx.jobHowTo && ctx.jobHowTo(j.id); } } };
}

// ---------------- calendar ----------------
function calendar() {
  const s = game.state, n = night.ensureNight(s), items = [];
  const inv = n.invites.filter((i) => i.day >= cal.dayIndex() - 1 && !i.used);
  for (const i of inv) items.push(`🎉 <b>${esc(i.host || 'Private party')}</b> — celebrity party ${i.day === cal.dayIndex() ? 'tonight' : 'on day ' + (i.day + 1)} (${esc(R_THEME().districts.luxury)})`);
  if (s.family.pregnancy) items.push(`👶 <b>${esc(dayStr(s.family.pregnancy.dueDay))}</b> — Baby due (${s.family.pregnancy.dueDay - cal.dayIndex()} days)`);
  if (rel.weddingToday()) items.push('💒 <b>Today</b> — your wedding! <button class="gold" data-action="app" data-app="wedding">Go</button>');
  const p = rel.partner(); if (p) { const since = cal.dayIndex() - (p.lastDateDay ?? p.since ?? cal.dayIndex()); if (since > 6) items.push(`❤ ${esc(p.name)} hasn't had a date in ${since} days`); }
  for (const it of agenda.items()) if (it.kind !== 'party' && it.kind !== 'baby') items.push(`${{ show: '🎤', awards: '🏆', wedding: '💍', job: '💼' }[it.kind] || '•'} <b>${esc(cal.formatDate(it.day * 1440))}</b> — ${esc(it.text)}`);
  items.push(`🏠 Rent/bills charged every Monday (${money(weeklyBills())}/week)`);
  const wk = ['Friday & Saturday nights: house parties in the hood', 'Clubs open 9 PM – 3 AM', 'Restaurants 11 AM – 11 PM'];
  return { html: `<h2>📅 Calendar</h2><p>${cal.formatDate()}</p><div class="list">${items.map((i) => `<div class="item"><div>${i}</div></div>`).join('')}</div><div class="row"><button data-action="ext" data-fn="sim">Sim until the next event…</button></div><h3>Around town</h3><div class="list">${wk.map((w) => `<div class="item"><small>${w}</small></div>`).join('')}</div><div class="row">${back()}</div>` };
}
const R_THEME = () => CITIES[game.state.cityId] || CITIES.houston;
export function weeklyBills() {
  const s = game.state, info = prop.homeInfo(s);
  return (info ? info.rentWeekly : 0) + prop.ensureProps(s).reduce((a, p) => a + prop.maintOf(p) + (p.mortgage ? p.mortgage.weekly : 0), 0) + s.children.length * rel.CHILD_WEEKLY;
}

// ---------------- bank ----------------
function bank() {
  const s = game.state, nw = netWorth();
  return { html: `<h2>💵 Bank</h2>
    <div class="statcard"><p>Cash <b>${money(nw.cash)}</b></p><p>Property equity ${money(nw.property)} · Businesses ${money(nw.business)}</p><p><b>Net worth ${money(nw.total)}</b> · weekly bills about ${money(weeklyBills())}</p></div>
    <h3>Recent transactions</h3><div class="list">${s.finances.ledger.slice(-25).reverse().map((l) => `<div class="item"><div>${esc(l.label)}<small>Day ${l.day + 1}</small></div><b style="color:${l.amount < 0 ? '#ff8a80' : '#9cff8a'}">${money(l.amount)}</b></div>`).join('')}</div>
    <div class="row">${back()}</div>` };
}

// ---------------- homes (also the realtor) ----------------
function homes(cityId) {
  const s = game.state; cityId = cityId || s.cityId; prop.ensureProps(s);
  const info = prop.homeInfo(s), mine = s.properties;
  const cities = Object.keys(CITIES);
  return {
    html: `<h2>🏠 Homes</h2><p>You live in: <b>${esc(info ? info.name : '?')}</b> in ${esc(CITIES[info?.cityId || s.home.cityId || s.cityId]?.name || '')}${info && info.rentWeekly ? ` · rent ${money(info.rentWeekly)}/week` : ''}</p>
      <h3>Your properties</h3><div class="list">${mine.map((p) => { const here = s.home.propId === p.id; return `<div class="item"><div><b>${esc(prop.PROPS[p.type].name)}</b> · ${esc(CITIES[p.cityId].name)}${here ? ' <span class="tag">home</span>' : ''}${p.rentedOut ? ' <span class="tag">rented out</span>' : ''}<small>Worth ${money(prop.valueOf(p))}${p.mortgage ? ` · owe ${money(p.mortgage.balance)} (${money(p.mortgage.weekly)}/wk)` : ''} · upkeep ${money(prop.maintOf(p))}/wk${p.rentedOut ? ` · tenants pay ${money(prop.tenantRent(p))}/wk` : ''} · ${p.furniture.length} furniture</small></div>
        ${here ? '' : `<button data-action="movein" data-id="${p.id}">Move in</button><button data-action="rentout" data-id="${p.id}" data-on="${p.rentedOut ? 0 : 1}">${p.rentedOut ? 'End lease' : 'Rent out'}</button><button data-action="sell" data-id="${p.id}">Sell</button>`}</div>`; }).join('') || '<p class="muted">You don\'t own anything yet.</p>'}</div>
      <h3>For sale & rent in <select id="hCity">${cities.map((c) => `<option value="${c}" ${c === cityId ? 'selected' : ''}>${esc(CITIES[c].name)}</option>`).join('')}</select></h3>
      <p class="muted">Housing market index ${(s.market.idx * 100).toFixed(0)} (100 = normal). Mortgages: 20% down, 6.5%, 15 years; the bank checks your income.</p>
      <div class="list">${prop.listings(cityId).map((l) => `<div class="item"><div><b>${esc(l.name)}</b> · ${esc(CITIES[cityId].districts[l.district])}<small>${esc(l.blurb)} · ${money(l.price)}${l.rent ? ` · or rent ${money(l.rent)}/wk` : ''}</small></div>${l.owned ? '<span class="tag">owned</span>' : `<button data-action="buy" data-type="${l.type}" data-city="${cityId}">Buy ${money(l.price)}</button><button data-action="mortgage" data-type="${l.type}" data-city="${cityId}">Mortgage (${money(Math.round(l.price * 0.2))} down)</button>${l.rent ? `<button data-action="rent" data-type="${l.type}" data-city="${cityId}">Rent</button>` : ''}`}</div>`).join('')}</div>
      <div class="row">${back()}</div>`,
    on: (a, ds) => {
      let r;
      if (a === 'buy' || a === 'mortgage') { r = prop.buy(ds.type, ds.city, a === 'mortgage'); if (r.ok && confirm(`${r.msg}\n\nMove in now?`)) { prop.moveIn(r.p.id); ctx.homeChanged && ctx.homeChanged(); } }
      if (a === 'rent') { if (!confirm('Move into this rented place? Your current lease ends.')) return; r = prop.rentPlace(ds.type, ds.city); if (r.ok) ctx.homeChanged && ctx.homeChanged(); }
      if (a === 'movein') { r = prop.moveIn(ds.id); if (r.ok) ctx.homeChanged && ctx.homeChanged(); }
      if (a === 'rentout') r = prop.setRentedOut(ds.id, ds.on === '1');
      if (a === 'sell') { const p = prop.prop(ds.id); if (!confirm(`Sell your ${prop.PROPS[p.type].name.toLowerCase()} for about ${money(prop.valueOf(p))}?`)) return; r = prop.sell(ds.id); }
      if (r) { toast(r.msg, 4000); ctx.save && ctx.save(); openPhone('homes', ds.city || cityId); }
    },
  };
}
document.addEventListener('change', (e) => { if (e.target.id === 'hCity') openPhone('homes', e.target.value); });

export function openRealtor() { openPhone('homes'); }
export function openFurnitureShop() {
  const info = prop.homeInfo(game.state);
  openPanel(`<h2>Furniture & Studio Gear</h2><p class="muted">Delivered to your current home${info && info.owned ? ` (${esc(info.name)})` : ''}. Landlords won't let you remodel a rented place.</p>
    <div class="list">${prop.FURNITURE.map((f) => `<div class="item"><div><b>${esc(f.name)}</b>${f.needs ? ` <span class="tag">${{ l: 'large home+', xl: 'mansion+' }[f.needs]}</span>` : ''}<small>${esc(f.blurb || '')}</small></div>${prop.hasFurniture(f.id) ? '<span class="tag">owned</span>' : `<button data-action="f" data-id="${f.id}">${money(f.cost)}</button>`}</div>`).join('')}</div>
    <div class="row"><button class="ghost" data-action="close">Leave</button></div>`, (a, ds) => {
    if (a !== 'f') return; const r = prop.buyFurniture(ds.id); toast(r.msg, 3500); if (r.ok) { ctx.save && ctx.save(); ctx.homeChanged && ctx.homeChanged(); } openFurnitureShop();
  });
}
export function openHotel() {
  const s = game.state, price = { houston: 120, atlanta: 140, chicago: 180, detroit: 130, newyork: 260, losangeles: 220 }[s.cityId] || 150, suite = price * 6;
  openPanel(`<h2>Hotel</h2><p>Sleep here if you're away from home or just want to. Rooms are paid per night.</p>
    <div class="list"><div class="item"><div><b>Standard room</b><small>Sleep until 8 AM, full energy</small></div><button data-action="room" data-c="${price}">${money(price)}</button></div>
    <div class="item"><div><b>Penthouse suite</b><small>Full energy, room service, people post about seeing you</small></div><button data-action="room" data-c="${suite}" data-suite="1">${money(suite)}</button></div></div>
    <div class="row"><button class="ghost" data-action="close">Leave</button></div>`, (a, ds) => {
    if (a !== 'room') return;
    if (!spend(Number(ds.c), ds.suite ? 'Hotel suite' : 'Hotel room')) return toast(`That's ${money(Number(ds.c))}.`);
    if (ds.suite) { restore('hunger', 60); game.state.career.followers += 20; }
    closePanel(); ctx.sleepHere && ctx.sleepHere();
  });
}

// ---------------- businesses ----------------
function bizApp() {
  const s = game.state, mine = biz.ensureBiz(s);
  return {
    html: `<h2>🏪 Businesses</h2><p class="muted">Businesses earn or lose money every week. Managers cost more but run things better; marketing brings customers. Some perks: owning a recording studio makes studio sessions free in that city; owning a nightclub gets you VIP.</p>
      <h3>Yours</h3><div class="list">${mine.map((b) => `<div class="item col"><div><b>${esc(b.name)}</b> · ${esc(biz.BIZ[b.type].name)} · ${esc(CITIES[b.cityId].name)} · level ${b.level}<small>Last week ${b.lastWeek ? `${money(b.lastWeek.profit)} profit (${money(b.lastWeek.rev)} revenue)${b.lastWeek.note ? " · " + esc(b.lastWeek.note) : ""}` : 'not open a full week yet'} · total ${money(b.total)} · worth ${money(biz.valueOf(b))}</small></div>
        <div class="row tight"><select data-mgr="${b.id}">${Object.entries(biz.MANAGERS).map(([k, M]) => `<option value="${k}" ${b.manager === k ? 'selected' : ''}>${M.name}${M.weekly ? ` (${money(M.weekly)}/wk)` : ''}</option>`).join('')}</select>
        <select data-mkt="${b.id}">${[0, 250, 1000, 5000, 20000].map((m) => `<option value="${m}" ${b.marketing === m ? 'selected' : ''}>Marketing ${money(m)}/wk</option>`).join('')}</select>
        ${b.level < 3 ? `<button data-action="up" data-id="${b.id}">Upgrade ${money(biz.upgradeCost(b))}</button>` : ''}<button data-action="sellb" data-id="${b.id}">Sell</button></div></div>`).join('') || '<p class="muted">You don\'t own a business yet.</p>'}</div>
      <h3>Buy in ${esc(R_THEME().name)}</h3><div class="list">${Object.entries(biz.BIZ).map(([k, B]) => `<div class="item"><div><b>${esc(B.name)}</b><small>${esc(B.blurb)}</small></div><button data-action="buyb" data-type="${k}">${money(B.price)}</button></div>`).join('')}</div>
      <div class="row">${back()}</div>`,
    on: (a, ds) => {
      let r;
      if (a === 'buyb') { const name = prompt('Name your business:', '') ?? ''; r = biz.buy(ds.type, name); }
      if (a === 'up') r = biz.upgrade(ds.id);
      if (a === 'sellb') { if (!confirm('Sell this business?')) return; r = biz.sell(ds.id); }
      if (r) { toast(r.msg, 3500); ctx.save && ctx.save(); openPhone('biz'); }
    },
  };
}
document.addEventListener('change', (e) => {
  const m = e.target.dataset && e.target.dataset.mgr, k = e.target.dataset && e.target.dataset.mkt;
  if (m) { biz.setManager(m, e.target.value); toast('Manager updated.'); }
  if (k) { biz.setMarketing(k, Number(e.target.value)); toast('Marketing budget updated.'); }
});

// ---------------- travel ----------------
export const FLIGHTS = { // [hours, base fare]
  houston: { atlanta: [2, 220], chicago: [2.5, 260], detroit: [2.8, 270], newyork: [3.5, 340], losangeles: [3.5, 310] },
  atlanta: { chicago: [2, 230], detroit: [1.9, 220], newyork: [2.3, 250], losangeles: [4.5, 360] },
  chicago: { detroit: [1.2, 160], newyork: [2.2, 240], losangeles: [4.3, 350] },
  detroit: { newyork: [1.8, 210], losangeles: [4.8, 370] },
  newyork: { losangeles: [6, 420] },
};
export function flight(a, b) { const f = (FLIGHTS[a] && FLIGHTS[a][b]) || (FLIGHTS[b] && FLIGHTS[b][a]); return f ? { hours: f[0], fare: f[1] } : null; }
function travel() {
  const s = game.state, here = s.cityId;
  return {
    html: `<h2>✈️ Travel</h2><p>You're in <b>${esc(CITIES[here].name)}</b>. Each city has its own scene, artists, prices and homes. ${s.home.cityId && s.home.cityId !== here ? `Your home is in ${esc(CITIES[s.home.cityId].name)}; stay at a hotel here or buy a place.` : ''}</p>
      <div class="list">${Object.keys(CITIES).filter((c) => c !== here).map((c) => { const f = flight(here, c), first = f.fare * 4; return `<div class="item"><div><b>${esc(CITIES[c].name)}</b> · ${esc(CITIES[c].nickname || '')}<small>${esc(CITIES[c].scene || '')} · ${f.hours} h flight</small></div><button data-action="fly" data-c="${c}" data-fare="${f.fare}">Economy ${money(f.fare)}</button><button data-action="fly" data-c="${c}" data-fare="${first}" data-first="1">First class ${money(first)}</button></div>`; }).join('')}</div>
      <div class="row">${back()}</div>`,
    on: (a, ds) => {
      if (a !== 'fly') return;
      if (!spend(Number(ds.fare), `Flight to ${CITIES[ds.c].name}${ds.first ? ' (first class)' : ''}`)) return toast(`The ticket is ${money(Number(ds.fare))}.`);
      closePanel(); ctx.travel && ctx.travel(ds.c, flight(here, ds.c).hours, !!ds.first);
    },
  };
}

// ---------------- venue panels ----------------
export function openVenuePoint(kind) {
  const s = game.state, n = night.ensureNight(s), V = night.VENUES[n.venue] || {};
  if (kind === 'bar') {
    return openPanel(`<h2>Bar</h2><p class="muted">Vibe ${Math.round(n.vibe)}/100${playerAge() < 21 ? ' · under 21: soft drinks only' : ''}</p><div class="list">${night.DRINKS.map((d) => `<div class="item"><div><b>${esc(d.name)}</b>${d.social ? '<small>For the whole group</small>' : ''}</div><button data-action="d" data-id="${d.id}">${money(d.cost)}</button></div>`).join('')}</div><div class="row"><button class="ghost" data-action="close">Done</button></div>`,
      (a, ds) => { if (a === 'd') { const r = night.drink(ds.id); toast(r.msg); openVenuePoint('bar'); } });
  }
  if (kind === 'dj') {
    const songs = s.music.songs.filter((x) => x.releaseId);
    return openPanel(`<h2>DJ booth</h2><p>Ask the DJ to play one of your released songs. How the room reacts depends on the song and the vibe.</p><div class="list">${songs.map((x) => `<div class="item"><div><b>${esc(x.title)}</b></div><button data-action="play" data-id="${x.id}">Play it</button></div>`).join('') || '<p class="muted">Release a song first.</p>'}</div><div class="row"><button class="ghost" data-action="close">Never mind</button></div>`,
      (a, ds) => { if (a === 'play') { const r = night.requestSong(ds.id); closePanel(); toast(r.msg, 4500); ctx.save && ctx.save(); } });
  }
  if (kind === 'vip') {
    const v = night.vipAccess(), clubPerk = biz.hasPerk('club');
    if (v.ok || clubPerk) { closePanel(); return toast(v.free || clubPerk ? 'Security lifts the rope. You\'re in VIP.' : 'Your table is waiting.'); }
    return openPanel(`<h2>VIP</h2><p>${esc(v.why)}</p><div class="row"><button class="gold" data-action="vip">Get a table (${money(v.cost)})</button><button class="ghost" data-action="close">No thanks</button></div>`, (a) => { if (a === 'vip') { const r = night.buyVip(); closePanel(); toast(r.msg, 4000); } });
  }
  if (kind === 'rain') {
    return openPanel(`<h2>Make it rain</h2><p>Throw cash. It's a flex, people film it, and it costs real money.</p><div class="row">${[100, 500, 2000, 10000, 50000].map((m) => `<button data-action="rain" data-m="${m}">${money(m)}</button>`).join('')}</div><div class="row"><button class="ghost" data-action="close">Keep it</button></div>`,
      (a, ds) => { if (a === 'rain') { const r = night.makeItRain(Number(ds.m)); closePanel(); toast(r.msg, 4000); } });
  }
  if (kind === 'table') {
    return openPanel(`<h2>${esc(V.name || 'Restaurant')}</h2><div class="list"><div class="item"><div><b>Dinner</b><small>Fills you up</small></div><button data-action="eat" data-f="0">${money(35)}</button></div><div class="item"><div><b>Tasting menu</b><small>Fills you up, feels fancy</small></div><button data-action="eat" data-f="1">${money(85)}</button></div></div><div class="row"><button class="ghost" data-action="close">Not hungry</button></div>`,
      (a, ds) => { if (a === 'eat') { const r = night.eatOut(ds.f === '1'); closePanel(); toast(r.msg); } });
  }
}
const playerAge = () => cal.playerAge();

// ---------------- talking to artists at venues ----------------
export function startCelebTalk(o, onEnd) {
  const c = o.c; o.talking = true;
  const render = (line) => {
    const k = rel.contact('a' + c.artistId);
    openDialog(`<div class="who">${esc(c.name)}</div><div class="meta">${esc(c.tier)} · ${esc(c.genreName || '')}${k ? ` · friendship ${Math.round(k.friendship)}` : ' · doesn\'t know you'}</div><div class="say">${esc(line)}</div>
      <div class="opts">${night.celebOptions(c).map((op, i) => `<button data-opt="${op.id}">${i + 1}. ${esc(op.text)}</button>`).join('')}</div>`, (opt) => {
      const r = night.celebRespond(c, opt);
      if (r.end) { closeDialog(); o.talking = false; toast(r.text, 4000); onEnd && onEnd(); return; }
      render(r.text);
    });
  };
  render(night.celebGreeting(c));
}
