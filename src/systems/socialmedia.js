// "Clout": the in-game social network. Post text and pictures (real snapshots of the game),
// announce releases, jump on weekly trends, reply to artists, start controversy, call people out.
// Posts reach a share of your followers and can go viral or backfire. Buzz from posts lifts your
// songs' streams for a few days; controversy moves your public image (reputation) up or down.
// Artists post too: releases, beef, flexes, trend posts, generated from what's actually happening.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, weekIndex } from './calendar.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as rel from './relations.js';
import { u01 } from '../industry/hash.js';
import { makeComments, ensureInbox } from './inbox.js';

export const KINDS = {
  text:     { name: 'Post',               reach: 1 },
  photo:    { name: 'Photo',              reach: 1.35 },
  announce: { name: 'Release announcement', reach: 1.6 },
  trend:    { name: 'Trend post',         reach: 1.5 },
  hottake:  { name: 'Hot take',           reach: 1.9, risky: 0.45 },
  callout:  { name: 'Call someone out',   reach: 2.1, risky: 0.3 },
  reply:    { name: 'Reply',              reach: 0.6 },
};
const HOTTAKES = ['Most of the top 10 can\'t rap. I said what I said.', 'Streaming numbers are fake and everybody knows it.', 'Old heads need to let the new generation breathe.', 'Nobody in this city is fresher than me.', 'Features are overrated. Do it yourself.', 'Award shows are rigged.'];
const TREND_POOL = ['#FreestyleFriday', '#16BarChallenge', '#StudioFlex', '#ThrowbackThursday', '#NewMusicFriday', '#DanceChallenge', '#RateMyDrip', '#BeatSwitchUp', '#HometownLove', '#WhoIsTheGOAT', '#PinkyPromise', '#LateNightSession'];

export function ensureSocialMedia(s = game.state) {
  s.social ||= { posts: [], next: 1, trends: [], trendWeek: -1, buzz: 0, rep: 0, feedSeen: 0, photos: 0 };
  s.career.reputation ??= 0;
  return s.social;
}
export function trends() { const s = game.state, sm = ensureSocialMedia(s), w = weekIndex(); if (sm.trendWeek !== w) { const r = new Rng(`${s.worldSeed}:trends:${w}`); const pool = TREND_POOL.slice(); sm.trends = []; while (sm.trends.length < 3) sm.trends.push(pool.splice(Math.floor(r.next() * pool.length), 1)[0]); sm.trendWeek = w; } return sm.trends; }
export const hotTakes = () => HOTTAKES;
const postsToday = () => ensureSocialMedia().posts.filter((p) => p.day === dayIndex()).length;

// Make a post. opts: { kind, text, photo (dataURL), releaseId, targetId, trend, replyTo }
export function post(opts) {
  const s = game.state, sm = ensureSocialMedia(s), K = KINDS[opts.kind]; if (!K) return { ok: false, msg: '?' };
  const text = String(opts.text || '').trim().slice(0, 280);
  if (!text && !opts.photo) return { ok: false, msg: 'Write something first.' };
  const n = postsToday(); if (n >= 20) return { ok: false, msg: 'You\'ve posted 20 times today. Your followers need a break until tomorrow.' };
  const r = new Rng(`${s.worldSeed}:post:${sm.next}`), c = s.career, followers = Math.max(30, c.followers);
  const spam = n >= 8 ? 0.35 : n >= 4 ? 0.6 : 1, trendHit = opts.kind === 'trend' && trends().includes(opts.trend) ? 1.4 : 1;
  const quality = Math.min(1.6, 0.6 + text.length / 220 + (opts.photo ? 0.3 : 0));
  let reach = followers * 0.12 * K.reach * spam * trendHit * quality * r.float(0.6, 1.4) + 40;
  let viral = false, backlash = false;
  if (r.chance(0.025 + (K.risky ? 0.05 : 0) + (trendHit > 1 ? 0.03 : 0))) { viral = true; reach *= r.float(8, 40); }
  if (K.risky && r.chance(K.risky)) backlash = true;
  const likes = Math.round(reach * r.float(0.05, 0.14) * (backlash ? 0.6 : 1)), comments = Math.round(likes * r.float(0.04, backlash ? 0.6 : 0.12)), shares = Math.round(likes * r.float(0.01, 0.06) * (viral ? 3 : 1));
  let gained = Math.round(reach * (backlash ? -0.002 : 0.004 + (viral ? 0.01 : 0)));
  c.followers = Math.max(0, c.followers + gained); c.fans = Math.max(0, c.fans + gained * 0.25);
  sm.buzz = Math.min(3, sm.buzz + Math.log10(1 + reach / Math.max(200, followers)) * 0.6 + (viral ? 0.8 : 0));
  let repD = backlash ? -r.float(3, 9) : opts.kind === 'hottake' || opts.kind === 'callout' ? r.float(0, 2) : r.float(0, 0.6);
  c.reputation = Math.max(-100, Math.min(100, (c.reputation || 0) + repD));
  const p = { id: 'po' + sm.next++, day: dayIndex(), kind: opts.kind, text, photo: opts.photo || null, likes, comments, shares, reach: Math.round(reach), viral, backlash, gained, targetId: opts.targetId ?? null, releaseId: opts.releaseId || null, replyTo: opts.replyTo || null };
  if (p.photo) { sm.photos++; for (const q of sm.posts.filter((x) => x.photo).slice(0, -8)) q.photo = null; }   // keep the last 8 pictures in the save
  if (opts.kind !== 'reply') makeComments(p, r);
  sm.posts.push(p); if (sm.posts.length > 120) sm.posts.shift();
  // Calling an artist out: they notice if they're not far above you; it can start beef.
  let extra = '';
  if (opts.kind === 'callout' && opts.targetId != null) {
    const gap = ind.tierIdxOf(opts.targetId) - ind.playerTierIdx(), name = P.nameOf(opts.targetId);
    const k = rel.meet({ artistId: opts.targetId, name, gender: P.genderOf(opts.targetId), personality: 'skeptical', job: 'artist' }); rel.bump(k, { friendship: -12, trust: -10 });
    if (gap <= 1) { ind.addBoost(opts.targetId, 0.3, 4); extra = r.chance(0.6) ? ` ${name} responded: "Who?"` : ` ${name} fired back in the replies. This could turn into beef.`; ind.news(`${s.player.artistName} called out ${name} online.`, [opts.targetId], 'beef'); }
    else extra = ` ${name} didn't respond. They're way bigger than you.`;
  }
  if (opts.kind === 'reply' && opts.replyTo && opts.targetId != null) {
    const gap = ind.tierIdxOf(opts.targetId) - ind.playerTierIdx();
    if (r.chance(gap <= 0 ? 0.5 : gap === 1 ? 0.25 : gap === 2 ? 0.08 : 0.01)) { const k = rel.meet({ artistId: opts.targetId, name: P.nameOf(opts.targetId), gender: P.genderOf(opts.targetId), personality: 'friendly', job: 'artist' }); rel.bump(k, { friendship: 3 }); extra = ` ${P.nameOf(opts.targetId)} liked your reply!`; c.followers += 20 + reach * 0.01; }
  }
  if (viral) bus.emit('toast', 'Your post is going viral!');
  const msg = backlash ? `That one backfired. People are dragging you in the comments (${fmt(gained)} followers).` : `${fmt(likes)} likes, ${fmt(comments)} comments${viral ? ', going VIRAL' : ''}. ${gained >= 0 ? '+' : ''}${fmt(gained)} followers.`;
  return { ok: true, msg: msg + extra, p };
}
const fmt = (n) => Math.round(n).toLocaleString('en-US');
// Buzz from posting lifts daily streams a little (music.js reads this) and fades.
export const buzzMult = () => 1 + Math.min(0.6, (game.state.social?.buzz || 0) * 0.2);

// ---------- feed: artists posting ----------
const NPC_T = {
  flex: ['New whip, who dis', 'Studio till sunrise again', 'Mama I made it', 'Booked and busy', 'Another plaque for the wall', 'Private jet mood'],
  tease: ['Album done. You not ready.', 'Snippet tonight?', 'Shot the video today 🎬', 'Something big coming Friday'],
  deep: ['Remember why you started.', 'Grateful for every single fan.', 'Rest in peace to the legends.', 'Protect your peace.'],
};
export function feed(limit = 30) {
  const s = game.state, sm = ensureSocialMedia(s), w = weekIndex(), d = dayIndex(), out = [];
  const news = s.industry?.news || [];
  for (const n of news.slice(-40)) {
    if (!n.ids || !n.ids.length) continue; const id = n.ids[0];
    const text = n.kind === 'release' ? `OUT NOW: ${n.text.replace(/^.*released the /, 'the ').replace(/\.$/, '')} 🔥` : n.kind === 'beef' ? n.text : n.kind === 'collab' ? `${n.text} Link in bio.` : n.text;
    out.push({ id: `n${n.w}:${n.text.length}:${id}`, artistId: id, name: P.nameOf(id), text, likes: Math.round(ind.mlOf(id) * 0.02 + 50), day: n.d ?? w * 7 });
  }
  // Followed artists and big names post day to day.
  const pool = [...(s.industry?.followed || []), ...P.NAMED_IDS().filter((_, i) => i % 3 === d % 3)].slice(0, 30);
  for (const id of pool) {
    if (ind.isDeadNow(id)) continue;
    if (u01(s.worldSeed, id, 300, d) > 0.35) continue;
    const cat = ['flex', 'tease', 'deep'][Math.floor(u01(s.worldSeed, id, 301, d) * 3)], arr = NPC_T[cat];
    const tr = trends(), useTrend = u01(s.worldSeed, id, 303, d) < 0.25;
    out.push({ id: `d${d}:${id}`, artistId: id, name: P.nameOf(id), text: arr[Math.floor(u01(s.worldSeed, id, 302, d) * arr.length)] + (useTrend ? ' ' + tr[d % tr.length] : ''), likes: Math.round(ind.mlOf(id) * u01(s.worldSeed, id, 304, d) * 0.03 + 20), day: d });
  }
  for (const m of (ensureInbox(s).mentions || []).slice(-10)) if (!ind.isDeadNow(m.artistId)) out.push({ id: m.id, artistId: m.artistId, name: P.nameOf(m.artistId), text: m.text, likes: m.likes, day: m.day, aboutYou: true });
  for (const p of sm.posts.slice(-15)) out.push({ id: p.id, mine: true, name: s.player.artistName, text: p.text, photo: p.photo, likes: p.likes, day: p.day, viral: p.viral, backlash: p.backlash });
  return out.sort((a, b) => b.day - a.day).slice(0, limit);
}
bus.on('newDay', () => { const s = game.state; if (s && s.social) s.social.buzz *= 0.82; });
