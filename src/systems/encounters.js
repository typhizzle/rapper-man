// Street moments: people who walk up to you while you're out. Each one only happens where and when it
// makes sense, never while you're working, wanted, driving or in the intro, and at most two a day.
import { game } from '../core/state.js';
import { transact, money } from './economy.js';
import * as cal from './calendar.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as bat from './battles.js';
import * as music from './music.js';
import { producerRoster, weeklyBeats } from '../music/producers.js';
import { beatPlayer } from '../music/beats.js';
import { celebCitizen } from './nightlife.js';
import { citizen, PER_DISTRICT } from '../npc/citizens.js';
import { ensureSocialMedia } from './socialmedia.js';
import * as rv from './rival.js';
import { bus } from '../core/events.js';
import { openDialog, closeDialog, dialogOpen, esc } from '../ui/panels.js';
import { log } from './journal.js';

let ctx = null, active = null, check = 0;
export function initEncounters(c) { ctx = c; }
const E = () => (game.state.fun.enc ||= { day: -1, n: 0, last: -9999, kinds: {} });
const hr = () => cal.hour(cal.totalMinutes());
const out = () => game.state.music.songs.filter((x) => x.releaseId);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const person = () => citizen(game.state.cityId, Math.floor(Math.random() * PER_DISTRICT * 3));
const since = (k) => cal.dayIndex() - (E().kinds[k] ?? -99);
const MUSIC_SPOTS = ['hood', 'entertainment', 'industrial'];

function say(ped, who, meta, line, opts, onPick) {
  openDialog(`<div class="who">${esc(who)}</div><div class="meta">${esc(meta)}</div><div class="say">“${esc(line)}”</div><div class="opts">${opts.map(([k, t], i) => `<button data-opt="${k}">${i + 1}. ${esc(t)}</button>`).join('')}</div>`, onPick);
}
function end(msg) { closeDialog(); if (active && active.ped) active.ped.leave(); active = null; ctx.stopTalk(); if (msg) ctx.toast(msg, 4500); ctx.save(); }

export const MOMENTS = {
  rival: {
    when: () => { const r = game.state.rival; return !!r && !r.met && !r.gone && out().length > 0; }, chance: 1,
    who: () => celebCitizen(game.state.rival.id),
    meet(ped) {
      const s = game.state, r = s.rival, done = (m) => { rv.meetRival(); end(m + ' Keep an eye on them in the Rival app on your phone.'); ctx.met(r); };
      say(ped, r.name, 'Rapper · just starting out, like you', `You're ${s.player.artistName}? I heard your song. I just started too. Only one of us is making it out of here.`,
        [['trash', 'It won\'t be you.'], ['respect', 'Respect. May the best one win.'], ['who', 'Who are you again?']], (o) => {
          if (o === 'respect') { rv.addHeat(-25); return done(`${r.name} nodded.`); }
          rv.addHeat(o === 'trash' ? 20 : 12); done(o === 'trash' ? `${r.name} laughed in your face.` : `${r.name} did not like that.`);
        });
    },
  },
  fan: {
    when: () => game.state.career.fans >= 100 && since('fan') >= 2 && hr() > 8 && hr() < 23, chance: 0.22, who: person,
    meet(ped, c) {
      const s = game.state, x = out().slice(-1)[0];
      say(ped, c.name, 'Fan', x ? `Oh my god, ${s.player.artistName}! I've had "${x.title}" on all week. Can I get a picture?` : `Oh my god, ${s.player.artistName}! Can I get a picture?`,
        [['pic', 'Of course, come here.'], ['shout', 'Yeah, and I\'ll post it too.'], ['no', 'Not right now.']], (o) => {
          if (o === 'no') { s.career.reputation = Math.max(-100, (s.career.reputation || 0) - 1); return end('They looked disappointed.'); }
          const f = Math.max(2, Math.round(s.career.fans * (o === 'shout' ? 0.004 : 0.002))); s.career.fans += f; s.career.followers += f * 2;
          if (o === 'shout') { const so = ensureSocialMedia(s); so.buzz = Math.min(3, (so.buzz || 0) + 0.15); }
          ctx.flash(); log('🤳', 'A fan stopped you for a picture.'); end(`📸 Their friends all saw it. +${fmt(f)} fans`);
        });
    },
  },
  battle: {
    when: (d) => out().length > 0 && MUSIC_SPOTS.includes(d) && hr() >= 12 && hr() < 23 && since('battle') >= 4 && game.state.finances.cash >= bet() && bat.ensureBattles().lastDay !== cal.dayIndex(), chance: 0.14,
    who: () => { const r = rv.rival(), ids = bat.opponents('open').filter((id) => !r || id !== r.id); return ids.length ? celebCitizen(ids[Math.floor(Math.random() * ids.length)]) : null; },
    meet(ped, c) {
      const b = bet();
      say(ped, c.name, `Rapper · ${P.tierName(ind.tierIdxOf(c.artistId))}`, `You rap, right? Prove it. One round, right here. ${money(b)} says I eat you up.`,
        [['go', `Bet ${money(b)}. Let's go.`], ['no', 'Not today.']], (o) => {
          if (o !== 'go') return end(`"${['That\'s what I thought.', 'Scared money don\'t make money.'][Math.floor(Math.random() * 2)]}"`);
          bat.setStreetBet(b); end(); ctx.streetBattle(c.artistId);
        });
    },
  },
  producer: {
    when: (d) => MUSIC_SPOTS.includes(d) && since('producer') >= 5 && hr() > 9 && hr() < 24 && !!offer(), chance: 0.14,
    who: () => { const c = person(), o = offer(); return { ...c, name: o.p.name, firstName: o.p.name, offer: o }; },
    meet(ped, c) {
      const { b, price, full } = c.offer, ask = (line) => say(ped, c.name, 'Producer', line,
        [['hear', beatPlayer.playing ? 'Stop the beat' : 'Let me hear it'], ['buy', `Buy it for ${money(price)}`], ['no', 'I\'m good.']], (o) => {
          if (o === 'hear') { if (beatPlayer.playing) beatPlayer.stop(); else beatPlayer.play(b); return ask(`It's called "${b.name}", ${b.bpm} BPM. Normally ${money(full)}.`); }
          beatPlayer.stop(); if (o !== 'buy') return end(`"Your loss. That beat's going to somebody."`);
          const r = music.buyBeat({ ...b, price }); if (r.ok) log('🎹', `You bought a beat off ${c.name} on the street.`); end(r.ok ? `"${b.name}" is yours. Find it in Music, Beats.` : r.msg);
        });
      ask(`Hey, you make music? I got a beat on me right now. ${money(price)}, today only.`);
    },
  },
  robbery: {
    when: (d) => ['hood', 'industrial'].includes(d) && (hr() >= 21 || hr() < 4) && game.state.finances.cash >= 300 && cal.dayIndex() >= 4 && since('robbery') >= 7, chance: 0.1,
    run() { ctx.rob(); log('🔫', 'Somebody tried to rob you.'); },
  },
};
const bet = () => [50, 100, 300, 800, 2000, 5000, 10000, 20000, 50000][ind.playerTierIdx()] || 50;
// A local producer's beat of the week at 40% off, if you can afford it.
function offer() {
  const s = game.state, week = cal.weekIndex(), ps = producerRoster(s.cityId).filter((p) => p.tier === 'local' && !p.rapper); if (!ps.length) return null;
  const p = ps[week % ps.length], b = weeklyBeats(p, week).find((q) => q.genre === s.player.genre) || weeklyBeats(p, week)[0], price = Math.max(10, Math.round(b.price * 0.6 / 5) * 5);
  if (s.finances.cash < price + 50 || (s.music.beats || []).some((q) => q.id === b.id)) return null;
  return { p, b, price, full: b.price };
}
export function start(kind) {
  const M = MOMENTS[kind]; if (!M || active) return false;
  const e = E(); if (M.run) { M.run(); } else {
    const c = M.who(); if (!c) return false;
    const ped = ctx.walkUp(c, { onMeet: (p) => {
      if (!ctx.free()) { p.leave(); active = null; return; }
      active = { ped: p, met: true, kind }; ctx.startTalk(p); M.meet(p, c);
    }, onGone: () => { active = null; } });
    if (!ped) return false; active = { ped, met: false, kind };
  }
  e.kinds[kind] = cal.dayIndex(); e.last = cal.totalMinutes(); if (kind !== 'rival') { if (e.day !== cal.dayIndex()) { e.day = cal.dayIndex(); e.n = 0; } e.n++; }
  return true;
}
export const activeMoment = () => active;
export function reset() { active = null; check = 0; }
// Called each frame. free: outside, on foot, nothing else happening.
export function updateEncounters(dt, free, district) {
  if (active && active.met && !dialogOpen()) { active.ped.leave(); active = null; beatPlayer.stop(); }   // you walked off or closed it
  if (!free) return; check += dt; if (check < 15) return; check = 0;
  const e = E(), now = cal.totalMinutes(); if (active) return;
  if (MOMENTS.rival.when() && now - e.last > 30) return void start('rival');
  if (now - e.last < 180 || (e.day === cal.dayIndex() && e.n >= 2)) return;
  for (const k of ['robbery', 'battle', 'fan', 'producer']) { const M = MOMENTS[k]; if (M.when(district) && Math.random() < M.chance) return void start(k); }
}
