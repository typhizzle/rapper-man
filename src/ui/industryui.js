// The Industry screen: your world rank and Rapper Level, worldwide rankings (top 300,000 + your
// exact place among all 12.56M), charts, news, artist profiles, search, inbox (label offers,
// negotiation, feature requests), agents, your contract and your own label.
import { bus } from '../core/events.js';
import { game } from '../core/state.js';
import { openPanel, esc } from './panels.js';
import { money } from '../systems/economy.js';
import { weekIndex, formatDate, weekLabel } from '../systems/calendar.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as deals from '../systems/deals.js';
import * as agents from '../systems/agents.js';
import * as lvl from '../systems/level.js';
import * as beef from '../systems/beef.js';
import { GENRES } from '../data/options.js';
import * as npc from '../industry/npclife.js';
import * as awards from '../systems/awards.js';
import { producesBeats } from '../music/producers.js';
import { CITIES } from '../data/cities.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
const short = (n) => { n = Math.round(n || 0); const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : a >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : n.toLocaleString('en-US'); };
const gname = (g) => P.GENRE_NAMES[g] || g;
const PAGE = 50;
const TABS = [['me', 'You'], ['rank', 'Rankings'], ['charts', 'Charts'], ['news', 'News'], ['inbox', 'Inbox'], ['biz', 'Business'], ['search', 'Search']];
const BOARDS = [
  ['world', 'World — all artists'], ['rappers', 'Rappers'], ['listeners', 'Monthly listeners'], ['streams', 'Total streams'], ['followers', 'Followers'],
  ['wealth', 'Wealth'], ['rising', 'Fastest rising'], ['level', 'Highest rated (Rapper Level)'], ['goat_rap', 'Greatest rappers ever'], ['goat', 'Greatest artists ever'],
  ...GENRES.map(([k, n]) => [`genre:${k}`, `Genre — ${n}`]),
  ...['pop_music', 'rnb', 'country', 'rock', 'electronic', 'gospel', 'kpop'].map((k) => [`genre:${k}`, `Genre — ${gname(k)}`]),
];
let ui = { view: 'me', board: 'world', page: 0, chart: 'global', artist: null, back: 'rank', q: '', results: null, deep: null, deepPct: 0, msg: '', offerId: null };
let onClose = null;

export function openIndustry(ctx = {}) {
  bus.emit('uiOpened', 'industry');
  onClose = ctx.onClose || null;
  ind.ensureIndustry(); deals.ensureDeals(); lvl.ensureLevel();
  if (!ind.scanResult() && !ind.scanBusy()) ind.requestScan();
  render();
  watchScan();
}
export function openArtist(id) { openIndustry(); go('artist', { artist: id, back: 'rank' }); }
function watchScan() {
  if (!ind.scanBusy()) return;
  const t = setInterval(() => {
    if (!$('ind')) return clearInterval(t);
    const p = $('indScan'); if (p) p.textContent = `Counting all ${fmt(P.TOTAL_ARTISTS)} artists… ${Math.round(ind.scanProgress() * 100)}%`;
    if (!ind.scanBusy()) { clearInterval(t); render(); }
  }, 400);
}
function go(view, extra = {}) { Object.assign(ui, extra, { view }); if (ui.deep && view !== 'search') { ui.deep.cancel(); ui.deep = null; } render(); }
function render() {
  const body = (VIEWS[ui.view] || VIEWS.me)();
  openPanel(shell(body), onAction, () => { if (ui.deep) { ui.deep.cancel(); ui.deep = null; } onClose && onClose(); }, { wide: true });
  bind();
}
function shell(body) {
  const s = game.state, unread = s.inbox.filter((m) => !m.read && !m.done).length + s.offers.length;
  const active = ui.view === 'artist' ? ui.back : ui.view;
  return `<div class="studio" id="ind">
    <div class="st-head"><div><h2>Industry</h2><small>${formatDate()} · ${money(s.finances.cash)} · ${esc(ind.playerTierName())} · Level ${lvl.level()}</small></div><button class="ghost" data-action="close">Close</button></div>
    <div class="st-tabs">${TABS.map(([k, n]) => `<button data-action="tab" data-v="${k}" class="${active === k ? 'on' : ''}">${n}${k === 'inbox' && unread ? ` <span class="chip gold">${unread}</span>` : ''}</button>`).join('')}</div>
    ${ui.msg ? `<p class="st-busy">${esc(ui.msg)}</p>` : ''}
    ${ind.scanBusy() ? `<p class="hint" id="indScan">Counting all ${fmt(P.TOTAL_ARTISTS)} artists… ${Math.round(ind.scanProgress() * 100)}%</p>` : ''}
    <div class="st-body">${body}</div></div>`;
}
function flash(m) { ui.msg = m; render(); setTimeout(() => { if (ui.msg === m) ui.msg = ''; }, 4000); }

// Simple generated portrait: colour + initials, stable per artist.
function avatar(id, size = 44) {
  const name = id < 0 ? game.state.player.artistName : P.nameOf(id);
  const h = id < 0 ? 42 : (id * 47) % 360, h2 = (h + 50) % 360;
  const ini = name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  return `<svg class="ava" width="${size}" height="${size}" viewBox="0 0 40 40"><defs><linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h} 70% 45%)"/><stop offset="1" stop-color="hsl(${h2} 70% 25%)"/></linearGradient></defs><rect width="40" height="40" rx="20" fill="url(#g${id})"/><text x="20" y="25" text-anchor="middle" font-size="14" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">${esc(ini)}</text></svg>`;
}
const artistLink = (id, name = P.nameOf(id)) => (id == null || id < 0 ? `<b>${esc(name)}</b>` : `<a href="#" class="alink" data-action="artist" data-id="${id}">${esc(name)}</a>`);
function genresOf(id) { const W = ind.world(); return [P.genreOf(W, id), ...P.secondaryGenres(W, id)].map(gname).join(' / '); }

const VIEWS = {
  me() {
    const s = game.state, c = s.career, r = ind.playerRanks(), pg = lvl.progress(), hist = s.industry.me.slice(-26);
    const rankTxt = r.world ? `#${fmt(r.world)}${r.worldExact ? '' : ' (approx.)'}` : '—';
    const spark = hist.length > 1 ? sparkline(hist.map((h) => -Math.log10(h.world || P.TOTAL_ARTISTS))) : '';
    const years = (game.state.career.daysActive != null ? c.daysActive : (weekIndex() * 7)) / 365;
    const g2 = s.player.genre2;
    return `
      <div class="grid2">
        <div class="statcard big"><small>World rank (all ${fmt(P.TOTAL_ARTISTS)} artists)</small><b>${rankTxt}</b>
          <small>${r.counting ? 'Counting…' : r.outside ? `${fmt(r.outside)} places outside the top 300,000 leaderboard` : 'On the top 300,000 leaderboard'}</small></div>
        <div class="statcard big"><small>Rapper Level</small><b>${pg.level}</b><div class="bar"><i style="width:${Math.round(pg.pct * 100)}%"></i></div>
          <small>${pg.level >= 100 ? 'Max level' : `${pg.toNext.toFixed(1)} XP to level ${pg.level + 1}`} · career tier ${esc(r.tier)}</small></div>
      </div>
      <div class="grid2">
        <div class="statcard"><small>Rapper rank</small><b>${r.rapper ? '#' + fmt(r.rapper) : '—'}</b><small>of ${fmt(P.RAP_COUNT + 1)} rappers</small></div>
        <div class="statcard"><small>${esc(gname(s.player.genre))} rank</small><b>${r.genre ? '#' + fmt(r.genre) : '—'}</b><small>${r.genreTotal ? `of ${fmt(r.genreTotal)}` : ''}</small></div>
        <div class="statcard"><small>Monthly listeners</small><b>${short(c.monthlyListeners)}</b><small>${short(c.fans)} fans · ${short(c.followers)} followers</small></div>
        <div class="statcard"><small>Total streams</small><b>${short(c.totalStreams)}</b><small>${s.music.releases.length} releases</small></div>
      </div>
      ${spark ? `<h3>World rank, last ${hist.length} weeks</h3>${spark}<p class="muted">Best: #${fmt(Math.min(...s.industry.me.map((h) => h.world || Infinity)))}</p>` : '<p class="hint">Your rank history fills in week by week.</p>'}
      <h3>Genres</h3>
      <p>Main genre: <b>${esc(gname(s.player.genre))}</b>${g2 ? ` · Second genre: <b>${esc(gname(g2))}</b>` : ''}</p>
      ${g2 ? '' : years >= 5 ? `<label>Add a second genre <select id="iG2">${GENRES.filter(([k]) => k !== s.player.genre).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label> <button data-action="setg2">Add</button>`
        : `<p class="muted">You can add a second genre after 5 years in the game (${Math.max(0, 5 - years).toFixed(1)} years to go).</p>`}
      <h3>How Rapper Level works</h3>
      <p class="hint">Every release earns XP, more when it performs well. Certifications, features, concerts, music videos and events add more. A higher level helps your songs reach more listeners. Only GOATs are rated 96+, and only you can reach 100.</p>
      ${c.xpLog && c.xpLog.length ? `<div class="list">${c.xpLog.slice(-6).reverse().map((l) => `<div class="item"><div>${esc(l.why)}</div><b>+${l.xp} XP</b></div>`).join('')}</div>` : ''}`;
  },
  rank() {
    const lb = ind.leaderboard(ui.board), me = ind.playerPlace(ui.board);
    const sel = `<label>Leaderboard <select id="iBoard">${BOARDS.map(([k, n]) => `<option value="${k}" ${k === ui.board ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
    if (!lb) return `${sel}<p class="hint">The rankings are being counted. They'll appear in a moment.</p>`;
    const total = Math.min(lb.ids.length, P.VISIBLE), pages = Math.max(1, Math.ceil(total / PAGE));
    ui.page = Math.max(0, Math.min(pages - 1, ui.page));
    const from = ui.page * PAGE, to = Math.min(total, from + PAGE), W = ind.world(), w = ind.week();
    const isMetric = !!lb.values, metricName = { listeners: 'listeners', streams: 'streams', wealth: 'net worth', followers: 'followers', rising: 'momentum', level: 'level', goat: 'greatness', goat_rap: 'greatness' }[ui.board];
    let rows = '';
    for (let k = from; k < to; k++) {
      const id = lb.ids[k];
      if (me && me === k + 1) rows += meRow(me);
      const pr = quick(id, W, w, lb, k);
      rows += `<div class="item rankrow"><div class="rk">#${fmt(k + 1)}</div>${avatar(id, 36)}<div class="grow">${artistLink(id)}${pr.dead ? ' <span class="chip dim">deceased</span>' : ''}<small>${esc(pr.tier)} · L${pr.level} · ${esc(gname(pr.genre))}</small></div>
        <div class="rv">${isMetric ? `<b>${ui.board === 'wealth' ? money(lb.values[k]) : ui.board === 'level' ? Math.floor(lb.values[k]) : ui.board === 'rising' ? '+' + lb.values[k].toFixed(1) : ['goat', 'goat_rap'].includes(ui.board) ? lb.values[k].toFixed(1) : short(lb.values[k])}</b><small>${metricName}</small>` : `<b>${short(pr.ml)}</b><small>listeners</small>`}</div></div>`;
    }
    const myLine = me ? (me > total ? `You're #${fmt(me)} here (${fmt(me - total)} outside the top ${fmt(total)}).` : `You're #${fmt(me)} on this board.`) : ui.board === 'world' ? `Your world rank: #${fmt(ind.playerRanks().world)}.` : '';
    return `${sel}
      <p class="hint">${lb.note ? esc(lb.note) + ' ' : ''}${esc(myLine)}</p>
      <div class="row">${me && me <= total ? '<button data-action="findme">Find me</button>' : ''}<label>Jump to rank <input id="iJump" type="number" min="1" max="${total}" style="width:110px"></label><button data-action="jump">Go</button></div>
      <div class="list">${rows}</div>
      <div class="row pager"><button data-action="page" data-d="-10" ${ui.page < 10 ? 'disabled' : ''}>«</button><button data-action="page" data-d="-1" ${ui.page === 0 ? 'disabled' : ''}>‹ Prev</button><span>Page ${fmt(ui.page + 1)} of ${fmt(pages)}</span><button data-action="page" data-d="1" ${ui.page >= pages - 1 ? 'disabled' : ''}>Next ›</button><button data-action="page" data-d="10" ${ui.page >= pages - 10 ? 'disabled' : ''}>»</button></div>`;
  },
  charts() {
    const rows = ind.chartView(ui.chart);
    const sel = `<div class="st-tabs sub">${ind.CHARTS.map(([k, n]) => `<button data-action="chart" data-v="${k}" class="${ui.chart === k ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>`;
    if (!rows.length) return `${sel}<p class="hint">The first chart week hasn't closed yet. Charts update every game week.</p>`;
    return `${sel}<div class="list">${rows.map((e) => {
      const mv = !e.prev ? `<span class="chip ${e.weeks > 1 ? '' : 'gold'}">${e.weeks > 1 ? 'RE' : 'NEW'}</span>` : e.prev > e.pos ? `<span class="up">▲${e.prev - e.pos}</span>` : e.prev < e.pos ? `<span class="down">▼${e.pos - e.prev}</span>` : '<span class="muted">–</span>';
      return `<div class="item rankrow ${e.player ? 'mine' : ''}"><div class="rk">${e.pos}</div><div class="mv">${mv}</div><div class="grow"><b>${esc(e.title)}</b><small>${e.player ? `<b>${esc(e.artist)}</b>` : artistLink(e.artistId, e.artist)}${e.feat ? ` feat. ${artistLink(e.featId, e.feat)}` : ''} · ${esc(gname(e.genre))}</small></div>
        <div class="rv"><b>${short(e.weekly)}</b><small>this week · peak #${e.peak} · ${e.weeks} wk${e.weeks > 1 ? 's' : ''}</small><small>${short(e.total)} total · released ${weekLabel(e.releaseWeek)}</small></div></div>`;
    }).join('')}</div>`;
  },
  news() {
    const n = game.state.industry.news.slice().reverse().slice(0, 120);
    return `<p class="hint">What's happening across the music world, newest first.</p><div class="list">${n.map((x) => `<div class="item"><div>${linkify(x)}<small>${weekLabel(x.w)} · ${esc(x.kind)}</small></div></div>`).join('') || '<p>Nothing yet. News arrives every game week.</p>'}</div>`;
  },
  inbox() {
    const s = game.state, w = weekIndex();
    s.inbox.forEach((m) => { m.read = true; });
    const offers = s.offers.map((o) => {
      const open = ui.offerId === o.id;
      return `<div class="item col"><div><b>${esc(o.label)}</b> <span class="chip">${esc(o.size)}</span><small>Advance ${money(o.advance)} · royalty ${Math.round(o.royalty * 100)}% · masters: ${esc(deals.MASTERS[o.masters] || o.masters)} · ${o.projects} project${o.projects > 1 ? 's' : ''} in ${Math.round(o.termWeeks / 52 * 10) / 10} years · promo ×${o.promo} · expires week ${o.expires + 1}</small></div>
        ${open ? `<div class="row"><label>Advance <input id="oAdv" type="number" value="${o.advance}" step="500" style="width:120px"></label><label>Royalty % <input id="oRoy" type="number" value="${Math.round(o.royalty * 100)}" min="5" max="80" style="width:80px"></label>
          <label>Masters <select id="oMas">${Object.entries(deals.MASTERS).map(([k, n]) => `<option value="${k}" ${k === o.masters ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label><button class="gold" data-action="counter" data-id="${o.id}">Send counter</button></div>` : ''}
        <div class="row"><button class="gold" data-action="sign" data-id="${o.id}" ${s.deal ? 'disabled' : ''}>Sign</button><button data-action="negotiate" data-id="${o.id}">${open ? 'Hide' : 'Negotiate'}</button><button class="ghost" data-action="declineoffer" data-id="${o.id}">Decline</button></div></div>`;
    }).join('');
    const msgs = s.inbox.slice().reverse().slice(0, 60).map((m) => {
      const act = m.kind === 'featreq' && !m.done && m.data.expires >= w ? `<button class="gold" data-action="acceptfeat" data-id="${m.id}">Record the verse</button><button class="ghost" data-action="dismiss" data-id="${m.id}">Pass</button>` : m.done ? `<span class="chip dim">${esc(m.done)}</span>` : '';
      return `<div class="item"><div>${esc(m.text)}<small>${weekLabel(m.week)}</small></div><div class="row tight">${act}</div></div>`;
    }).join('');
    return `${offers ? `<h3>Record deal offers</h3><div class="list">${offers}</div>` : '<p class="hint">No label offers right now. Labels reach out once your monthly listeners catch their attention (and more often with an agent).</p>'}
      <h3>Messages</h3><div class="list">${msgs || '<p>No messages.</p>'}</div>`;
  },
  biz() {
    const s = game.state, d = s.deal, ag = agents.current(), L = s.myLabel, w = weekIndex();
    const contract = d ? `<div class="item col"><div><b>Signed to ${esc(d.label)}</b><small>Royalty ${Math.round(d.royalty * 100)}% · masters: ${esc(deals.MASTERS[d.masters] || d.masters)} · projects delivered ${d.delivered}/${d.projectsDue} · ends week ${d.endWeek + 1} (${Math.max(0, d.endWeek - w)} weeks left)</small>
        <small>Advance ${money(d.advance)} · still to recoup ${money(d.unrecouped)} · free studio time at the pro studio · promotion ×${d.promo}</small></div>
        <div class="row"><button data-action="leavedeal">${deals.buyoutCost() ? `Buy out contract (${money(deals.buyoutCost())})` : 'Leave label (contract complete)'}</button></div></div>`
      : '<p>You\'re independent: you keep more per stream and own your masters, but you pay for your own promotion and studio time.</p>';
    const ags = agents.AGENTS.map((a) => { const why = agents.canHire(a), mine = ag && ag.id === a.id;
      return `<div class="item"><div><b>${esc(a.name)}</b>${mine ? ' <span class="chip ok">your agent</span>' : ''}<small>${esc(a.blurb)} Takes ${Math.round(a.cut * 100)}% · signing fee ${money(a.signFee)} · label interest ×${a.offers} · better negotiating and feature odds · shows pay ×${a.shows}</small>${!mine && why ? `<small class="muted">${esc(why)}</small>` : ''}</div>
        ${mine ? '<button class="ghost" data-action="fireagent">Let go</button>' : `<button data-action="hire" data-id="${a.id}" ${why ? 'disabled' : ''}>Hire</button>`}</div>`; }).join('');
    const label = L ? `<div class="item col"><div><b>${esc(L.name)}</b><small>Founded week ${L.foundedWeek + 1} · revenue ${money(L.revenue)} · spent ${money(L.spent)} · costs ${money(deals.LABEL_WEEKLY)}/week</small></div></div>
        <div class="list">${L.roster.map((a) => `<div class="item">${avatar(a.id, 32)}<div class="grow">${artistLink(a.id)}<small>${esc(ind.profile(a.id).tier)} · earned you ${money(a.earned)} · promo ${money(a.promoWeekly)}/week</small></div><div class="row tight"><input type="number" class="promoIn" data-id="${a.id}" value="${a.promoWeekly}" step="100" min="0" style="width:90px"><button data-action="setpromo" data-id="${a.id}">Set promo</button><button class="ghost" data-action="droplabel" data-id="${a.id}">Drop</button></div></div>`).join('') || '<p class="muted">No artists yet. Find smaller artists in Rankings or Search and sign them from their profile.</p>'}</div>`
      : `<p>Start your own label: sign smaller artists, push them with promotion and take a share of their streams. Costs ${money(deals.LABEL_SETUP)} to start plus ${money(deals.LABEL_WEEKLY)}/week. You need to be Up-and-Coming.</p>
        <div class="row"><input id="lName" placeholder="${esc(s.player.artistName)} Records" maxlength="40"><button class="gold" data-action="startlabel">Start label</button></div>`;
    return `<h3>Your contract</h3>${contract}${s.pastDeals.length ? `<p class="muted">Past deals: ${s.pastDeals.map((p) => `${esc(p.label)} (${esc(p.how)})`).join(', ')}</p>` : ''}
      <h3>Agent</h3><div class="list">${ags}</div>${ag ? `<p class="muted">${esc(ag.name)} has earned ${money(s.agent.earned || 0)} from you so far.</p>` : ''}
      <h3>Your label</h3>${label}`;
  },
  search() {
    const res = ui.results || [];
    return `<div class="row"><input id="iQ" value="${esc(ui.q)}" placeholder="Artist name" style="flex:1"><button class="gold" data-action="search">Search</button><button data-action="deep" ${ui.q.trim().length < 3 ? 'disabled' : ''}>Search all ${short(P.TOTAL_ARTISTS)}</button></div>
      <p class="hint">Quick search covers your lists and the top 300,000. "Search all" looks through every artist in the world (takes a few seconds).${ui.deep ? ` Searching… ${Math.round(ui.deepPct * 100)}%` : ''}</p>
      <div class="list">${res.map((id) => { const p = ind.profile(id); return `<div class="item rankrow">${avatar(id, 36)}<div class="grow">${artistLink(id)}<small>${esc(p.tier)} · L${p.level} · ${esc(genresOf(id))} · ${esc(p.hometown.city)} · world #${p.ranks ? fmt(p.ranks.world) : '?'}${p.dead ? ' · deceased' : ''}</small></div><div class="rv"><b>${short(p.ml)}</b><small>listeners</small></div></div>`; }).join('') || (ui.results ? '<p>No artists found.</p>' : '')}</div>`;
  },
  artist() {
    const id = ui.artist, p = ind.profile(id), s = game.state, isRap = P.isRapper(id), r = p.ranks || {};
    const fq = deals.featureQuote(id), sq = s.myLabel ? deals.signQuote(id) : null, followed = ind.isFollowed(id);
    const unreleased = s.music.songs.filter((x) => x.recorded && !x.releaseId && !x.feat);
    const status = p.dead ? `Passed away${p.cause ? ` (${esc(p.cause)})` : ''}, ${p.deathWeek >= 0 ? weekLabel(p.deathWeek) : 'before 2027'}` : p.retired ? 'Retired' : esc(p.trajectory);
    return `<div class="row"><button class="ghost" data-action="back">‹ Back</button></div>
      <div class="profhead">${avatar(id, 72)}<div><h3 style="margin:0">${esc(p.name)}${p.dead ? ' <span class="chip dim">deceased</span>' : ''}${producesBeats(id, Object.keys(CITIES)) ? ' <span class="chip">Rapper-producer</span>' : ''}</h3>
        <small>${esc(p.tier)} · Level ${p.level} · ${esc(genresOf(id))} · ${p.type === 'group' ? 'group' : p.gender} · age ${p.age} · ${esc(p.hometown.city)}, ${esc(p.hometown.country)}</small><br><small>${esc(p.label)} · ${status}</small></div></div>
      <div class="grid2">
        <div class="statcard"><small>World rank</small><b>#${fmt(r.world)}</b><small>${isRap ? `Rapper #${fmt(r.rapper)} · ` : ''}${esc(gname(p.genre))} #${fmt(r.genre)}</small></div>
        <div class="statcard"><small>Monthly listeners</small><b>${short(p.ml)}</b><small>${short(p.followers)} followers · ${short(p.fans)} fans</small></div>
        <div class="statcard"><small>Total streams</small><b>${short(p.totalStreams)}</b><small>${p.careerYrs.toFixed(1)} years active</small></div>
        <div class="statcard"><small>Net worth</small><b>${money(p.netWorth)}</b><small>${p.ach ? `${p.ach.toFixed(1)} achievement pts` : 'no major awards yet'}</small></div>
      </div>
      <p class="muted">Sound: ${esc(p.styles.join(', '))}</p>
      ${(() => { const pa = npc.partnerOf(id), tr = npc.tourOf(id), kids = npc.kidsOf(id), aw = awards.winsOf(id); const bits = []; if (pa) bits.push(`${{ dating: 'Dating', engaged: 'Engaged to', married: 'Married to' }[pa.status]} <a class="alink" data-action="artist" data-id="${pa.id}">${esc(P.nameOf(pa.id))}</a>`); if (kids) bits.push(`${kids} kid${kids > 1 ? 's' : ''}`); if (tr) bits.push(`On the ${esc(tr.name)} (${tr.shows} shows)`); if (aw.length) bits.push(`🏆 ${aw.length} award${aw.length > 1 ? 's' : ''}: ${esc(aw.slice(-3).map((x) => `${x.cat} ${x.year}`).join(', '))}`); return bits.length ? `<p class="muted">${bits.join(' · ')}</p>` : ''; })()}
      ${p.dead ? '' : `<div class="row">
        <button data-action="follow" data-id="${id}">${followed ? 'Unfollow' : 'Follow'}</button>
        ${fq.can ? `<select id="aSong"><option value="">Pick an unreleased song…</option>${unreleased.map((x) => `<option value="${x.id}">${esc(x.title)}</option>`).join('')}</select><button data-action="askfeat" data-id="${id}" ${unreleased.length ? '' : 'disabled'}>Ask for a feature (${money(fq.fee)})</button>` : `<span class="muted">${esc(fq.why)}</span>`}
        ${isRap ? `<button data-action="dissthem" data-id="${id}">Make a diss track</button>` : ''}
        ${sq ? (sq.can ? `<button data-action="signart" data-id="${id}">Sign to ${esc(s.myLabel.name)} (${money(sq.advance)} advance)</button>` : `<span class="muted">${esc(sq.why)}</span>`) : ''}
      </div>
      ${fq.can ? `<p class="hint">Feature odds: ${fq.p >= 0.7 ? 'very likely' : fq.p >= 0.4 ? 'decent' : fq.p >= 0.12 ? 'long shot' : 'almost no chance'}${fq.cross ? ' · cross-genre' : ''}. One ask per artist per week.</p>` : ''}`}
      <h3>Discography</h3><div class="list">${p.discography.map((rel) => `<div class="item"><div><b>${esc(rel.title)}</b> <span class="chip">${esc(ind.REL_TYPES[rel.type] || rel.type)}</span>${rel.feat != null ? ` feat. ${artistLink(rel.feat)}` : ''}${rel.video ? ' <span class="chip">video</span>' : ''}<small>${weekLabel(rel.w)} · ${short(rel.streams)} streams</small></div></div>`).join('') || '<p class="muted">No releases yet.</p>'}</div>
      ${p.collabs.length ? `<h3>Has worked with</h3><p>${p.collabs.map((c) => artistLink(c)).join(', ')}</p>` : ''}
      ${p.beefs.length ? `<h3>Beef</h3><div class="list">${p.beefs.map((b) => `<div class="item"><div>${b.events.map((e) => esc(e.text)).join('<br>')}</div></div>`).join('')}</div>` : ''}
      ${p.news.length ? `<h3>In the news</h3><div class="list">${p.news.map((n) => `<div class="item"><div>${esc(n.text)}<small>${weekLabel(n.w)}</small></div></div>`).join('')}</div>` : ''}`;
  },
};
function quick(id, W, w, lb, k) {
  const sc = lb.scores ? lb.scores[k] : ind.scoreOf(id, w), L = ind.legacyOf(id, w, sc), t = P.tierIndexOf(L);
  return { tier: P.tierName(t), level: P.npcLevel(W, id, L), genre: P.genreOf(W, id), ml: Math.round(P.mlOfScore(sc) * P.mlJitter(id)), dead: ind.isDeadNow(id, w) };
}
function meRow(place) { const s = game.state; return `<div class="item rankrow mine"><div class="rk">#${fmt(place)}</div>${avatar(-1, 36)}<div class="grow"><b>${esc(s.player.artistName)} (you)</b><small>${esc(ind.playerTierName())} · L${lvl.level()} · ${esc(gname(s.player.genre))}</small></div><div class="rv"><b>${short(s.career.monthlyListeners)}</b><small>listeners</small></div></div>`; }
function linkify(n) {
  let t = esc(n.text);
  for (const id of n.ids || []) { const nm = esc(P.nameOf(id)); if (t.includes(nm)) t = t.replace(nm, artistLink(id)); }
  return t;
}
function sparkline(vals) {
  const w = 560, h = 70, min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * w},${h - 6 - ((v - min) / span) * (h - 12)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="var(--gold)" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`;
}
function bind() {
  const b = $('iBoard'); if (b) b.onchange = () => { ui.board = b.value; ui.page = 0; render(); };
  const q = $('iQ'); if (q) { q.oninput = () => { ui.q = q.value; }; q.onkeydown = (e) => { if (e.key === 'Enter') onAction('search', {}); }; }
}

async function onAction(act, ds) {
  const s = game.state, id = ds.id != null ? Number(ds.id) : null;
  switch (act) {
    case 'tab': return go(ds.v);
    case 'artist': return go('artist', { artist: id, back: ui.view === 'artist' ? ui.back : ui.view });
    case 'back': return go(ui.back || 'rank');
    case 'page': ui.page += Number(ds.d); return render();
    case 'jump': { const v = Number($('iJump').value); if (v >= 1) { ui.page = Math.floor((v - 1) / PAGE); render(); } return; }
    case 'findme': { const me = ind.playerPlace(ui.board); if (me) { ui.page = Math.floor((me - 1) / PAGE); render(); } return; }
    case 'chart': ui.chart = ds.v; return render();
    case 'setg2': { const g = $('iG2').value; s.player.genre2 = g; return flash(`${gname(g)} is now your second genre.`); }
    case 'search': ui.q = $('iQ').value; ui.results = ind.quickSearch(ui.q, 40); return render();
    case 'deep': {
      ui.q = $('iQ').value; if (ui.deep) ui.deep.cancel();
      const seen = new Set(ind.quickSearch(ui.q, 40)); ui.results = [...seen];
      ui.deep = ind.deepSearch(ui.q, { limit: 40, onProgress: (p) => { ui.deepPct = p; const h = document.querySelector('#ind .hint'); if (h && ui.view === 'search') h.textContent = `Searching every artist… ${Math.round(p * 100)}%`; } });
      render();
      const found = await ui.deep; ui.deep = null;
      for (const x of found) if (!seen.has(x)) { seen.add(x); ui.results.push(x); }
      if (ui.view === 'search' && $('ind')) render(); return;
    }
    case 'negotiate': ui.offerId = ui.offerId === ds.id ? null : ds.id; return render();
    case 'counter': { const r = deals.counter(ds.id, { advance: Number($('oAdv').value) || 0, royalty: (Number($('oRoy').value) || 0) / 100, masters: $('oMas').value }); return flash(r.msg); }
    case 'sign': { const r = deals.sign(ds.id); return flash(r.msg); }
    case 'declineoffer': deals.decline(ds.id); return render();
    case 'acceptfeat': { const r = deals.acceptFeatureRequest(ds.id); return flash(r.msg); }
    case 'dismiss': { const m = s.inbox.find((x) => x.id === ds.id); if (m) m.done = 'passed'; return render(); }
    case 'leavedeal': { const r = deals.leaveDeal(); return flash(r.msg); }
    case 'hire': { const r = agents.hire(ds.id); return flash(r.msg); }
    case 'fireagent': { const r = agents.fire(); return flash(r.msg); }
    case 'startlabel': { const r = deals.startLabel(($('lName').value || '').trim() || `${s.player.artistName} Records`); return flash(r.msg); }
    case 'setpromo': { const el = document.querySelector(`.promoIn[data-id="${ds.id}"]`); deals.setPromo(id, Number(el.value) || 0); return flash('Promotion budget updated.'); }
    case 'droplabel': deals.dropArtist(id); return render();
    case 'follow': { const on = ind.toggleFollow(id); return flash(on ? `Following ${P.nameOf(id)}.` : `Unfollowed ${P.nameOf(id)}.`); }
    case 'askfeat': { const songId = $('aSong').value; if (!songId) return flash('Pick one of your unreleased songs first.'); const r = deals.requestFeature(id, songId); return flash(r.msg); }
    case 'signart': { const r = deals.signArtist(id); return flash(r.msg); }
    case 'dissthem': { const music = await import('../systems/music.js'); const y = music.newSong(`Diss for ${P.nameOf(id)}`.slice(0, 60), s.player.genre); y.diss = P.nameOf(id); y.dissId = id; return flash(`Started a diss track draft "${y.title}". Open Music to write it.`); }
  }
}
