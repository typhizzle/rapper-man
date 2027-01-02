// Clout messages and comments: regular people DM you from day one; celebrity artists only once they know who you are.
// Who knows you grows with your tier: nobody while you're Unknown, 1–2 after a while in the Underground, more from there,
// and nearly everyone once you're a GOAT. Celebrities can show love or throw shade; either way it gets you looked at.
// You can reply to any message or comment, and they answer back.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex } from './calendar.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as rel from './relations.js';
import { FIRST_M, FIRST_F, LAST } from '../data/names.js';

const MAX_DMS = 90;
// How many of the named celebrity artists know you at each tier (Unknown … GOAT). Numbers below 1 are shares of all of them.
const KNOWN = [0, 2, 4, 8, 0.15, 0.4, 0.6, 0.8, 0.95];
const UNDERGROUND_WAIT = [21, 60];   // days in the Underground before the first, then the second, celebrity notices you

export function ensureInbox(s = game.state) {
  const so = s.social ||= { posts: [], next: 1, trends: [], trendWeek: -1, buzz: 0, rep: 0, feedSeen: 0, photos: 0 };
  so.dms ||= []; so.knownBy ||= []; so.dmNext ||= 1;
  return so;
}
export const unread = () => ensureInbox().dms.filter((m) => !m.read).length;

// ---------- who's writing ----------
function handle(r) {
  const g = r.chance(0.5), first = r.pick(g ? FIRST_M : FIRST_F), last = r.pick(LAST);
  const style = r.int(0, 5);
  const h = [`${first.toLowerCase()}${r.int(1, 99)}`, `${first.toLowerCase()}_${last.toLowerCase()}`, `its${first.toLowerCase()}`, `${first.toLowerCase()}.${last.toLowerCase().slice(0, 4)}`, `real${first.toLowerCase()}${r.int(1, 9)}`, `${last.toLowerCase()}${r.int(10, 999)}`][style];
  return { name: `${first} ${last}`, handle: '@' + h, gender: g ? 'male' : 'female' };
}
const FAN = {
  love: ['Your last song been on repeat all day 🔥', "Bro you're slept on. I'm telling everybody about you.", 'When you dropping again?? I need more', "Found you on a playlist and now I'm hooked", "That hook is stuck in my head I can't lie", 'Saw you at the show last week. Crazy energy!', 'You gonna be big. Remember I was here first 😤', 'Can you do a song about [my city]? We love you out here'],
  hate: ["You can't rap lol", 'Mid. Straight mid.', 'Who even listens to this?', 'Bro sounds like everybody else', 'Fell off before you even got on 💀', 'Delete your account'],
  ask: ['Can I get a shoutout? 🙏', 'Yo can you follow back?', 'Are you doing features? I got a song I need a verse on', 'I make beats. Can I send you some?', 'What mic do you use?', 'Any tips for starting out?', 'Can you rate my verse? I just posted it'],
  biz: ['We book artists at our venue. You doing shows?', 'I run a blog, want to do a quick interview?', 'Hey! We do promo pages, 50k followers. DM for rates', 'Our clothing brand wants to send you some pieces'],
  weird: ['hi', '??', 'you up?', 'Is this the real one?', 'My cousin says he went to school with you lol', 'I had a dream you dropped an album'],
};
const FAN_BACK = {
  love: ['For real?? You replied!! 😭', 'Appreciate you fr', 'Love that. Keep going!', 'No way, I\'m screenshotting this'],
  hate: ['Whatever bro', 'Still mid 🤷', 'Ok fair, that one was kinda hard', 'lol you mad'],
  ask: ['Bet, thank you!!', 'Appreciate it 🙏', 'Ok cool cool', 'I\'ll send it over'],
  biz: ['Great, let\'s talk soon.', 'Awesome. We\'ll be in touch.', 'Sounds good!'],
  weird: ['lol', 'ok 😂', 'wait it\'s really you', 'haha'],
};
const CELEB = {
  good: ['Been hearing your name a lot. Keep going 💯', 'That last one was hard. Respect.', 'Yo, I fw your sound. We should link sometime.', 'You got something. Don\'t let nobody tell you different.', 'Saw the numbers on your last drop. You moving!', 'Keep my name out your mouth unless it\'s love 😂 but for real, you cold.'],
  bad: ['Who is this and why do my fans keep tagging me', 'Lot of noise for somebody with no hits.', 'Stay in your lane.', 'You\'re not on my level, but I see you trying.', 'Funny how people get a little buzz and start acting brand new.'],
  shout: ['Shoutout {you} 🔥 go run that up', 'Y\'all sleeping on {you}', '{you} next up. Don\'t say I didn\'t tell you.'],
  shade: ['Some of these new rappers *cough* {you} *cough* need to slow down', 'Not everybody with a song is an artist. Just saying.', '{you} who?'],
};
const CELEB_BACK = { good: ['Real recognize real. Stay up.', 'Bet. Let\'s make something happen.', 'Appreciate that. Keep working.', '💯'], bad: ['Lol ok.', 'Whatever. Make a hit first.', 'We\'ll see.', 'Respect for responding I guess.'] };
const fill = (t, s) => t.replace('{you}', s.player.artistName).replace('[my city]', s.cityId === 'la' ? 'LA' : s.cityId === 'ny' ? 'New York' : s.cityId.charAt(0).toUpperCase() + s.cityId.slice(1));

export function addDm(s, m) {
  const so = ensureInbox(s); m.id = 'dm' + so.dmNext++; m.day = dayIndex(); m.read = false; m.thread = [{ me: false, text: m.text, day: m.day }];
  so.dms.push(m); if (so.dms.length > MAX_DMS) so.dms.splice(0, so.dms.length - MAX_DMS);
  return m;
}

// ---------- the daily mail ----------
function celebTarget(s) {
  const t = ind.playerTierIdx(), so = ensureInbox(s), all = P.NAMED_IDS().length;
  if (t >= 1) so.undergroundSince ??= dayIndex();
  if (t <= 0) return 0;
  if (t === 1) { const d = dayIndex() - so.undergroundSince; return d >= UNDERGROUND_WAIT[1] ? 2 : d >= UNDERGROUND_WAIT[0] ? 1 : 0; }
  const k = KNOWN[Math.min(t, KNOWN.length - 1)]; return k >= 1 ? k : Math.round(all * k);
}
export function dailyMail(day = dayIndex()) {
  const s = game.state; if (!s || !s.career) return [];
  const so = ensureInbox(s), r = new Rng(`${s.worldSeed}:mail:${day}`), out = [];
  // regular people: more as you grow, a few even when nobody knows you
  const f = s.career.followers || 0, n = Math.min(9, Math.floor(r.float(0, 1.2) + Math.log10(10 + f) * 0.9 + (s.music && s.music.songs.some((x) => x.stats) ? 0.6 : 0)));
  for (let i = 0; i < n; i++) {
    const kind = r.pick(f < 300 ? ['love', 'ask', 'weird', 'love', 'hate'] : ['love', 'love', 'ask', 'hate', 'biz', 'weird']);
    const who = handle(r); out.push(addDm(s, { from: { ...who, type: 'fan' }, kind, text: fill(r.pick(FAN[kind]), s) }));
  }
  // celebrities who know you now
  const target = celebTarget(s), beefIds = new Set((s.beef?.beefs || []).map((b) => b.targetId));
  const alive = P.NAMED_IDS().filter((id) => !ind.isDeadNow(id));
  let added = 0;
  while (so.knownBy.length < target && added < 3) {
    const pool = alive.filter((id) => !so.knownBy.includes(id)); if (!pool.length) break;
    // lower-tier stars notice you first; the biggest names come last
    pool.sort((a, b) => ind.tierIdxOf(a) - ind.tierIdxOf(b) + (r.next() - 0.5) * 3);
    const id = pool[0]; so.knownBy.push(id); added++;
    const bad = beefIds.has(id) || r.chance(0.3);
    const m = addDm(s, { from: { name: P.nameOf(id), handle: '@' + P.nameOf(id).toLowerCase().replace(/[^a-z0-9]+/g, ''), artistId: id, type: 'celeb', verified: true }, kind: bad ? 'bad' : 'good', text: fill(r.pick(CELEB[bad ? 'bad' : 'good']), s), first: true });
    out.push(m);
    // being noticed puts eyes on you
    so.buzz = Math.min(3, (so.buzz || 0) + (bad ? 0.35 : 0.5));
    s.career.followers += Math.round(40 + Math.sqrt(ind.mlOf(id)) * 0.4 * r.float(0.6, 1.4));
    bus.emit('toast', `✔ ${P.nameOf(id)} sent you a message on Clout`);
  }
  // celebrities who already know you write now and then, and sometimes post about you
  for (const id of so.knownBy) {
    if (ind.isDeadNow(id) || !r.chance(0.035)) continue;
    const k = rel.contactOfArtist ? rel.contactOfArtist(id) : null, bad = beefIds.has(id) || (k ? k.friendship < -5 : r.chance(0.25));
    out.push(addDm(s, { from: { name: P.nameOf(id), handle: '@' + P.nameOf(id).toLowerCase().replace(/[^a-z0-9]+/g, ''), artistId: id, type: 'celeb', verified: true }, kind: bad ? 'bad' : 'good', text: fill(r.pick(CELEB[bad ? 'bad' : 'good']), s) }));
    if (r.chance(0.3)) { so.mentions ||= []; so.mentions.push({ id: 'mn' + day + ':' + id, artistId: id, day, text: fill(r.pick(CELEB[bad ? 'shade' : 'shout']), s), likes: Math.round(ind.mlOf(id) * r.float(0.005, 0.02) + 100) }); if (so.mentions.length > 30) so.mentions.shift(); so.buzz = Math.min(3, (so.buzz || 0) + 0.3); }
    if (out.length > 14) break;
  }
  return out;
}
bus.on('newDay', ({ day }) => { if (game.state && game.state.career) dailyMail(day); });

// ---------- replying ----------
export function reply(dmId, text) {
  const s = game.state, so = ensureInbox(s), m = so.dms.find((x) => x.id === dmId);
  text = String(text || '').trim().slice(0, 280); if (!m) return { ok: false, msg: 'That message is gone.' }; if (!text) return { ok: false, msg: 'Write something first.' };
  m.read = true; m.thread.push({ me: true, text, day: dayIndex() });
  const r = new Rng(`${s.worldSeed}:dmr:${m.id}:${m.thread.length}`);
  const rude = /\b(trash|wack|mid|clown|bum|lame|shut up|stfu|f\*?u|hate)\b/i.test(text), kindish = /\b(thank|appreciate|love|respect|bless|bet|real|fr)\b/i.test(text);
  let back = '', extra = '';
  if (m.from.type === 'celeb') {
    const id = m.from.artistId, k = rel.meet({ artistId: id, name: m.from.name, gender: P.genderOf(id), personality: m.kind === 'bad' ? 'skeptical' : 'friendly', job: 'artist' });
    const d = rude ? -8 : kindish ? 6 : 3; rel.bump(k, { friendship: d, trust: d > 0 ? 2 : -3 });
    const tone = rude || (m.kind === 'bad' && !kindish) ? 'bad' : 'good';
    if (r.chance(0.85)) back = r.pick(CELEB_BACK[tone]);
    extra = d > 0 ? ` ${m.from.name} is in your contacts now.` : ` ${m.from.name} didn't like that.`;
    if (rude && r.chance(0.35)) { ind.news(`${s.player.artistName} and ${m.from.name} went back and forth in the DMs. Screenshots are everywhere.`, [id], 'beef'); so.buzz = Math.min(3, (so.buzz || 0) + 0.6); extra += ' Somebody leaked the screenshots.'; }
  } else {
    const tone = rude ? 'hate' : m.kind;
    if (r.chance(0.8)) back = r.pick(FAN_BACK[tone] || FAN_BACK.weird);
    if (m.kind === 'love' && !rude) s.career.fans += 1;
  }
  if (back) m.thread.push({ me: false, text: back, day: dayIndex() });
  return { ok: true, msg: back ? `${m.from.name}: "${back}"${extra}` : `Sent.${extra}`, m };
}
export function markRead(dmId) { const m = ensureInbox().dms.find((x) => x.id === dmId); if (m) m.read = true; }

// ---------- comments on your posts ----------
const COMMENT = { good: ['🔥🔥🔥', 'Yesss', 'This is hard', 'Facts', 'Drop the song already!!', 'W', 'Need this', 'Say less', 'Big moves 💯', 'We see you'], bad: ['L', 'Nobody asked', 'Ratio', '💀💀', 'Mid', 'Fell off', 'Cringe'], ask: ['When is the next show?', 'Where can I listen?', 'Collab with my fav pls', 'Come to my city!!'] };
const COMMENT_BACK = ['😂', 'lol facts', 'You replied!!', 'Appreciate it', 'ok ok', '🙏'];
export function makeComments(p, r) {
  const n = Math.min(8, Math.max(1, Math.round(Math.log10(1 + p.comments) * 2.4)));
  p.thread = [];
  for (let i = 0; i < n; i++) {
    const kind = p.backlash ? r.pick(['bad', 'bad', 'good']) : r.pick(['good', 'good', 'good', 'ask', 'bad']);
    p.thread.push({ id: `${p.id}c${i}`, from: handle(r), kind, text: r.pick(COMMENT[kind]), replies: [] });
  }
  // a celebrity who knows you may chime in
  const so = ensureInbox(); if (so.knownBy.length && r.chance(0.18)) { const id = r.pick(so.knownBy); if (!ind.isDeadNow(id)) p.thread.unshift({ id: `${p.id}cc`, from: { name: P.nameOf(id), handle: '@' + P.nameOf(id).toLowerCase().replace(/[^a-z0-9]+/g, ''), artistId: id, verified: true }, kind: 'celeb', text: r.pick(['🔥', 'Go crazy', 'Ain\'t no way 😂', 'Hard', '👀']), replies: [] }); }
}
export function replyComment(postId, commentId, text) {
  const so = ensureInbox(), p = so.posts.find((x) => x.id === postId); text = String(text || '').trim().slice(0, 200);
  if (!p || !p.thread) return { ok: false, msg: 'That post is gone.' }; if (!text) return { ok: false, msg: 'Write something first.' };
  const c = p.thread.find((x) => x.id === commentId); if (!c) return { ok: false, msg: 'That comment is gone.' };
  const r = new Rng(`${game.state.worldSeed}:cr:${commentId}:${c.replies.length}`);
  c.replies.push({ me: true, text });
  if (r.chance(0.6)) c.replies.push({ me: false, text: r.pick(COMMENT_BACK) });
  return { ok: true, msg: 'Replied.' };
}
