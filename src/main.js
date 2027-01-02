// Rapper Man — boot, game flow (title → creator → world) and the frame loop.
import * as THREE from 'three';
import { game, newGameState } from './core/state.js';
import { bus } from './core/events.js';
import { findBestSave, listSlots, SLOTS, setSlot, currentSlot, saveNow, startAutosave, status as saveStatus, archiveCurrentSave, exportSaveText, importSaveText, snapshotForHot, deleteSlot, isDeleted } from './systems/save.js';
import * as cal from './systems/calendar.js';
import { transact, spend, money } from './systems/economy.js';
import { restore, sprintAllowed } from './systems/needs.js';
import { CITIES } from './data/cities.js';
import { HOMES } from './data/housing.js';
import { DISTRICT_INFO, blockCenter } from './data/districts.js';
import { GENRES, PERSONALITIES } from './data/options.js';
import { buildAvatar } from './character/avatar.js';
import { createCity, TAXI_STANDS, CURB } from './world/city.js';
import { buildHomeInterior, buildStoreInterior, STORE_ITEMS } from './world/interiors.js';
import { input, initInput, updateInput, endFrame, consume } from './player/input.js';
import { PlayerController } from './player/controller.js';
import { FollowCamera } from './player/camera.js';
import { Pedestrians } from './npc/pedestrians.js';
import { Traffic } from './npc/traffic.js';
import * as talk from './npc/dialogue.js';
import * as jobs from './systems/jobs.js';
import * as music from './systems/music.js';
import { ensureBeef } from './systems/beef.js';
import { ensureGenres } from './systems/genres.js';
import { openStudio } from './ui/studio.js';
import { openIndustry } from './ui/industryui.js';
import * as ind from './industry/industry.js';
import { ensureDeals } from './systems/deals.js';
import { ensureLevel } from './systems/level.js';
import * as night from './systems/nightlife.js';
import * as intro from './systems/intro.js';
import * as prop from './systems/property.js';
import { ensureBiz } from './systems/business.js';
import { ensureSocialMedia } from './systems/socialmedia.js';
import { ensureSocial } from './systems/relations.js';
import { buildVenueInterior } from './world/venues.js';
import * as life from './ui/lifeui.js';
import * as stage from './ui/stageui.js';
import { stageOpen } from './ui/rhythm.js';
import { concertOpen, renderConcert, concertInfo } from './world/concert.js';
import * as shows from './systems/shows.js';
import { ensureVideos } from './systems/videos.js';
import { ensureBattles } from './systems/battles.js';
import { ensureNpcLife } from './industry/npclife.js';
import { ensureAwards } from './systems/awards.js';
import { runRestaurant, runRetail, miniOpen } from './ui/minigames.js';
import * as drive from './world/driving.js';
import * as street from './world/street.js';
import * as cui from './ui/crimeui.js';
import * as est from './systems/established.js';
import { pollMenus } from './ui/padnav.js';
import * as cb from './systems/combat.js';
import * as crime from './systems/crime.js';
import * as lifestyle from './systems/lifestyle.js';
import { buildPrisonInterior } from './world/prison.js';
import { simDays } from './systems/sim.js';
import { initCarsUi, openDealer, openGas, openMechanic } from './ui/carsui.js';
import { ensureGarage } from './systems/garage.js';
import { initHud, updateHud, drawMinimap, drawCarIcon, setPrompt, toast } from './ui/hud.js';
import { openCreator, closeCreator, initCreatorEvents } from './ui/creator.js';
import { VOICES, DELIVERY, VOICE_DESC, previewVoice } from './music/vocal.js';
import { openPanel, closePanel, panelOpen, openDialog, closeDialog, dialogOpen, initPanels, esc } from './ui/panels.js';
import { openCargo, cargoOpen, closeCargo, _debug as cgDebug, _lift as cgLift, _drop as cgDrop, _take as cgTake } from './ui/cargo.js';
const cargoDbg = { debug: cgDebug, lift: cgLift, drop: cgDrop, take: cgTake };
import * as cargo from './systems/cargo.js';
import * as ft from './systems/fasttravel.js';
import { initScrollHints } from './ui/scrollhint.js';
import * as menus from './ui/menus.js';
import * as fun from './systems/fun.js';
import * as enc from './systems/encounters.js';
import { celebrating, close as closeCelebrate, big as celebrateBig } from './ui/celebrate.js';
initScrollHints();

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------------- renderer, scene, lights, sky ----------------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1400);
const hemi = new THREE.HemisphereLight(0xdfefff, 0x9a8a76, 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.2); sun.castShadow = true; scene.add(sun, sun.target);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
// gradient sky dome
const skyU = { top: { value: new THREE.Color(0x4f9be0) }, bot: { value: new THREE.Color(0xcfe6f7) } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.15,0.0,1.0); gl_FragColor = vec4(mix(bot, top, h),1.0); }' }));
sky.frustumCulled = false; scene.add(sky);
scene.fog = new THREE.Fog(0xcfe6f7, 120, 520);

// creator preview scene
const cScene = new THREE.Scene();
cScene.background = new THREE.Color(0x3d1420);
cScene.add(new THREE.HemisphereLight(0xffffff, 0x553040, 1.4));
const key = new THREE.DirectionalLight(0xfff0dd, 2.4); key.position.set(2, 4, 3); cScene.add(key);
const rim = new THREE.DirectionalLight(0xffd23f, 1.6); rim.position.set(-3, 2, -3); cScene.add(rim);
const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.12, 40), new THREE.MeshLambertMaterial({ color: 0x1a0a0e })); disc.position.y = -0.06; cScene.add(disc);
const discRing = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.025, 6, 60), new THREE.MeshBasicMaterial({ color: 0xffd23f })); discRing.rotation.x = Math.PI / 2; cScene.add(discRing);
let cAvatar = null, cYaw = 0.5, cDrag = null;

// ---------------- runtime state (not saved; rebuilt from game.state) ----------------
const R = {
  mode: 'boot', city: null, theme: null, world: null, interior: null, interiorKind: null,
  player: null, cam: new FollowCamera(camera), peds: null, traffic: null, talking: null,
  focus: null, quality: 'medium', lowEnergyWarned: false,
};

function applyQuality() {
  const q = game.state ? game.state.settings.quality : 'auto';
  R.quality = q === 'auto' ? (isTouch ? 'low' : 'medium') : q;
  const pr = { low: 1, medium: Math.min(1.5, devicePixelRatio), high: Math.min(2, devicePixelRatio) }[R.quality];
  renderer.setPixelRatio(pr);
  renderer.shadowMap.enabled = R.quality !== 'low';
  sun.shadow.mapSize.setScalar(R.quality === 'high' ? 2048 : 1024);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  if (R.peds) R.peds.setMax({ low: 10, medium: 18, high: 26 }[R.quality]);
  if (R.traffic) R.traffic.setMax({ low: 6, medium: 12, high: 16 }[R.quality]);
  if (game.state) { R.cam.invertY = game.state.settings.invertY; R.cam.sens = game.state.settings.sensitivity; }
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.clearViewOffset(); camera.zoom = 1;
  if (R.mode === 'creator') {
    if (w > h && h <= 520) camera.setViewOffset(w, h, -(w * 0.66) / 2, 0, w, h); // phone sideways: form on the left 66%
    else if (w > 760) camera.setViewOffset(w, h, -Math.min(440, w * 0.4) / 2, 0, w, h);
    else { camera.zoom = 0.45; camera.setViewOffset(w, h, 0, (h - h * 0.38) / 2, w, h); } // phone upright: whole character in the top strip
  }
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------------- title screen: four save slots ----------------
let slotSaves = {}, armed = { n: 0, t: 0 };
async function showTitle() {
  R.mode = 'title'; document.body.classList.remove('playing');
  $('hud').classList.add('hidden'); $('title').classList.remove('hidden');
  $('titleStatus').textContent = 'Looking for saves…';
  slotSaves = await listSlots();
  renderSlots();
  // private cloud copies (when hosted with storage) can arrive later; use any that are newer
  listSlots({ waitCloud: true }).then((all) => {
    if (R.mode !== 'title') return; let changed = false;
    for (const n of SLOTS) { const b = all[n]; if (b && !isDeleted(n, b.s) && (!slotSaves[n] || b.s.savedAt > slotSaves[n].s.savedAt)) { slotSaves[n] = b; changed = true; } }
    if (changed) renderSlots();
  }).catch(() => {});
}
function slotLine(b) {
  const s = b.s, day = Math.floor(s.calendar.minutes / 1440) + 1;
  const src = { local: 'this device', 'local-prev': 'this device (previous copy)', mirror: 'backup copy', hot: 'page refresh', cloud: 'your private cloud copy' }[b.src] || b.src;
  if (s.dead) return `† Deceased (${s.dead.cause}) · day ${day}`;
  return `${CITIES[s.cityId] ? CITIES[s.cityId].name : ''} · day ${day} · ${money(s.finances.cash)} · saved ${new Date(s.savedAt).toLocaleString()} (${src})`;
}
function renderSlots() {
  const filled = SLOTS.filter((n) => slotSaves[n]).length;
  $('slots').innerHTML = SLOTS.map((n) => {
    const b = slotSaves[n];
    if (!b) return `<div class="slot"><div class="n">${n}</div><div><b>Empty slot</b><small>Start a new career here.</small></div><div class="acts"><button class="gold" data-slot="${n}" data-do="new">New career</button></div></div>`;
    const replacing = armed.n === n && Date.now() - armed.t < 4000;
    return `<div class="slot"><div class="n">${n}</div><div><b>${esc(b.s.player.artistName)}</b><small>${esc(slotLine(b))}</small></div><div class="acts"><button class="gold" data-slot="${n}" data-do="continue">${b.s.dead ? 'Memorial' : 'Continue'}</button><button class="ghost" data-slot="${n}" data-do="new">${replacing ? 'Tap again to replace' : 'New'}</button><button class="ghost del" data-slot="${n}" data-do="delete">Delete</button></div></div>`;
  }).join('');
  $('titleStatus').textContent = filled ? `${filled} of 4 save slots used. Each slot autosaves every second.` : 'No saves found on this device — pick a slot and start a new career.';
}
$('slots').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-slot]'); if (!b) return;
  const n = Number(b.dataset.slot);
  if (b.dataset.do === 'continue') { setSlot(n); const sv = slotSaves[n].s, fresh = intro.freshCareer(sv) && !/[?&]nointro\b/.test(location.search);
    if (fresh) intro.startIntro(sv);
    startGame(sv); if (fresh) { saveNow('intro'); showWelcome(sv); } return; }
  if (b.dataset.do === 'delete') {
    openPanel(`<h2>Delete this career?</h2><p><b>${esc(slotSaves[n].s.player.artistName)}</b> · ${esc(slotLine(slotSaves[n]))}</p><p>It will be gone for good. Your other slots aren't touched.</p>
      <div class="row"><button class="ghost" data-action="close">Keep it</button><button style="background:var(--red);color:#fff" data-action="del">Delete slot ${n}</button></div>`, (act) => {
      if (act !== 'del') return; closePanel(); slotSaves[n] = null; renderSlots(); deleteSlot(n);
    });
    return;
  }
  if (slotSaves[n] && !(armed.n === n && Date.now() - armed.t < 4000)) { armed = { n, t: Date.now() }; renderSlots(); setTimeout(() => { if (R.mode === 'title') renderSlots(); }, 4100); return; }
  armed = { n: 0, t: 0 }; setSlot(n);
  if (!est.unlocked(Object.values(slotSaves))) { R.pendingEst = null; startCreator(); return; }
  // Established Rapper Mode is unlocked: pick how this career starts.
  openPanel(`<h2>New career</h2><p>You've reached the top 5 rappers in a save, so you can start this one already established.</p>
    <div class="estlist"><button class="estopt" data-action="est" data-id=""><b>Standard</b><small>Start unknown with nothing, the way everyone starts.</small></button>
    ${est.EST_LEVELS.map((L) => `<button class="estopt" data-action="est" data-id="${L.id}"><b>${L.name}</b><small>${L.blurb} About ${L.years} years in, level ${L.level[0]}–${L.level[1]}.</small></button>`).join('')}</div>
    <div class="row"><button class="ghost" data-action="close">Cancel</button></div>`, (act, ds) => {
    if (act !== 'est') return; R.pendingEst = ds.id || null; closePanel(); startCreator();
  });
});
$('btnImport').addEventListener('click', () => openImport(true));

function openImport(fromTitle) {
  openPanel(`<h2>Import save backup</h2><p>Paste a backup code, or choose a backup file.</p><textarea id="impText" placeholder="Paste backup here"></textarea>
    <div class="row"><input type="file" id="impFile" accept=".json,.txt,application/json,text/plain"></div><p class="err" id="impErr"></p>
    <p>Load it into slot (this replaces what's in that slot):</p>
    <div class="row">${SLOTS.map((n) => `<button class="gold" data-action="doImport" data-n="${n}">Slot ${n}</button>`).join('')}<button class="ghost" data-action="close">Cancel</button></div>`, (act, ds) => {
    if (act !== 'doImport') return;
    const s = importSaveText($('impText').value);
    if (!s) { $('impErr').textContent = 'That doesn\'t look like a Rapper Man save.'; return; }
    closePanel(); if (!fromTitle) { saveNow('switch'); teardownWorld(); }
    setSlot(Number(ds.n)); archiveCurrentSave(); s.savedAt = 0; startGame(s); saveNow('import');
  });
  $('impFile').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) $('impText').value = await f.text(); });
}

// ---------------- character creator ----------------
function startCreator(editMode = false) {
  R.mode = 'creator'; R.creatorEdit = editMode;
  $('title').classList.add('hidden'); $('hud').classList.add('hidden'); document.body.classList.remove('playing');
  resize();
  openCreator({
    mode: editMode ? 'edit' : 'new',
    appearance: editMode ? game.state.player.appearance : undefined,
    onChange: (a) => { if (cAvatar) cScene.remove(cAvatar); cAvatar = buildAvatar(a, { shadows: false }); cScene.add(cAvatar); },
    onDone: ({ profile, appearance }) => {
      closeCreator();
      if (editMode) { game.state.player.appearance = appearance; R.mode = 'play'; resize(); swapPlayerAvatar(); saveNow('look'); toast('New look saved'); $('hud').classList.remove('hidden'); document.body.classList.add('playing'); return; }
      archiveCurrentSave();
      const home = HOMES[profile.homeType];
      const s = newGameState({ ...profile, appearance, cash: home.cash });
      if (R.pendingEst) { est.applyEstablished(s, R.pendingEst); const L = est.levelInfo(R.pendingEst); R.pendingEst = null;
        startGame(s); saveNow('new');
        toast(`Welcome back to ${CITIES[s.cityId].name}, ${s.player.artistName}. ${L.years} years in, ${L.name}.`, 5000);
        toast('Your catalogue, deal, home and cars are set. Open Music (N) or Phone (P) to see where your career stands.', 6000);
        return; }
      const noIntro = /[?&]nointro\b/.test(location.search);   // automated tests only
      if (!noIntro) intro.startIntro(s);
      startGame(s); saveNow('new');
      if (!noIntro) showWelcome(s);
    },
    onCancel: () => { closeCreator(); if (editMode) { R.mode = 'play'; resize(); $('hud').classList.remove('hidden'); document.body.classList.add('playing'); } else showTitle(); },
  });
}
canvas.addEventListener('pointerdown', (e) => { if (R.mode === 'creator') cDrag = e.clientX; });
addEventListener('pointerup', () => { cDrag = null; });
addEventListener('pointermove', (e) => { if (R.mode === 'creator' && cDrag != null) { cYaw += (e.clientX - cDrag) * 0.01; cDrag = e.clientX; } });

// ---------------- world setup ----------------
function teardownWorld() {
  drive.clearAll(); if (R.peds) street.clearStreet(); street.detachCity();
  if (R.peds) R.peds.clear(); if (R.traffic) R.traffic.clear();
  if (R.city) scene.remove(R.city.group); if (R.interior) scene.remove(R.interior.group);
  if (R.player) R.player.avatar.removeFromParent();
  R.city = R.interior = R.peds = R.traffic = R.player = null; closeDialog(); R.talking = null;
}
function startGame(s) {
  teardownWorld();
  game.state = s;
  if (s.dead) { R.mode = 'title'; $('title').classList.add('hidden'); cui.showDeath(s, () => { game.state = null; showTitle(); }); return; }
  if (s.crime && s.crime.prison && s.crime.prison.until != null) s.player.location = 'interior:prison';
  // A delivery started before the work van existed has no van, no boxes and no schedule: drop it (no penalty).
  if (s.job && s.job.task && s.job.id === 'delivery' && (!s.job.van || !s.job.task.cargo)) {
    s.job.task = null; s.job.van = null;
    setTimeout(() => toast('Delivery shifts now use a company van. Your old run was cleared with no penalty. Your next shift is in the Work app.', 7000), 1500);
  }
  music.ensureMusic(s); ensureBeef(s); ensureGenres(s); ensureDeals(s); ensureLevel(s); ensureSocial(s); night.ensureNight(s); prop.ensureProps(s); ensureBiz(s); ensureSocialMedia(s); ind.ensureIndustry(s); ensureGarage(s).driving = false; cb.ensureCombat(s); crime.ensureCrime(s); lifestyle.ensureBody(s); s.combat.bleed = null; ensureNpcLife(s); ensureAwards(s); shows.ensureShows(s); ensureVideos(s); ensureBattles(s); ind.startIndustry();
  R.theme = CITIES[s.cityId] || CITIES.houston;
  R.city = createCity(R.theme);
  scene.add(R.city.group);
  // only the player's own home door is usable; hide the others' markers
  refreshDoors();
  R.peds = new Pedestrians(scene, s.cityId); R.traffic = new Traffic(scene);
  R.player = new PlayerController(buildAvatar(s.player.appearance)); scene.add(R.player.avatar);
  applyQuality();
  const loc = s.player.location || 'interior:home';
  if (loc.startsWith('interior:')) enterInterior(loc.slice(9), true);
  else { useCity(); const p = s.player.pos || homeDoor(); R.player.place(p.x, R.city.groundY(p.x, p.z), p.z, s.player.rotY || 0); R.cam.snap(R.player.pos, R.player.rotY + Math.PI); }
  if (!R.interior) { drive.refreshParked(); drive.refreshVan(); drive.refreshDisplays(); }
  showDropMarker();
  const q = location.search; fun.startFun(s, !/[?&]nointro\b/.test(q) || /[?&]fun\b/.test(q));
  if (!s.intro && !/[?&]nointro\b/.test(q)) s.intro = { done: true, tipsOff: true, skipped: true, seen: {}, tips: {}, v2: true };   // an established career: no tutorial, but goals and work tips still show
  R.mode = 'play'; $('title').classList.add('hidden'); $('hud').classList.remove('hidden'); document.body.classList.add('playing');
  resize(); startAutosave();
}
// Which home doors are yours in this city: the starting-home door if you rent one here, and the
// door of any place you bought (or rent) here.
function refreshDoors() {
  const s = game.state, here = (s.home.cityId || s.cityId) === s.cityId;
  for (const it of R.city.interactables) {
    if (it.target === 'home') { it.mine = here && it.homes.includes(s.home.type); if (it.marker) it.marker.visible = it.mine; }
    if (it.target === 'prop') { it.owned = prop.ensureProps(s).find((p) => p.type === it.prop && p.cityId === s.cityId) || null; it.mine = here && s.home.type === it.prop; it.label = it.mine ? 'Go home' : it.owned ? 'Your place' : `${prop.PROPS[it.prop].name} (for sale)`; if (it.marker) it.marker.visible = !!(it.mine || it.owned); }
  }
}
function homeDoorIt() { return R.city.interactables.find((i) => (i.target === 'home' || i.target === 'prop') && i.mine); }
function swapPlayerAvatar() { const a = buildAvatar(game.state.player.appearance); R.player.setAvatar(a); }
function homeDoor() { const d = homeDoorIt() || R.city.interactables.find((i) => i.target === 'hotel') || R.city.interactables[0]; return { x: d.x, z: d.z, ry: d.ry }; }
function storeDoor(id) { return R.city.interactables.find((i) => i.target === 'store' && i.storeId === id); }

function useCity() {
  if (R.interior) { scene.remove(R.interior.group); R.interior = null; }
  scene.add(R.city.group); R.world = R.city; scene.fog.near = 120; scene.fog.far = 520; sky.visible = true;
  street.attachCity();
  game.state.player.location = 'city';
}
function enterInterior(kind, fromLoad = false) {
  const s = game.state;
  if (!fromLoad && R.world === R.city) s.player.cityPos = { x: R.player.pos.x, z: R.player.pos.z };
  if (drive.driving()) drive.exit(true);
  drive.clearAll(); if (R.peds) street.clearStreet(); street.detachCity();
  if (R.peds) R.peds.clear(); if (R.traffic) R.traffic.clear(); closeDialog(); R.talking = null;
  scene.remove(R.city.group);
  const it = buildInteriorFor(kind);
  it.group.position.set(0, 0, 0); scene.add(it.group);
  const [W, D, H] = it.size;
  R.interior = it; R.interiorKind = kind;
  // walls and ceiling only render from inside, so the camera can sit outside the room and look in (cutaway view)
  R.world = { resolve: it.resolve, groundY: () => 0, blocked: null };
  scene.fog.near = 400; scene.fog.far = 900; sky.visible = false;
  s.player.location = 'interior:' + kind;
  R.player.place(it.spawn.x, 0, it.spawn.z, it.spawn.ry);
  R.cam.dist = Math.min(10, 4.5 + W / 5); R.cam.pitch = 0.6; R.cam.snap(R.player.pos, it.spawn.ry + Math.PI);
}
function buildInteriorFor(kind) {
  const s = game.state, [k, arg] = kind.split(':');
  if (k === 'home') {
    const info = prop.homeInfo(s);
    if (prop.PROPS[s.home.type]) return buildHomeInterior(s.home.type, !!s.home.gear, { name: info.name, furniture: info.p ? info.p.furniture : [] });
    return buildHomeInterior(s.home.type, !!s.home.gear);
  }
  if (k === 'prison') return buildPrisonInterior(s.worldSeed);
  if (k === 'own') { const p = prop.prop(arg); return buildHomeInterior(p.type, false, { name: prop.PROPS[p.type].name, furniture: p.furniture }); }
  if (k === 'venue') {
    const crowd = night.crowd(arg, s.cityId);
    if (arg === 'stripclub') crowd.dancers = crowd.people.filter((c) => c.gender === 'female').slice(0, 2).map((c) => c.appearance);
    const v = buildVenueInterior(arg, crowd); v.name = R.city.interactables.find((i) => i.venue === arg)?.name || night.VENUES[arg].name; return v;
  }
  return buildStoreInterior(arg);
}
function exitInterior() {
  const s = game.state, kind = R.interiorKind, [k, arg] = kind.split(':');
  if (k === 'venue') { night.ensureNight(s).venue = null; R.dancing = 0; }
  useCity();
  const door = k === 'home' ? homeDoorIt() : k === 'own' ? R.city.interactables.find((i) => i.target === 'prop' && i.prop === prop.prop(arg)?.type) : k === 'venue' ? R.city.interactables.find((i) => i.target === 'venue' && i.venue === arg) : storeDoor(arg);
  const p = door ? { x: door.x + Math.sin(door.ry) * 0.6, z: door.z + Math.cos(door.ry) * 0.6 } : (s.player.cityPos || homeDoor());
  const ry = door ? door.ry : 0;
  drive.refreshParked(); drive.refreshVan(); drive.refreshDisplays();
  R.player.place(p.x, R.city.groundY(p.x, p.z), p.z, ry); R.cam.dist = 5.5; R.cam.pitch = 0.32; R.cam.snap(R.player.pos, ry + Math.PI);
}

// ---------------- interactions ----------------
function findFocus() {
  const px = R.player.pos.x, pz = R.player.pos.z;
  if (R.interior) {
    let best = null, bd = 1.5;
    for (const p of R.interior.points) { const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = p; } }
    if (best) return { type: 'point', p: best, label: best.label };
    let who = null, wd = 1.8;
    for (const o of R.interior.people || []) { const d = Math.hypot(o.x - px, o.z - pz); if (d < wd) { wd = d; who = o; } }
    if (who) return { type: 'person', o: who, label: who.celeb ? `Approach ${who.c.name}` : talk.contactOf(who.c) ? `Talk to ${who.c.firstName}` : 'Talk to this person' };
    return null;
  }
  const task = game.state.job && game.state.job.task;
  if (task && task.phase !== 'return' && Math.hypot(task.x - px, task.z - pz) < 2.6) return { type: 'drop', label: task.cargo ? (task.carry === task.pkg ? `Deliver package #${task.pkg}` : `This door needs package #${task.pkg}`) : 'Deliver package' };
  const vr = !drive.driving() && vanRear(); if (task && task.phase !== 'return' && task.cargo && vr && Math.hypot(vr.x - px, vr.z - pz) < 2.2) return { type: 'vanback', label: task.carry != null ? `Open the back of the van (holding #${task.carry})` : `Open the back of the van (find #${task.pkg})` };
  if (drive.driving()) return { type: 'exitcar', label: drive.vehicle().car.company ? 'Get out of the van' : 'Get out of the car' };
  const rf = street.focus(px, pz); if (rf) return rf;
  const cf = drive.focus(px, pz); if (cf) return cf;
  let best = null, bd = 2;
  for (const it of R.city.interactables) {
    if (it.target === 'home' && !it.mine) continue;
    if (it.target === 'venue' && it.venue === 'celebparty' && !night.invitedTonight()) continue;
    const d = Math.hypot(it.x - px, it.z - pz); if (d < bd) { bd = d; best = it; }
  }
  if (best) return { type: 'city', it: best, label: best.label };
  const ped = R.peds.nearest(px, pz, 2.3);
  if (ped) { const k = talk.contactOf(ped.c); return { type: 'ped', ped, label: k ? `Talk to ${ped.c.firstName}` : 'Talk to this person' }; }
  return null;
}
function interact(f) {
  if (!f) return;
  if (f.type === 'ped') return startTalk(f.ped);
  if (f.type === 'person') { if (f.o.celeb) return life.startCelebTalk(f.o, () => saveNow('talk')); f.o.talking = true; return startTalk({ c: f.o.c, x: f.o.x, z: f.o.z, o: f.o }); }
  if (f.type === 'drop') return deliverDrop();
  if (f.type === 'vanback') return openVanBack();
  if (f.type === 'car') { if (cb.ensureCombat().drawn) { cb.ensureCombat().drawn = false; street.refreshHeld(); } return drive.enter(); }
  if (f.type === 'rob') return street.rob(f.ped);
  if (f.type === 'exitcar') return drive.exit();
  if (f.type === 'city') {
    const it = f.it;
    // a door only counts as visited once something opened (not when you're turned away)
    if (it.kind === 'door') setTimeout(() => { if (R.city && (R.interior || panelOpen() || miniOpen() || !$('stage').classList.contains('hidden'))) ft.markVisited(it); }, 0);
    if (it.kind === 'door' && it.target === 'home') return enterInterior('home');
    if (it.kind === 'door' && it.target === 'store') return enterInterior('store:' + it.storeId);
    if (it.kind === 'taxi') return openMap(true);
    if (it.kind === 'door' && it.target === 'work') return openJob(it.job);
    if (it.kind === 'door' && it.target === 'studio') return music_(it.studio, null, latestUnrecorded());
    if (it.kind === 'door' && it.target === 'venue') return enterVenue(it.venue);
    if (it.kind === 'door' && it.target === 'realty') return life.openRealtor();
    if (it.kind === 'door' && it.target === 'dealer') return openDealer(it.dealer);
    if (it.kind === 'door' && it.target === 'gas') return openGas();
    if (it.kind === 'door' && it.target === 'mechanic') return openMechanic();
    if (it.kind === 'door' && it.target === 'gunstore') return cui.openGunStore();
    if (it.kind === 'door' && it.target === 'jeweler') return cui.openJeweler();
    if (it.kind === 'door' && it.target === 'hospital') return cui.openHospital();
    if (it.kind === 'door' && it.target === 'police') return cui.openPolice();
    if (it.kind === 'door' && it.target === 'trap') return cui.openTrap();
    if (it.kind === 'door' && it.target === 'stage') { const b = shows.tonight(); if (b && b.cityId === game.state.cityId && shows.isShowTime(b)) return stage.performShow(b); if (b && b.cityId === game.state.cityId) return toast(`Your show here starts at 9 PM. Come back after 8 PM.`, 3500); return stage.openShows('book'); }
    if (it.kind === 'door' && it.target === 'battle') { const h = cal.hour(cal.totalMinutes()); if (h < 19 && h >= 3) return toast('Battle night starts at 7 PM.'); return stage.openBattles(); }
    if (it.kind === 'door' && it.target === 'hotel') return life.openHotel();
    if (it.kind === 'door' && it.target === 'furniture') return life.openFurnitureShop();
    if (it.kind === 'door' && it.target === 'prop') { if (it.mine) return enterInterior('home'); if (it.owned) return enterInterior('own:' + it.owned.id); return life.openRealtor(); }
  }
  if (f.type === 'point') {
    const k = f.p.kind;
    if (k.startsWith('p_')) return cui.prisonPoint(k);
    if (k === 'shop' && cb.ensureCombat().drawn && cb.ensureCombat().equipped !== 'fists') return robStore();
    if (k === 'exit') return exitInterior();
    if (k === 'sleep') return sleep();
    if (k === 'wardrobe') return startCreator(true);
    if (k === 'fridge') return openInventory();
    if (k === 'shop') return openShop();
    if (k === 'homestudio') return music_('home', null, music.hasGear() ? latestUnrecorded() : null);
    if (k === 'dance') { R.dancing = 10; toast('You hit the dance floor.'); return; }
    if (k === 'relax') { restore('energy', 8); cal.advance(45); toast('You take it easy for a bit. +energy'); return; }
    if (['bar', 'dj', 'vip', 'rain', 'table'].includes(k)) return life.openVenuePoint(k);
  }
}
// ---------- Phase 6: arrests, hospital, prison, death ----------
function placeAtDoor(target) {
  if (R.interior) useCity();
  const d = R.city.interactables.find((i) => i.target === target) || homeDoorIt() || R.city.interactables[0];
  const x = d.x + Math.sin(d.ry) * 1.2, z = d.z + Math.cos(d.ry) * 1.2;
  R.player.place(x, R.city.groundY(x, z), z, d.ry); R.cam.dist = 5.5; R.cam.pitch = 0.32; R.cam.snap(R.player.pos, d.ry + Math.PI);
  game.state.player.pos = { x, y: 0, z }; drive.refreshParked(); drive.refreshVan(); drive.refreshDisplays();
}
// Fade your own character when the camera is squeezed against a wall, so it never blocks the view.
let fadeMats = null, fadeAv = null;
function fadePlayer() {
  const av = R.player?.avatar; if (!av) return;
  if (fadeAv !== av) { fadeAv = av; fadeMats = []; av.traverse((o) => { if (o.isMesh && o.material && !o.userData.gun) { o.material = o.material.clone(); fadeMats.push(o.material); } }); }
  const d = R.cam.cur, a = d < 2.6 ? Math.min(1, Math.max(0.12, (d - 1.3) / 1.3)) : 1;
  for (const m of fadeMats) { const t = a < 0.999; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = a; m.depthWrite = !t; }
}
function onArrest(list) {
  const s = game.state; closePanel(); if (drive.driving()) drive.exit(true);
  if (s.job) { s.job = null; }
  // a night in county jail, then court in the morning
  cal.advance(((9 * 60 - cal.minuteOfDay()) + 1440) % 1440 || 1440);
  s.needs.energy = Math.max(s.needs.energy, 55); s.needs.hunger = Math.max(s.needs.hunger, 40);   // cot and a jail breakfast
  R.player.avatar.userData.pose.hands = false;
  toast('You spent the night in county jail. Court is this morning.', 4000);
  cui.openCourt(list, (r) => {
    if (r.days) { enterInterior('prison'); toast(`Welcome to State Prison. Release: ${crime.prisonStatus().release}. Time moves faster in here.`, 6000); }
    else { placeAtDoor('police'); toast('You walk out of the courthouse.', 3000); }
    saveNow('court');
  });
  saveNow('arrest');
}
function onRescued() {
  const bill = cb.hospitalize('gunshot wounds');
  cal.advance(((10 * 60 - cal.minuteOfDay()) + 1440) % 1440 || 1440);
  placeAtDoor('hospital'); R.player.avatar.userData.pose.down = 0;
  toast(`You woke up in General Hospital. They patched you up. Bill: ${money(bill)}.`, 6000);
  saveNow('hospital');
}
function releaseFromPrison() {
  const days = crime.ensureCrime().prison ? cal.dayIndex() - crime.ensureCrime().prison.start : 0;
  crime.release(); placeAtDoor('police');
  toast(`You're free after ${days} days. Your record follows you, but so does your story.`, 6000);
  if (days > 60) ind.news(`${game.state.player.artistName} has been released from prison after ${Math.round(days / 30)} months.`, [], 'player');
  saveNow('release');
}
function simPrison(n) {
  const r = simDays(n, 'rest', {});
  if (crime.servedEnough()) { toast('Your time is up. Head to the release desk.', 5000); }
  else toast(`${n} day${n > 1 ? 's' : ''} pass inside. ${crime.prisonStatus().leftDays} to go.`, 4000);
  saveNow('prisonsim'); return r;
}
function robStore() {
  const take = 150 + Math.round(Math.random() * 650);
  transact(take, 'Store robbery'); toast(`The clerk empties the register: ${money(take)}. Get out of here.`, 4000);
  // the clerk is a witness; store cameras count as evidence
  const r = crime.report('robbery', { witnesses: [{ c: { id: 'clerk' + R.interiorKind, district: R.city.districtAt(game.state.player.cityPos?.x || 0, game.state.player.cityPos?.z || 0) }, cop: false }] });
  if (r) { r.kase.evidence += 1; r.kase.open = true; crime.ensureCrime().dispatch = { t: 25, stars: 2 }; }
  saveNow('rob');
}
function playerDied(cause) {
  const s = game.state; if (!s || !s.dead) return;
  closePanel(); if (drive.driving()) drive.exit(true);
  ind.news(`Rapper ${s.player.artistName} has died at ${cal.playerAge()}. Fans are mourning.`, [], 'death');
  saveNow('death');
  setTimeout(() => { teardownWorld(); R.mode = 'title'; $('hud').classList.add('hidden'); cui.showDeath(s, () => { game.state = null; showTitle(); }); }, 1800);
}
bus.on('playerDied', () => { if (R.mode === 'play') playerDied(); });
bus.on('lookChanged', () => { if (R.player && R.mode === 'play') { swapPlayerAvatar(); street.refreshHeld(true); } });
function showReminder() {
  const b = shows.tonight(); if (!b || R.remindedShow === b.id || !shows.isShowTime(b)) return;
  R.remindedShow = b.id;
  toast(b.tourId ? `Show time! Open your phone → Shows to perform tonight's tour stop.` : b.cityId === game.state.cityId ? `Your show at ${shows.venue(b.venue).name} is at 9 PM. Head to the stage (★ on the map).` : `You have a show tonight in another city! Travel there or sim it from your phone.`, 6000);
}
function enterVenue(kind) {
  const r = night.enter(kind);
  if (!r.ok) { toast(r.msg, 3500); return; }
  if (r.msg) toast(r.msg, 3000);
  enterInterior('venue:' + kind);
}
function travelTo(cityId, hours, first) {
  const s = game.state;
  closePanel(); cal.advance(Math.round((hours + 2) * 60)); restore('energy', first ? 5 : -15);
  s.cityId = cityId; s.stats.flights = (s.stats.flights || 0) + 1;
  s.player.location = 'city';
  const t = TAXI_STANDS.downtown, c = blockCenter(t[0], t[1]); s.player.pos = { x: c.x + CURB, y: 0, z: c.z + CURB };
  saveNow('travel'); startGame(s);
  toast(`Welcome to ${CITIES[cityId].name}. ${(s.home.cityId || cityId) !== cityId ? 'Your home is in another city: use a hotel or buy a place here.' : ''}`, 5000);
}
function homeChanged() {
  refreshDoors();
  if (R.interiorKind === 'home' && (game.state.home.cityId || game.state.cityId) !== game.state.cityId) return exitInterior();
  if (R.interiorKind === 'home') { const p = { x: R.player.pos.x, z: R.player.pos.z }; scene.remove(R.interior.group); enterInterior('home', true); R.player.place(p.x, 0, p.z, R.player.rotY); }
}
function sleepHere() {
  const slept = cal.skipTo(8); restore('energy', 100); R.lowEnergyWarned = false; saveNow('sleep');
  toast(`You slept ${Math.round(slept / 60)} hours. ${cal.formatDate()}, 8:00 AM.`, 4000);
}
stage.initStage({ save: () => saveNow('stage') });
// Intro waypoint: a gold beacon over the place to go, plus an arrow on the screen edge when it's off-screen.
function makeBeacon(gold) {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 20; beam.renderOrder = 5; g.add(beam);
  const arrow = new THREE.Group();
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 4), new THREE.MeshBasicMaterial({ color: gold })); head.rotation.x = Math.PI; head.position.y = 0;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.7, 0.32), new THREE.MeshBasicMaterial({ color: gold })); shaft.position.y = 0.8;
  arrow.add(head, shaft); g.add(arrow);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 32), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
  g.visible = false; scene.add(g);
  return { g, beam, arrow, ring, t: 0 };
}
let tiredToast = -1e9;
const _bv = new THREE.Vector3();
const beacon = makeBeacon(0xffd23f);
// Your own map marker (GTA / Fortnite style): tap the map to drop it, follow the pink beam, it clears when you get there.
const WAY_COLOR = '#ff5ad1';
const wayBeacon = makeBeacon(0xff5ad1);
// the pink beam shows through buildings so you can always spot where your marker is
wayBeacon.beam.material.depthTest = false; wayBeacon.beam.material.opacity = 0.38; wayBeacon.beam.renderOrder = 6;
// A flat pink arrow on the ground by your feet (or in front of your car) that always points at the marker.
function makeGroundArrow(color, order) {
  const sh = new THREE.Shape(); sh.moveTo(0, 0.75); sh.lineTo(0.6, -0.15); sh.lineTo(0.22, -0.15); sh.lineTo(0.22, -0.75); sh.lineTo(-0.22, -0.75); sh.lineTo(-0.22, -0.15); sh.lineTo(-0.6, -0.15); sh.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
  m.rotation.x = Math.PI / 2; m.renderOrder = order; const g = new THREE.Group(); g.add(m); g.visible = false; scene.add(g); return g;
}
function aimGroundArrow(g, t, extra = 0) {
  const px = R.player.pos.x, pz = R.player.pos.z, d = Math.hypot(t.x - px, t.z - pz) || 1, car = drive.driving(), out = (car ? 4.2 : 1.2) + extra * (car ? 2.6 : 1), ux = (t.x - px) / d, uz = (t.z - pz) / d;
  g.visible = true; g.position.set(px + ux * out, (R.interior ? 0 : R.city.groundY(px, pz)) + 0.12, pz + uz * out); g.rotation.y = Math.atan2(ux, uz); g.scale.setScalar(car ? 1.7 : 0.65);
}
const wayArrow = makeGroundArrow(0xff5ad1, 7), questArrow = makeGroundArrow(0xffd23f, 8);   // pink = your marker, gold = main quest
const waypoint = () => { const w = game.state && game.state.waypoint; return w && w.cityId === game.state.cityId ? w : null; };
function setWaypoint(x, z, name) { game.state.waypoint = { x, z, cityId: game.state.cityId, name: name || '' }; saveNow('marker'); }
function clearWaypoint() { if (game.state) game.state.waypoint = null; saveNow('marker'); }
document.getElementById('wayChip').addEventListener('click', () => { if (!waypoint()) return; clearWaypoint(); toast('Marker removed.'); });
function updateWaypoint(dt) {
  const w = waypoint(), ptr = document.getElementById('wayPtr'), chip = document.getElementById('wayChip');
  const hide = () => { wayBeacon.g.visible = false; wayArrow.visible = false; ptr && ptr.classList.add('hidden'); chip && chip.classList.add('hidden'); };
  if (!w || !R.player || R.mode !== 'play') return hide();
  const d = Math.hypot(w.x - R.player.pos.x, w.z - R.player.pos.z);
  if (!R.interior && d < 7) { clearWaypoint(); toast(`You reached your marker${w.name ? ` (${w.name})` : ''}.`); return hide(); }
  if (chip) { chip.classList.remove('hidden'); chip.querySelector('span').textContent = `◆ ${w.name ? w.name + ' · ' : ''}${R.interior ? 'outside' : Math.round(d) + ' m'}`;
    const a = Math.atan2(w.x - R.player.pos.x, w.z - R.player.pos.z) - (R.cam.yaw + Math.PI);
    chip.firstChild.style.display = R.interior ? 'none' : ''; chip.firstChild.style.transform = `rotate(${(-a * 180 / Math.PI).toFixed(0)}deg)`; }
  if (R.interior) { wayBeacon.g.visible = false; wayArrow.visible = false; ptr && ptr.classList.add('hidden'); return; }
  aimGroundArrow(wayArrow, w);
  const b = wayBeacon; b.t += dt; const y = R.city.groundY(w.x, w.z);
  b.g.visible = true; b.g.position.set(w.x, y, w.z);
  b.arrow.position.y = 3.4 + Math.sin(b.t * 3) * 0.25; b.arrow.rotation.y += dt * 2;
  const pulse = 1 + (b.t % 1.2) / 1.2 * 0.6; b.ring.scale.set(pulse, pulse, 1); b.ring.material.opacity = 0.85 * (1 - (b.t % 1.2) / 1.2);
  if (!ptr) return;
  _bv.set(w.x, y + 2, w.z).project(camera);
  const behind = _bv.z > 1; let x = _bv.x, yy = _bv.y; if (behind) { x = -x; yy = -yy; }
  if ((!behind && Math.abs(x) < 0.88 && Math.abs(yy) < 0.82) || d < 4 || intro.introTarget()) { ptr.classList.add('hidden'); return; }
  const W = innerWidth, H = innerHeight, ang = Math.atan2(yy * H, x * W), wide = W > H;
  const rx = wide ? Math.min(W, H) * 0.45 : W * 0.2, ry = wide ? Math.min(W, H) * 0.3 : W * 0.2, cy = wide ? H * 0.47 : H * 0.58;
  ptr.style.left = `${W / 2 + Math.cos(ang) * rx}px`; ptr.style.top = `${cy - Math.sin(ang) * ry}px`;
  ptr.firstChild.style.transform = `rotate(${(-ang * 180 / Math.PI).toFixed(0)}deg)`;
  ptr.lastChild.textContent = `${Math.round(d)} m`;
  ptr.classList.remove('hidden');
}
function updateBeacon(dt) {
  const t = intro.introTarget(), ptr = document.getElementById('introPtr');
  if (!t || !R.player || R.mode !== 'play') { beacon.g.visible = false; questArrow.visible = false; if (ptr) ptr.classList.add('hidden'); return; }
  // gold arrow at your feet; it sits just past the pink one when both are on
  if (Math.hypot(t.x - R.player.pos.x, t.z - R.player.pos.z) > (R.interior ? 1.6 : 4)) { const w = !R.interior && waypoint(), p = R.player.pos;   // step past the pink arrow only when both point the same way
    aimGroundArrow(questArrow, t, w && Math.cos(Math.atan2(t.x - p.x, t.z - p.z) - Math.atan2(w.x - p.x, w.z - p.z)) > 0.6 ? 0.9 : 0); } else questArrow.visible = false;
  beacon.t += dt; const y = R.interior ? 0 : R.city.groundY(t.x, t.z);
  beacon.g.visible = true; beacon.g.position.set(t.x, y, t.z);
  beacon.beam.visible = !R.interior;
  beacon.arrow.position.y = (R.interior ? 1.9 : 3.4) + Math.sin(beacon.t * 3) * 0.25; beacon.arrow.rotation.y += dt * 2;
  const pulse = 1 + (beacon.t % 1.2) / 1.2 * 0.6; beacon.ring.scale.set(pulse, pulse, 1); beacon.ring.material.opacity = 0.85 * (1 - (beacon.t % 1.2) / 1.2);
  // screen-edge pointer
  if (!ptr) return;
  const d = Math.hypot(t.x - R.player.pos.x, t.z - R.player.pos.z);
  _bv.set(t.x, y + 2, t.z).project(camera);
  const behind = _bv.z > 1; let x = _bv.x, yy = _bv.y; if (behind) { x = -x; yy = -yy; }
  const onScreen = !behind && Math.abs(x) < 0.88 && Math.abs(yy) < 0.82;
  if (onScreen || d < 4) { ptr.classList.add('hidden'); return; }
  // ring around the middle of the screen, clear of the HUD at the edges
  const W = innerWidth, H = innerHeight, ang = Math.atan2(yy * H, x * W), wide = W > H;
  const rx = wide ? Math.min(W, H) * 0.45 : W * 0.2, ry = wide ? Math.min(W, H) * 0.3 : W * 0.2, cy = wide ? H * 0.47 : H * 0.58;
  ptr.style.left = `${W / 2 + Math.cos(ang) * rx}px`; ptr.style.top = `${cy - Math.sin(ang) * ry}px`;
  ptr.firstChild.style.transform = `rotate(${(-ang * 180 / Math.PI).toFixed(0)}deg)`;
  ptr.lastChild.textContent = `${Math.round(d)} m`;
  ptr.classList.remove('hidden');
}
function showWelcome(s) {
  const dev = input.device === 'gamepad' ? 'pad' : isTouch ? 'touch' : 'kb';
  const move = { kb: 'Walk with <b>W A S D</b> and hold <b>Shift</b> to run. Drag the mouse to look around.', pad: 'Walk with the <b>left stick</b>, look with the <b>right stick</b>.', touch: 'Drag the <b>left side</b> of the screen to walk. Drag the <b>right side</b> to look around.' }[dev];
  openPanel(`<h2>Welcome to ${esc(CITIES[s.cityId].name)}, ${esc(s.player.artistName)}</h2>
    <p>Nobody knows your name yet, and you've got ${money(s.finances.cash)}. Let's make your first song.</p>
    <p>${move}</p>
    <p>The <b>gold card</b> tells you what to do next. The <b>gold beam</b> shows you where. <b>Red rings</b> are doors you can go in.</p>
    <div class="row"><button class="gold" data-action="close">Let's go</button></div>`, (a) => { if (a === 'close') closePanel(); });
}
intro.initIntro({
  device: () => (input.device === 'gamepad' ? 'pad' : isTouch ? 'touch' : 'kb'),
  inInterior: () => !!R.interior, playerPos: () => (R.player && !R.interior ? R.player.pos : R.player ? R.player.pos : null), camYaw: () => R.cam.yaw,
  cityName: () => R.theme.name, hasGear: () => music.hasGear(),
  nearest: (kind) => { if (R.interior && (kind === 'sleep' || kind === 'homestudio')) { const b = R.interior.points.find((q) => q.kind === kind); return b ? { x: b.x, z: b.z, inside: true } : null; }
    if (R.interior) { const ex = R.interior.points.find((q) => q.kind === 'exit'); return ex ? { x: ex.x, z: ex.z, inside: true } : null; }
    if (!R.city || !R.player) return null; const p = (R.interior ? game.state.player.cityPos : null) || R.player.pos; let best = null, bd = Infinity;
    for (const i of R.city.interactables) { const ok = kind === 'home' ? ((i.target === 'home' || i.target === 'prop') && i.mine) : i.target === kind; if (!ok) continue; const d = Math.hypot(i.x - p.x, i.z - p.z); if (d < bd) { bd = d; best = i; } }
    return best ? { x: best.x, z: best.z } : null; },
  canEat: () => STORE_ITEMS.some((i) => i.hunger && game.state.inventory[i.id] > 0),
  work: () => workGuide(),
  busy: () => panelOpen() || miniOpen() || stageOpen() || cargoOpen() || dialogOpen() || drive.driving(),
  popup: (title, html, buttons, onPick) => openPanel(`<div class="howto"><h2>${esc(title)}</h2>${html}<div class="row">${buttons ? buttons.map(([k, label, gold]) => `<button class="${gold ? 'gold' : ''}" data-action="ipick" data-v="${k}">${label}</button>`).join('') : '<button class="gold" data-action="close">Got it</button>'}</div></div>`,
    (act, ds) => { if (act !== 'ipick') return; const msg = onPick ? onPick(ds.v) : ''; closePanel(); if (msg) toast(msg, 6000); }),
  buyGear: () => { const r = music.buyGear(); if (r.ok && R.interiorKind === 'home') rebuildHome(); saveNow('gear'); return r; },
});
// What the player should be doing for their job right now (for the intro card), or null when off the clock.
function workGuide() {
  const s = game.state, j = s.job; if (!j || crime.inPrison() || !R.city) return null;
  const place = R.theme.work[j.id], t = j.task, exitT = () => { const ex = R.interior && R.interior.points.find((q) => q.kind === 'exit'); return ex ? { x: ex.x, z: ex.z, inside: true } : null; };
  const door = () => { if (R.interior) return exitT(); const d = R.city.interactables.find((i) => i.target === 'work' && i.job === j.id); return d ? { x: d.x, z: d.z } : null; };
  if (miniOpen()) return { kind: 'minigame', place };
  if (t) {
    const end = cal.formatTime(t.endMinute), v = drive.vanPos(), inVan = drive.driving() && drive.vehicle().car.company;
    const timer = t.phase === 'return' ? (t.called ? '⚠ manager called' : '') : t.left > 0 ? `⏱ ${Math.ceil(t.left)}s` : '⏱ LATE';
    const vanT = v && !v.other ? { x: v.x, z: v.z } : null;
    const vanAway = vanT && !inVan && !R.interior ? Math.round(Math.hypot(vanT.x - R.player.pos.x, vanT.z - R.player.pos.z)) : null;
    if (R.interior) return { timer, vanAway, kind: t.phase === 'return' ? 'return' : 'getvan', place, end, target: exitT(), called: !!t.called };
    if (t.phase === 'return') return inVan || !vanT ? { timer, vanAway, kind: 'return', place, end, called: !!t.called, target: { x: t.x, z: t.z } } : { timer, vanAway, kind: 'backinvan', place, end, returning: true, target: vanT };
    if (inVan) return { timer, vanAway, kind: 'drive', place, end, target: { x: t.x, z: t.z } };
    if (!t.drops && vanT && Math.hypot(vanT.x - R.player.pos.x, vanT.z - R.player.pos.z) < 40 && Math.hypot(t.x - R.player.pos.x, t.z - R.player.pos.z) > 40) return { timer, vanAway, kind: 'getvan', place, end, target: vanT };
    const near = Math.hypot(t.x - R.player.pos.x, t.z - R.player.pos.z) < 45;
    if (t.cargo && near && t.carry !== t.pkg && vanT) { const rr = vanRear(); return { timer, vanAway, kind: 'unload', pkg: t.pkg, holding: t.carry, place, end, target: rr || vanT }; }
    if (near || !vanT) return { timer, vanAway, kind: 'drop', pkg: t.pkg, place, end, target: { x: t.x, z: t.z } };
    return { timer, vanAway, kind: 'backinvan', place, end, target: vanT };
  }
  if (j.shiftDay === cal.dayIndex()) return null;   // between clocking in and the shift screen
  const sh = jobs.nextShift(); if (!sh || sh.day !== cal.dayIndex()) return null;
  const now = cal.totalMinutes();
  if (now >= sh.start) return { kind: 'clockin', place, start: cal.formatTime(sh.start), target: door() };
  if (now >= sh.start - 60) return { kind: 'soon', place, start: cal.formatTime(sh.start), target: door() };
  return null;
}
life.initLife({ jobHowTo: (id) => jobHowTo(id), travel: travelTo, homeChanged, sleepHere, save: () => saveNow('life'), music: () => music_(atStudio()), sim: () => music_(atStudio(), 'sim'), industry: () => openIndustry(), song: (id) => music_(atStudio(), 'edit', id) });
fun.initFun({
  toast, save: () => saveNow('moment'), walkUp: (c, o) => street.walkUp(c, o), rob: () => street.startMugging(), streetBattle: (id) => stage.streetBattle(id),
  startTalk: (p) => { R.talking = p; }, stopTalk: () => { R.talking = null; },
  free: () => funFree(), flash: () => { const f = document.createElement('div'); f.className = 'camflash'; document.body.appendChild(f); setTimeout(() => f.remove(), 500); },
  met: (r) => toast(`${r.name} is your rival now.`, 4000),
  offerQuit: () => { const j = game.state.job; if (!j || j.task || j.van) return; openPanel(`<h2>Quit your job?</h2><p>Your music made more this week than ${esc(jobs.JOBS[j.id].title.toLowerCase())} pays. You can go full time as a rapper now, or keep the extra money coming in.</p><div class="row"><button class="gold" data-action="quit">Quit and go full time</button><button data-action="close">Keep the job for now</button></div>`, (a) => { if (a !== 'quit') return; const t = jobs.JOBS[j.id].title; jobs.quit(); closePanel(); bus.emit('journal', { icon: '🎉', text: `You quit your job (${t.toLowerCase()}) to rap full time.` }); celebrateBig({ tag: 'Full time', title: 'FULL-TIME RAPPER', sub: 'No more clocking in.', lines: ['Your days are yours now.'] }); saveNow('quit'); }); },
});
// Nothing else going on: outside, on foot, not wanted, hurt, working or in the intro.
function funFree() { const s = game.state; return !!s && !R.interior && !drive.driving() && !panelOpen() && !miniOpen() && !dialogOpen() && !cargoOpen() && !celebrating() && crime.wanted() === 0 && !street.playerLocked() && !R.talking && (!s.intro || s.intro.done) && !workGuide() && !R.peds.list.some((p) => p.hostile && p.state !== 'dead'); }
// A head shot of your character for the menus, redrawn only when your look changes.
let faceKey = '', faceUrl = '';
menus.setPortrait(() => {
  const s = game.state, k = JSON.stringify(s.player.appearance); if (k === faceKey) return faceUrl; faceKey = k;
  try {
    const N = 192, rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 }); 
    const av = buildAvatar(s.player.appearance, { shadows: false }), h = av.userData.height, cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20), old = cAvatar && cAvatar.visible;
    if (cAvatar) cAvatar.visible = false; av.userData.animate(0.016, 0); av.rotation.y = 0.35; cScene.add(av);
    cam.position.set(0, h * 0.93, 1.75); cam.lookAt(0, h * 0.9, 0);
    renderer.setRenderTarget(rt); renderer.render(cScene, cam); const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); renderer.setRenderTarget(null);
    cScene.remove(av); if (cAvatar) cAvatar.visible = old; rt.dispose();
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N * 4; x += 4) { const a = ((N - 1 - y) * N * 4) + x, b = y * N * 4 + x; for (let q = 0; q < 3; q++) { const v = px[a + q] / 255; im.data[b + q] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); } im.data[b + 3] = 255; }
    g.putImageData(im, 0, 0); faceUrl = c.toDataURL('image/png');
  } catch (e) { renderer.setRenderTarget(null); faceUrl = ''; }
  return faceUrl;
});

// Music screens. Buying home gear rebuilds the room so the gear appears.
// Pressing N opens the music screens for wherever you are (home setup if you're home with gear, else phone).
function atStudio() { return R.interiorKind === 'home' && music.hasGear() ? 'home' : 'phone'; }
// At a studio (or your home desk), open straight to the newest song that still needs recording.
function latestUnrecorded() { const x = (music.ensureMusic().songs || []).filter((q) => !q.recorded && !q.imported && !q.releaseId).slice(-1)[0]; return x ? x.id : null; }
function music_(place, view, songId) {
  bus.emit('uiOpened', 'music');
  openStudio(place, { view, songId, theme: R.theme, industry: () => openIndustry(), onChange: (what) => { if (what === 'gear' && R.interiorKind === 'home') rebuildHome(); } });
}
function rebuildHome() { const p = { x: R.player.pos.x, z: R.player.pos.z }, ry = R.player.rotY; scene.remove(R.interior.group); enterInterior('home', true); R.player.place(p.x, 0, p.z, ry); }
function sleep() {
  const s = game.state, h = cal.hour(cal.totalMinutes());
  if (s.needs.energy > 75 && h > 7 && h < 20) { toast('You\'re not tired yet. Sleep when energy is low or after 8 PM.'); return; }
  const slept = cal.skipTo(8);
  restore('energy', 100); R.lowEnergyWarned = false;
  saveNow('sleep');
  toast(`You slept ${Math.round(slept / 60)} hours. ${cal.formatDate()}, 8:00 AM.`, 4000);
}

// ---------------- day jobs ----------------
// Shifts run on a fixed weekly schedule (jobs.js). A big banner marks the start and end of every shift.
function shiftBanner(title, sub, tone = 'gold', ms = 3800) {
  const el = $('shiftBanner'); el.className = `sb-${tone}`; el.innerHTML = `<b>${esc(title)}</b><span>${esc(sub)}</span>`;
  clearTimeout(shiftBanner.t); shiftBanner.t = setTimeout(() => el.classList.add('hidden'), ms);
}
// A quick how-to before your first shift at each job (and any time from the Work app).
function jobHowTo(id, then) {
  const J = jobs.JOBS[id], s = game.state;
  openPanel(`<div class="howto"><h2>How to work: ${esc(J.title)}</h2><p><b>${esc(R.theme.work[id])}</b> · ${esc(jobs.scheduleText(id))}, weekends off</p>
    <ol>${jobs.HOWTO[id].map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
    <p class="hint">Your shift times are in the <b>Work</b> app on your phone. You'll get a reminder an hour before each shift.</p>
    <div class="row"><button class="gold" data-action="go">${then ? 'Got it — start the shift' : 'Got it'}</button></div></div>`, (act) => {
    if (act !== 'go') return;
    (s.jobTips ||= {})[id] = true; closePanel(); if (then) then();
  });
}
function openJob(id) {
  const s = game.state, J = jobs.JOBS[id], place = R.theme.work[id], j = s.job;
  const mine = j && j.id === id;
  const pay = id === 'delivery' ? `${money(J.perDrop + (mine ? j.level * jobs.RAISE : 0))} per drop + tips` : `${money(J.wage + (mine ? j.level * jobs.RAISE : 0))}/hour · ${J.hours}-hour shifts`;
  const st = mine ? jobs.shiftStatus() : null, t = mine && j.task;
  const vanHere = t && t.phase === 'return' && vanAtDepot();
  let action = '';
  if (t) action = t.phase === 'return'
    ? `<p class="hint">${vanHere ? 'The van is back. Clock out to get paid.' : 'Bring the van back and park it out front to clock out.'}</p><div class="row">${vanHere ? '<button class="gold" data-action="clockout">Clock out</button>' : ''}<button class="ghost" data-action="close">Leave</button></div>`
    : `<p>You're on a delivery shift until ${cal.formatTime(t.endMinute)}.</p><div class="row"><button class="ghost" data-action="endEarly">End the shift early</button><button class="ghost" data-action="close">Leave</button></div>`;
  else if (mine) action = `${st.ok ? `<p class="hint">${st.late ? `You're ${st.late} minutes late. Clock in now.` : 'Your shift is starting. Clock in.'}</p>` : `<p class="hint">${esc(st.why)}</p>`}
    <div class="row">${st.ok ? `<button class="gold" data-action="start">${s.jobTips && s.jobTips[id] ? 'Clock in' : 'Clock in (quick how-to first)'}</button>` : st.early && st.wait <= 120 ? `<button class="gold" data-action="wait">Wait for your shift (${st.wait} min)</button>` : ''}<button class="ghost" data-action="howto">How this job works</button><button class="ghost" data-action="quit">Quit job</button><button class="ghost" data-action="close">Leave</button></div>`;
  const body = mine
    ? `<div class="list"><div class="item"><div><b>Your schedule</b><small>${esc(jobs.scheduleText(id))} · next: ${esc(jobs.shiftLabel(jobs.nextShift()) || 'none')}</small></div></div>
       <div class="item"><div><b>You work here</b><small>${j.shifts} shifts · ${money(j.earned)} earned · rating ${j.rating}/100${j.missStreak ? ` · ${j.missStreak} missed in a row (${jobs.MISSES_TO_FIRE} and you're fired)` : ''} · next raise after ${jobs.RAISE_EVERY - (j.goodShifts % jobs.RAISE_EVERY)} more good shifts</small></div></div></div>${action}`
    : j ? `<p>You already work as a ${esc(jobs.JOBS[j.id].title.toLowerCase())} at ${esc(R.theme.work[j.id])}. Quit that job first to work here.</p><div class="row"><button class="ghost" data-action="close">Leave</button></div>`
    : `<p class="hint">Schedule: ${esc(jobs.scheduleText(id))}. Miss ${jobs.MISSES_TO_FIRE} shifts in a row and you're fired.</p><div class="row"><button class="gold" data-action="apply">Apply</button><button class="ghost" data-action="close">Leave</button></div>`;
  openPanel(`<h2>${esc(place)}</h2><p><b>${esc(J.title)}</b> · ${esc(pay)}</p><p>${esc(J.blurb)}</p>${body}`, (act) => {
    if (act === 'apply') { const r = jobs.apply(id); toast(r.msg, 7000); saveNow('job'); return openJob(id); }
    if (act === 'quit') { if (s.job && s.job.task) { if (s.job.van) return toast('Bring the van back before you quit.'); endDelivery(); } toast(jobs.quit()); saveNow('job'); return openJob(id); }
    if (act === 'howto') { closePanel(); return jobHowTo(id, () => openJob(id)); }
    if (act === 'endEarly') { closePanel(); return toReturnPhase(true); }
    if (act === 'clockout') { closePanel(); return endDelivery(); }
    if (act === 'wait') { const w = jobs.shiftStatus(); if (!w.early) return openJob(id); cal.advance(w.wait); toast(`You waited ${w.wait} minutes. It's ${cal.formatTime()}.`); return openJob(id); }
    if (act === 'start') {
      const w = jobs.shiftStatus(); if (!w.ok) return openJob(id);
      if (!(s.jobTips && s.jobTips[id])) { closePanel(); return jobHowTo(id, () => openJob(id)); }
      closePanel(); s.job.shiftDay = w.shift.day;
      if (w.late) { s.job.rating = Math.max(0, s.job.rating - 4); }
      shiftBanner('SHIFT STARTED', `${J.title} · ${place} · ${cal.formatTime(w.shift.start)} – ${cal.formatTime(w.shift.end)}${w.late ? ` · ${w.late} min late` : ''}`);
      const done = (res) => {
        const hrs = Math.max(0, (w.shift.end - cal.totalMinutes()) / 60);
        const r = jobs.finishShift({ ...res, hoursPassed: hrs });
        shiftBanner('SHIFT OVER', `${cal.formatTime()} · earned ${money(r.pay)}`, 'green', 4500); toast(r.msg, 6500); saveNow('shift');
      };
      if (id === 'delivery') return startDelivery(w.shift);
      setTimeout(() => { if (id === 'restaurant') runRestaurant(place, done); else runRetail(place, done); }, 1400);
    }
  });
}
// Delivery shifts are played in the city: drive the company van to a door and drop the package before the timer runs out.
let dropMarker = null;
const depotIt = () => R.city && R.city.interactables.find((i) => i.target === 'work' && i.job === 'delivery');
function vanAtDepot() { const v = drive.vanPos(), d = depotIt(); return !!(v && !v.other && d && Math.hypot(v.x - d.x, v.z - d.z) < 18); }
function startDelivery(sh) {
  const s = game.state, d = depotIt(), sp = drive.curbSpot(d.x, d.z);
  s.job.task = { phase: 'deliver', endMinute: sh.end, drops: 0, onTime: 0, tips: 0, cargo: [], carry: null };
  loadVan(s.job.task, 9);
  s.job.van = { id: 'workvan', company: true, model: 'workvan', color: '#f3efe6', fuel: 80, condition: 100, miles: 0, mods: {}, pos: { x: sp.x, z: sp.z, ry: sp.ry }, cityId: s.cityId };
  drive.refreshVan(); nextDrop();
  toast('Your work van is parked out front. Hop in and follow the orange marker.', 5000); saveNow('shift');
}
// Boxes in the back of the van, each with a package number and the neighborhood it's going to.
function loadVan(t, n) {
  t.cargo ||= []; const areas = [...new Set(R.city.doors.map((d) => d.d).filter(Boolean))];
  cargo.load(t.cargo, n, cargo.freshNums(t.cargo, n), areas.length ? areas : ['Local']);
}
function nextDrop() {
  const t = game.state.job.task, px = R.player.pos.x, pz = R.player.pos.z;
  if (!t.cargo) { t.cargo = []; t.carry = null; }
  if (t.cargo.filter((b) => !b.gone).length < 2) loadVan(t, 6);
  const cands = R.city.doors.filter((d) => { const dist = Math.hypot(d.x - px, d.z - pz); return dist > 90 && dist < 300; });
  const d = cands[Math.floor(Math.random() * cands.length)] || R.city.doors[0];
  const dist = Math.hypot(d.x - px, d.z - pz);
  Object.assign(t, { x: d.x, z: d.z, district: d.d, limit: Math.round(dist / 6 + 30), left: Math.round(dist / 6 + 30) });
  const pool = t.cargo.filter((b) => !b.gone && b.num !== t.carry), pk = pool[Math.floor(Math.random() * pool.length)];
  t.pkg = pk.num; pk.area = d.d || pk.area;
  showDropMarker();
}
function showDropMarker() {
  const t = game.state.job && game.state.job.task;
  if (dropMarker) { dropMarker.removeFromParent(); dropMarker = null; }
  if (!t || !R.city) return;
  dropMarker = new THREE.Group();
  const col = t.phase === 'return' ? 0x3a7bd5 : 0xf2a20c;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 40, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 20; dropMarker.add(beam);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col }));
  ring.position.y = 0.2; dropMarker.add(ring);
  dropMarker.position.set(t.x, 0, t.z); R.city.group.add(dropMarker);
}
function deliverDrop() {
  const s = game.state, t = s.job.task;
  if (t.cargo && t.carry !== t.pkg) { toast(t.carry != null ? `You're holding #${t.carry}. This door needs package #${t.pkg}: swap it in the back of the van.` : `Grab package #${t.pkg} from the back of the van first.`, 3500); return; }
  if (t.cargo) { const b = t.cargo.find((x) => x.num === t.carry && !x.gone); if (b) b.gone = true; t.carry = null; t.cargo = t.cargo.filter((x) => !x.gone); }
  t.drops++; const onTime = t.left > 0; if (onTime) t.onTime++;
  const tip = onTime ? Math.max(1, Math.round((t.left / t.limit) * 10)) : 0; s.stats.drops = (s.stats.drops || 0) + 1; t.tips += tip;
  toast(onTime ? `Delivered! +${money(jobs.wageOf())}${tip ? ` and ${money(tip)} tip` : ''}` : `Delivered late. +${money(jobs.wageOf())}, no tip.`);
  if (cal.totalMinutes() >= t.endMinute) return toReturnPhase(false);
  nextDrop(); saveNow('drop');
}
// Shift time is up (or you ended early): take the van back to the depot.
function toReturnPhase(early) {
  const s = game.state, t = s.job && s.job.task; if (!t || t.phase === 'return') return;
  if (!s.job.van) return endDelivery();   // a shift from an old save, played on foot
  const d = depotIt(); Object.assign(t, { phase: 'return', x: d.x, z: d.z, district: R.city.districtAt(d.x, d.z), endedEarly: early, returnBy: cal.totalMinutes() });
  showDropMarker();
  shiftBanner(early ? 'SHIFT ENDED EARLY' : 'SHIFT OVER', `Bring the van back to ${R.theme.work.delivery} to clock out`, 'blue', 5000);
  saveNow('shift');
}
function endDelivery() {
  const s = game.state, t = s.job && s.job.task; if (!t) return;
  s.job.task = null; if (dropMarker) { dropMarker.removeFromParent(); dropMarker = null; }
  drive.removeVan(); s.job.van = null;
  let perf = t.drops ? (t.onTime / t.drops) * Math.min(1, t.drops / 6) : 0;
  if (t.called) { perf *= 0.5; s.job.rating = Math.max(0, s.job.rating - 10); }
  const r = jobs.finishShift({ performance: perf, tips: t.tips, drops: t.drops, hoursPassed: 0 });
  shiftBanner('CLOCKED OUT', `${t.drops} drops · earned ${money(r.pay)}`, 'green', 4500);
  toast(`${t.called ? 'Your manager is not happy the van came back late. ' : ''}${r.msg}`, 6500); saveNow('shift');
}
// The van's back doors, when it's parked here (the cargo area faces backward).
function vanRear() {
  const v = game.state.job && game.state.job.van, vp = drive.vanPos(); if (!v || !vp || vp.other || vp.driving || R.interior) return null;
  const ry = v.pos.ry || 0, back = 5.4 / 2 + 0.7; return { x: vp.x - Math.sin(ry) * back, z: vp.z - Math.cos(ry) * back };
}
function openVanBack() {
  const t = game.state.job && game.state.job.task; if (!t || !t.cargo) return;
  openCargo(t, { want: t.pkg, area: t.district,
    onTake: (num) => { toast(`Got package #${num}. Take it to the door under the orange beam.`, 3500); saveNow('cargo'); },
    onClose: () => { saveNow('cargo'); } });
}
// A box in your arms while you walk it to the door.
let carried = null;
function updateCarry() {
  const t = game.state && game.state.job && game.state.job.task, P = R.player && R.player.avatar.userData.pose;
  const show = !!(t && t.carry != null && !drive.driving() && !R.interior && !cargoOpen());
  if (P) P.carry = show;
  if (!show) { if (carried) carried.visible = false; return; }
  const b = t.cargo && t.cargo.find((x) => x.num === t.carry);
  if (!carried || carried.userData.num !== t.carry) {
    if (carried) { carried.removeFromParent(); carried.geometry.dispose(); }
    const d = b ? b.dims : [0.4, 0.3, 0.4];
    carried = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.55, d[0]), Math.min(0.4, d[1]), Math.min(0.45, d[2])), new THREE.MeshStandardMaterial({ color: '#c89b62', roughness: 0.9 }));
    carried.userData.num = t.carry; scene.add(carried);
  }
  carried.visible = true;
  const ry = R.player.rotY ?? R.player.avatar.rotation.y;
  carried.position.set(R.player.pos.x + Math.sin(ry) * 0.42, R.player.pos.y + 1.02, R.player.pos.z + Math.cos(ry) * 0.42); carried.rotation.y = ry;
}
function vanGone(reason) {   // wrecked, or the police took it back
  const s = game.state, t = s.job && s.job.task;
  if (dropMarker) { dropMarker.removeFromParent(); dropMarker = null; }
  drive.removeVan(); if (s.job) { s.job.van = null; s.job.task = null; }
  return t;
}
bus.on('vanWrecked', () => {
  const s = game.state, t = vanGone(); if (!s.job) return;
  transact(-250, 'Damage to the company van'); s.job.rating = Math.max(0, s.job.rating - 20);
  const r = jobs.finishShift({ performance: 0.1, tips: 0, drops: t ? t.drops : 0, hoursPassed: 0 });
  shiftBanner('VAN WRECKED', `The company towed it and docked you ${money(250)}`, 'red', 5000); toast(r.msg, 6000); saveNow('shift');
});
function updateDelivery(dt, paused) {
  const el = $('task'), s = game.state, j = s.job, t = j && j.task;
  if (!t) { el.classList.toggle('hidden', !updateShiftHint(el)); return; }
  t.phase ||= 'deliver';
  const now = cal.totalMinutes();
  if (t.phase === 'deliver') {
    if (!paused) t.left -= dt;
    if (now >= t.endMinute) toReturnPhase(false);
  }
  if (t.phase === 'return') {
    if (vanAtDepot() && !drive.driving()) { toast('Van returned. Go inside the depot to clock out, or keep it parked here.', 3500); endDelivery(); return; }
    // overdue: the manager calls 30 minutes after the shift, the police get called 24 hours after that
    if (!t.called && now > t.endMinute + 30) { t.called = now; shiftBanner('📞 YOUR MANAGER', '"Where\'s the van? Bring it back to the depot now."', 'red', 6000); toast(`Your manager called: bring the van back to ${R.theme.work.delivery}. If it's not back in 24 hours, they're calling the police.`, 8000); saveNow('vancall'); }
    if (t.called && now > t.called + 1440) {
      vanGone(); s.job = null;
      if (drive.driving()) drive.exit(true);
      crime.startPrison(2); enterInterior('prison');
      shiftBanner('ARRESTED', 'Your job reported the van stolen. 2 days in prison.', 'red', 6000);
      toast('The company reported the van stolen. You lost the job and got 2 days in prison.', 8000); saveNow('vanarrest'); return;
    }
  }
  const d = R.interior ? null : Math.round(Math.hypot(t.x - R.player.pos.x, t.z - R.player.pos.z));
  const mins = Math.max(0, Math.round(t.endMinute - now));
  el.classList.remove('hidden');
  el.innerHTML = t.phase === 'return'
    ? `Bring the van back to ${esc(R.theme.work.delivery)}${d != null ? ` · ${d} m` : ''}<br><small>${t.called ? `<span class="late">Manager called. Police in ${Math.max(0, Math.round((t.called + 1440 - now) / 60))}h</span>` : `Shift over at ${cal.formatTime(t.endMinute)} · ${t.drops} drops`}</small>`
    : `Deliver to ${esc(R.theme.districts[t.district] || '')}${d != null ? ` · ${d} m` : ''} · <span class="${t.left < 0 ? 'late' : ''}">${t.left > 0 ? Math.ceil(t.left) + 's' : 'LATE'}</span><br><small>${t.drops} drops · shift ends ${cal.formatTime(t.endMinute)} (${Math.floor(mins / 60)}h ${mins % 60}m)</small>`;
}
// Upcoming-shift line at the top of the screen (2 hours before, until the start window closes), plus reminders.
function updateShiftHint(el) {
  const s = game.state, j = s.job; if (!j || crime.inPrison()) return false;
  const sh = jobs.nextShift(); if (!sh) return false;
  const now = cal.totalMinutes(), d = cal.dayIndex(), place = R.theme.work[j.id];
  if (sh.day !== d || now < sh.start - 120) return false;
  if (now >= sh.start - 60 && j.remindDay !== d) { j.remindDay = d; toast(`Reminder: your ${jobs.JOBS[j.id].title.toLowerCase()} shift at ${place} starts at ${cal.formatTime(sh.start)}.`, 6000); }
  if (now >= sh.start && j.nagDay !== d) { j.nagDay = d; shiftBanner('YOUR SHIFT HAS STARTED', `Get to ${place} and clock in by ${cal.formatTime(sh.start + jobs.START_WINDOW)}`, 'blue', 5000); }
  const m = Math.round(sh.start - now);
  el.innerHTML = now < sh.start ? `Shift at ${esc(place)} · ${cal.formatTime(sh.start)}<br><small>starts in ${m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`}</small>` : `<span class="late">Your shift started at ${cal.formatTime(sh.start)}</span><br><small>Clock in at ${esc(place)} by ${cal.formatTime(sh.start + jobs.START_WINDOW)}</small>`;
  return true;
}
bus.on('newDay', () => { const s = game.state; if (!s || !s.job) return; const out = jobs.checkMissed(!!game.simming); for (const m of out) toast(m, 7000); });

// ---------------- dialogue ----------------
function startTalk(ped) {
  R.talking = ped;
  const c = ped.c, k = talk.contactOf(c);
  renderTalk(talk.greeting(c), null);
}
function renderTalk(line, delta) {
  const c = R.talking.c, k = talk.contactOf(c);
  const meta = k ? `${talk.relationshipLabel(k.friendship)} · friendship ${k.friendship} · ${c.job}` : 'Stranger';
  const d = delta ? `<span style="color:${delta > 0 ? '#9cff8a' : '#ff8a80'}"> (${delta > 0 ? '+' : ''}${delta} friendship)</span>` : '';
  openDialog(`<div class="who">${esc(k ? c.name : 'Stranger')}</div><div class="meta">${esc(meta)}</div><div class="say">“${esc(line)}”${d}</div>
    <div class="opts">${talk.options(c).map((o, i) => `<button data-opt="${o.id}">${i + 1}. ${esc(o.text)}</button>`).join('')}</div>`, (opt) => {
    const r = talk.respond(c, opt);
    if (r.end) { closeDialog(); R.talking = null; toast(r.text); return; }
    renderTalk(r.text, r.delta);
  });
}
addEventListener('keydown', (e) => {
  if (!dialogOpen()) return;
  const n = Number(e.key); if (n >= 1 && n <= 9) { const b = $('dialog').querySelectorAll('[data-opt]')[n - 1]; if (b) b.click(); }
});

// ---------------- panels: map/taxi, shop, bag, menu ----------------
// ---- fast travel: jump to any door you've already been through in this city ----
const FT_PINS = { realty: ['$', '#2ad17a'], hotel: ['Z', '#2ad17a'], furniture: ['F', '#2ad17a'], gas: ['G', '#d9762b'], mechanic: ['M', '#7b8494'], hospital: ['+', '#e8322b'], police: ['P', '#3a7bd5'], prop: ['P', '#c79a12'] };
function ftPin(i) { const K = MAP_KEYS.find((q) => q[0] === mapKind(i)); return K ? [K[1], K[2]] : FT_PINS[i.target] || ['•', '#7b8494']; }
function ftName(i) { return i.mine ? 'Home' : i.target === 'store' ? '24/7 Store' : i.target === 'prop' ? 'Your other place' : i.name || i.label.replace(/ — .*/, ''); }
function ftBlock() {
  if (crime.inPrison()) return "You're locked up.";
  const j = game.state.job; if (j && (j.task || j.van)) return j.task && j.task.phase !== 'return' ? "You're on the clock. Finish your shift first." : 'Bring the work van back first.';
  if (crime.wanted() > 0) return 'Lose the cops first.';
  if (street.underFire()) return 'Not in the middle of a fight.';
  return '';
}
function fastTravel(it) {
  const why = ftBlock(); if (why) { toast(`Can't fast travel. ${why}`); return; }
  const s = game.state; closePanel();
  if (R.interior) exitInterior();
  const car = drive.driving() ? drive.vehicle().car : null; if (car) drive.exit(true);
  const mins = ft.travelMinutes(Math.hypot(it.x - R.player.pos.x, it.z - R.player.pos.z));
  if (car) { const sp = drive.curbSpot(it.x, it.z); car.pos = { x: sp.x, z: sp.z, ry: sp.ry }; }   // what you were driving comes along
  closeDialog(); R.talking = null; R.peds.clear(); R.traffic.clear(); street.clearStreet();
  drive.refreshParked(); drive.refreshVan();
  const x = it.x + Math.sin(it.ry) * 0.6, z = it.z + Math.cos(it.ry) * 0.6;
  R.player.place(x, R.city.groundY(x, z), z, it.ry); R.cam.dist = 5.5; R.cam.pitch = 0.32; R.cam.snap(R.player.pos, it.ry + Math.PI);
  s.player.pos = { x, y: 0, z };
  cal.advance(mins);
  toast(`${ftName(it)}: ${mins} min later${car ? '. Your ride is parked out front' : ''}.`);
  saveNow('fasttravel');
}
function openMap(taxi = false) {
  bus.emit('uiOpened', 'map');
  const s = game.state, outdoors = !R.interior;
  const at = outdoors ? R.player.pos : (s.player.cityPos || homeDoor()), px = at.x, pz = at.z;   // indoors: the door you came in by
  ft.seedVisited(R.city.interactables);
  const spots = R.city.interactables.filter((i) => ft.isVisited(i) && !(i.venue === 'celebparty' && !night.invitedTonight())).map((i) => ({ i, dist: Math.hypot(i.x - px, i.z - pz) })).sort((a, b) => (b.i.mine ? 1 : 0) - (a.i.mine ? 1 : 0) || a.dist - b.dist);
  const ftSub = (q) => `${esc(R.theme.districts[R.city.districtAt(q.i.x, q.i.z)] || '')} · ${ft.travelMinutes(q.dist)} min`, ftWhy = ftBlock();
  const ftHtml = `<div class="markbar ftbar"><h3 style="margin-top:14px">Fast travel</h3><p class="muted" style="margin:4px 0 8px">${ftWhy ? `<b style="color:#ff8a80">${ftWhy}</b>` : `Free, to anywhere you've been inside. ${isTouch ? 'Tap' : 'Click'} a place here, or a pin with a gold ring on the map. New places show up after you go in once.`}</p>
      <div class="row tight">${spots.map((q, n) => { const [l, c] = ftPin(q.i), hereNow = outdoors && q.dist < 6; return `<button class="mk ft" data-action="ft" data-n="${n}" ${ftWhy || hereNow ? 'disabled' : ''}><i style="background:${c}">${l}</i><span>${esc(ftName(q.i))}<small>${hereNow ? "You're here" : ftSub(q)}</small></span></button>`; }).join('')}</div></div>`;
  const here = outdoors ? R.city.districtAt(px, pz) : null;
  const dests = Object.entries(TAXI_STANDS).map(([d, [bx, bz]]) => {
    const c = blockCenter(bx, bz); const dist = Math.hypot(c.x - px, c.z - pz);
    return { d, dist, fare: Math.round(6 + dist * 0.035), mins: Math.round(4 + dist / 120 * 2) };
  });
  const lbl = R.city.interactables.filter((i) => i.target === 'home' && i.mine || i.target === 'store');
  openPanel(`<h2>${esc(R.theme.name)} map</h2><p>${outdoors ? `You're in ${esc(R.theme.districts[here])}.` : 'You\'re indoors.'} ${esc(R.theme.scene)}.</p>
    <div class="mapwrap"><canvas id="bigmap" width="520" height="520"></canvas><div id="ftPick" class="hidden"></div>${Object.entries(TAXI_STANDS).map(([d, [bx, bz]]) => { const c = blockCenter(bx, bz); const [x, y] = R.city.toMap(c.x, c.z, 100); return `<div class="dlabel" style="left:${x}%;top:${y}%">${esc(R.theme.districts[d])}</div>`; }).join('')}</div>
    <div class="maplegend">${MAP_KEYS.filter(([k]) => R.city.interactables.some((i) => mapKind(i) === k)).map(([k, letter, col, name]) => `<span><i style="background:${col}">${letter}</i>${name}</span>`).join('')}<span><i style="background:#3ad1ff">•</i>You</span><span><i style="background:${WAY_COLOR}">◆</i>Your marker</span>${drive.parkedPos() ? '<span><i style="background:#5fb0ff">🚗</i>Your car</span>' : ''}${drive.vanPos() ? '<span><i style="background:#fff;color:#111">🚐</i>Work van</span>' : ''}${s.job && s.job.task ? '<span><i style="background:#f2a20c">!</i>Delivery</span>' : ''}</div>
    ${ftHtml}
    <div class="markbar"><p class="muted" style="margin:6px 0">${isTouch ? 'Tap' : 'Click'} anywhere on the map to drop a <b style="color:${WAY_COLOR}">◆ marker</b>, then follow the pink beam. ${isTouch ? 'Tap' : 'Click'} it again to remove it. Or mark the nearest:</p>
      <div class="row tight">${MAP_KEYS.filter(([k]) => k !== 'home' && R.city.interactables.some((i) => mapKind(i) === k)).map(([k, letter, col, name]) => `<button class="mk" data-action="marknear" data-k="${k}"><i style="background:${col}">${letter}</i>${name}</button>`).join('')}${R.city.interactables.some((i) => mapKind(i) === 'home') ? `<button class="mk" data-action="marknear" data-k="home"><i style="background:#ffd23f;color:#111">H</i>Home</button>` : ''}<button class="ghost" data-action="clearmark" id="clearMark" ${waypoint() ? '' : 'hidden'}>Clear marker</button></div></div>
    <h3 style="margin-top:14px">Take a taxi</h3>${outdoors ? '' : '<p>Go outside to call a taxi.</p>'}
    <div class="list">${dests.map((t) => `<div class="item"><div><b>${esc(R.theme.districts[t.d])}</b> <small>${esc(DISTRICT_INFO[t.d].label)} · ${Math.round(t.dist)} m · ~${t.mins} min</small></div><button data-action="taxi" data-d="${t.d}" ${!outdoors || t.d === here ? 'disabled' : ''}>${t.d === here ? 'You\'re here' : money(t.fare)}</button></div>`).join('')}</div>
    <div class="row"><button class="ghost" data-action="close">Close</button></div>`, (act, ds) => {
    if (act === 'marknear') { const K = MAP_KEYS.find((q) => q[0] === ds.k); let best = null, bd = 1e9;
      for (const i of R.city.interactables) if (mapKind(i) === ds.k) { const d = Math.hypot(i.x - px, i.z - pz); if (d < bd) { bd = d; best = i; } }
      if (!best) return; setWaypoint(best.x, best.z, K[3]); drawBig(); toast(`Marker set: ${K[3]}, ${Math.round(bd)} m away. Follow the pink beam.`); return; }
    if (act === 'ft') { fastTravel(spots[+ds.n].i); return; }
    if (act === 'ftmark') { const q = spots[+ds.n]; setWaypoint(q.i.x, q.i.z, ftName(q.i)); $('ftPick').classList.add('hidden'); drawBig(); toast(`Marker set: ${ftName(q.i)}. Follow the pink beam.`); return; }
    if (act === 'clearmark') { clearWaypoint(); drawBig(); toast('Marker removed.'); return; }
    if (act !== 'taxi') return;
    const t = dests.find((x) => x.d === ds.d);
    if (!spend(t.fare, `Taxi to ${R.theme.districts[t.d]}`)) { toast('Not enough cash for the fare.'); return; }
    closePanel();
    const [bx, bz] = TAXI_STANDS[t.d]; const c = blockCenter(bx, bz);
    const x = c.x + 72 / 2 - 2 + 1.5, z = c.z + 72 / 2 - 6 + 2;
    cal.advance(t.mins); s.stats.taxiRides++;
    R.peds.clear(); R.traffic.clear();
    R.player.place(x, CURB, z, Math.PI); R.cam.snap(R.player.pos, 0);
    toast(`Taxi dropped you in ${R.theme.districts[t.d]} — ${money(t.fare)}`);
    saveNow('taxi');
  });
  // draw the big map
  const cv = $('bigmap'), g = cv.getContext('2d');
  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width * 520, v = (e.clientY - r.top) / r.height * 520;
    const w = waypoint(); if (w) { const [wu, wv] = R.city.toMap(w.x, w.z, 520); if (Math.hypot(wu - u, wv - v) < 22) { clearWaypoint(); drawBig(); toast('Marker removed.'); return; } }
    // a gold-ringed pin: offer to fast travel there
    let hit = -1, hd = 16 * 520 / r.width;
    spots.forEach((q, n) => { const [a, b] = R.city.toMap(q.i.x, q.i.z, 520), d = Math.hypot(a - u, b - v); if (d < hd) { hd = d; hit = n; } });
    const pick = $('ftPick');
    if (hit >= 0) { const q = spots[hit], hereNow = outdoors && q.dist < 6;
      pick.innerHTML = `<div><b>${esc(ftName(q.i))}</b><small>${ftWhy || (hereNow ? "You're here" : ftSub(q))}</small></div><button class="gold" data-action="ft" data-n="${hit}" ${ftWhy || hereNow ? 'disabled' : ''}>Go</button><button class="ghost" data-action="ftmark" data-n="${hit}">Mark</button>`;
      const y = R.city.toMap(q.i.x, q.i.z, 100)[1];   // right under the pin, or above it near the bottom edge
      if (y > 70) { pick.style.top = 'auto'; pick.style.bottom = `calc(${100 - y}% + 14px)`; } else { pick.style.bottom = 'auto'; pick.style.top = `calc(${y}% + 14px)`; }
      pick.classList.remove('hidden'); pick.scrollIntoView({ block: 'nearest' }); return; }
    pick.classList.add('hidden');
    const size = R.city.half * 2, x = u / 520 * size - R.city.half, z = v / 520 * size - R.city.half;
    setWaypoint(x, z); drawBig(); toast(`Marker dropped, ${Math.round(Math.hypot(x - px, z - pz))} m away. Follow the pink beam.`);
  });
  drawBig();
  function drawBig() {
  g.drawImage(R.city.mapCanvas, 0, 0, 520, 520);
  const dot = (x, z, col, r = 7) => { const [u, v] = R.city.toMap(x, z, 520); g.fillStyle = col; g.beginPath(); g.arc(u, v, r, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 2; g.stroke(); };
  const pin = (x, z, col, letter) => { const [u, v] = R.city.toMap(x, z, 520); g.fillStyle = col; g.beginPath(); g.arc(u, v, 9, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 2; g.stroke();
    g.fillStyle = col === '#ffd23f' || col === '#ffffff' ? '#111' : '#fff'; g.font = 'bold 11px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, u, v + 0.5); g.textAlign = 'start'; g.textBaseline = 'alphabetic'; };
  for (const i of R.city.interactables) { const k = mapKind(i), K = k && MAP_KEYS.find((q) => q[0] === k); if (K) pin(i.x, i.z, K[2], K[1]); }
  for (const q of spots) { const [l, c] = ftPin(q.i); pin(q.i.x, q.i.z, c, l); const [u, v] = R.city.toMap(q.i.x, q.i.z, 520); g.strokeStyle = '#ffd23f'; g.lineWidth = 3.5; g.beginPath(); g.arc(u, v, 12, 0, 7); g.stroke(); }
  if (s.job && s.job.task) dot(s.job.task.x, s.job.task.z, '#f2a20c', 7);
  for (const [bx, bz] of Object.values(TAXI_STANDS)) { const c = blockCenter(bx, bz); dot(c.x + 34, c.z + 30, '#ffffff', 4); }
  { const c = drive.parkedPos(); if (c) { const [u, v] = R.city.toMap(c.x, c.z, 520); drawCarIcon(g, u, v, '#5fb0ff', 1.4); }
    const vn = drive.vanPos(); if (vn && !vn.other && !vn.driving) { const [u, v] = R.city.toMap(vn.x, vn.z, 520); drawCarIcon(g, u, v, '#ffffff', 1.4); } }
  if (outdoors) dot(px, pz, '#3ad1ff', 8);
  { const w = waypoint(); if (w) { const [u, v] = R.city.toMap(w.x, w.z, 520);
    g.fillStyle = WAY_COLOR; g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.moveTo(u, v); g.bezierCurveTo(u - 13, v - 16, u - 9, v - 30, u, v - 30); g.bezierCurveTo(u + 9, v - 30, u + 13, v - 16, u, v); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(u, v - 21, 4.5, 0, 7); g.fill(); } }
  const cb_ = document.getElementById('clearMark'); if (cb_) cb_.hidden = !waypoint();
  }
}
// What the big map labels, with its letter and color.
const MAP_KEYS = [['home', 'H', '#ffd23f', 'Home'], ['studio', 'R', '#e0457b', 'Recording studio'], ['work', 'J', '#3a7bd5', 'Jobs'], ['stage', '★', '#f2a20c', 'Show stage'],
  ['venue', '♪', '#9b59ff', 'Clubs & venues'], ['battle', 'B', '#2fbf71', 'Rap battles'], ['store', '$', '#e8322b', 'Store'], ['dealer', 'C', '#14a3a3', 'Car dealer']];
function mapKind(i) { if (i.target === 'home' || i.target === 'prop') return i.mine ? 'home' : null; return MAP_KEYS.some((k) => k[0] === i.target) ? i.target : null; }
function openShop() {
  const s = game.state;
  openPanel(`<h2>24/7 Corner Store</h2><p>Cash: <b>${money(s.finances.cash)}</b>. Food goes in your bag — eat it any time.</p>
    <div class="list">${STORE_ITEMS.map((i) => `<div class="item"><div><b>${esc(i.name)}</b><small>${i.hunger ? `Hunger +${i.hunger}` : ''}${i.hunger && i.energy ? ' · ' : ''}${i.energy ? `Energy +${i.energy}` : ''} · you have ${s.inventory[i.id] || 0}</small></div><button data-action="buy" data-id="${i.id}">${money(i.price)}</button></div>`).join('')}</div>
    <div class="row"><button class="ghost" data-action="close">Done</button></div>`, (act, ds) => {
    if (act !== 'buy') return;
    const it = STORE_ITEMS.find((x) => x.id === ds.id);
    if (!spend(it.price, `Store: ${it.name}`)) { toast('Not enough cash.'); return; }
    s.inventory[it.id] = (s.inventory[it.id] || 0) + 1; toast(`Bought ${it.name}`); openShop();
  });
}
function weaponsHtml() {
  const c = cb.ensureCombat(); if (!c.guns.length) return '';
  return `<h3>Weapons</h3><div class="list">${c.guns.map((id) => { const w = { pistol: 'Kestrel 9 pistol', revolver: 'Bulldog .44 revolver', smg: 'Viper compact SMG', shotgun: 'Breaker pump shotgun', rifle: 'Ranger AR rifle' }[id];
    return `<div class="item"><div><b>${w}</b><small>${(c.mags[id] || 0) + (c.ammo[id] || 0)} rounds${(c.street || []).includes(id) ? ' · no paperwork' : ''}</small></div><button data-action="equip" data-id="${id}">Equip</button></div>`; }).join('')}</div>`;
}
function openInventory() {
  const s = game.state;
  openPanel(`<h2>Your bag</h2><p>Energy ${Math.round(s.needs.energy)} · Hunger ${Math.round(s.needs.hunger)} (100 = full)</p>
    <div class="list">${STORE_ITEMS.map((i) => `<div class="item"><div><b>${esc(i.name)}</b><small>× ${s.inventory[i.id] || 0}</small></div><button data-action="eat" data-id="${i.id}" ${s.inventory[i.id] ? '' : 'disabled'}>${i.id === 'drinks' ? 'Drink' : 'Eat'}</button></div>`).join('')}</div>
    <p class="hint">Buy food at any 24/7 Corner Store (red markers on the map).</p>
    ${cui.stashHtml()}${weaponsHtml()}
    <div class="row"><button class="ghost" data-action="close">Close</button></div>`, (act, ds) => {
    if (cui.stashAction(act, ds, !R.interior)) { if (game.state && !game.state.dead) openInventory(); return; }
    if (act === 'equip') { cb.select(ds.id); street.refreshHeld(true); closePanel(); toast(`${cb.weapon().name} out. G to put it away.`, 1500); return; }
    if (act !== 'eat') return;
    const it = STORE_ITEMS.find((x) => x.id === ds.id); if (!s.inventory[it.id]) return;
    s.inventory[it.id]--; restore('hunger', it.hunger); restore('energy', it.energy); openInventory();
  });
}
const MENU_FOOT = '<div class="row pmFoot"><button class="gold" data-action="close">Resume</button><button data-action="v" data-v="backup">Save backup</button><button class="ghost" data-action="quit">Quit to title</button></div><p class="muted vtag">V 0.0.0002</p>';
function openMenu(view = 'main') {
  const s = game.state, p = s.player, vg = p.voiceGender || (p.appearance && p.appearance.gender === 'female' ? 'female' : 'male');
  const genre = (GENRES.find((g) => g[0] === p.genre) || [])[1], pers = (PERSONALITIES.find((x) => x[0] === p.personality) || [])[1];
  const views = {
    main: menus.lifeView({ place: R.theme.name, personality: pers, genre }),
    goals: menus.goalsView(),
    career: `<h3>Your career</h3>
      <div class="list">
        <div class="item"><div><b>Career</b><small>${esc(music.careerTier())} · ${s.music.songs.length} songs · ${s.music.releases.length} releases · ${Math.round(s.career.fans).toLocaleString('en-US')} fans · ${s.career.monthlyListeners.toLocaleString('en-US')} monthly listeners · Rapper Level ${s.career.level || 1} · world rank ${ind.playerRanks().world ? '#' + ind.playerRanks().world.toLocaleString('en-US') : 'counting…'}</small></div><button data-action="industry">Industry</button><button data-action="music">Music</button></div>
        <div class="item"><div><b>Day job</b><small>${s.job ? `${esc(jobs.JOBS[s.job.id].title)} at ${esc(R.theme.work[s.job.id])} · ${s.job.shifts} shifts · ${money(s.job.earned)} earned` : 'None. Workplaces are blue J markers on the map.'}</small></div></div>
        <div class="item"><div><b>Home</b><small>${esc(prop.homeInfo(s).name)}${prop.homeInfo(s).rentWeekly ? ` · rent ${money(prop.homeInfo(s).rentWeekly)}/week, charged Mondays` : ' · owned'}</small></div><button data-action="phone" data-app="homes">Homes</button></div>
        <div class="item"><div><b>Time in the city</b><small>${cal.formatDate()} · day ${cal.dayIndex() + 1} · walked ${(s.stats.metersWalked / 1000).toFixed(1)} km · ${s.stats.taxiRides} taxi rides</small></div></div>
      </div>`,
    people: `<h2>People you've met</h2><div class="list">${Object.values(s.contacts).sort((a, b) => b.friendship - a.friendship).map((k) => `<div class="item"><div><b>${esc(k.name)}</b><small>${esc(talk.relationshipLabel(k.friendship))} · friendship ${k.friendship} · ${esc(k.job)} · ${esc(R.theme.districts[k.district] || k.district)} · talked ${k.talks}×${k.knowsYouRap ? ' · knows you rap' : ''}</small></div></div>`).join('') || '<p>Nobody yet. Walk up to people and press E to talk.</p>'}</div><div class="row"><button data-action="v" data-v="main">Back</button></div>`,
    money: `<h2>Money</h2><p>Cash <b>${money(s.finances.cash)}</b> · Net worth <b>${money(life.netWorth().total)}</b> (property equity ${money(life.netWorth().property)}, businesses ${money(life.netWorth().business)}) · Bills about ${money(life.weeklyBills())}/week</p><div class="list">${s.finances.ledger.slice(-14).reverse().map((l) => `<div class="item"><div>${esc(l.label)}<small>Day ${l.day + 1}</small></div><b style="color:${l.amount < 0 ? '#ff8a80' : '#9cff8a'}">${money(l.amount)}</b></div>`).join('')}</div><div class="row"><button data-action="v" data-v="main">Back</button></div>`,
    guide: `${intro.guideHtml()}<div class="row"><button data-action="v" data-v="main">Back</button><button data-action="introRestart">${s.intro && !s.intro.done ? 'Restart the intro' : 'Replay the intro'}</button></div>`,
    settings: `<h2>Settings</h2><div class="list">
      <div class="item"><div><b>Graphics quality</b><small>Now: ${R.quality}${s.settings.quality === 'auto' ? ' (auto)' : ''}</small></div><div class="chips">${['auto', 'low', 'medium', 'high'].map((q) => `<button data-action="q" data-q="${q}" class="${s.settings.quality === q ? 'on' : ''}">${q}</button>`).join('')}</div></div>
      <div class="item"><div><b>Concert minigame</b><small>Play your shows in the rhythm game (on phones it plays like Piano Tiles; controller A/B/X/Y; keyboard D/F/J/K). Off: shows play themselves from your stage skill.</small></div><button data-action="rGame">${s.settings.rhythmGame === false ? 'Off' : 'On'}</button></div>
      <div class="item"><div><b>Concert rhythm game: easy mode</b><small>Any button hits any lane; only timing matters.</small></div><button data-action="rEasy">${s.settings.rhythmEasy ? 'On' : 'Off'}</button></div>
      <div class="item col"><div><b>Your voice</b><small>The demo voice that reads your bars in the studio. ${esc(VOICE_DESC[p.voice || 'buttery'] || '')}</small></div>
        <div class="chips">${VOICES.map(([k, l]) => `<button class="${(p.voice || 'buttery') === k ? 'on' : ''}" data-action="vVoice" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="chips">${[['male', 'Male'], ['female', 'Female']].map(([k, l]) => `<button class="${vg === k ? 'on' : ''}" data-action="vGender" data-v="${k}">${l} voice</button>`).join('')}</div>
        <div class="chips">${DELIVERY.map(([k, l]) => `<button class="${String(p.voiceRate || 1) === k ? 'on' : ''}" data-action="vRate" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="chips"><button data-action="vHear">▶ Hear this voice</button></div><div class="hint" id="vSetMsg"></div></div>
      <div class="item"><div><b>Rhythm game difficulty</b><small>How many notes come at you</small></div><div class="chips">${['easy', 'normal', 'hard'].map((q) => `<button data-action="rDiff" data-q="${q}" class="${(s.settings.rhythmDiff || 'normal') === q ? 'on' : ''}">${q}</button>`).join('')}</div></div>
      <div class="item"><div><b>Mobile auto-fire</b><small>On phones, your gun fires by itself when the crosshair is on someone shooting at you (like Fortnite mobile).</small></div><button data-action="afire">${s.settings.autoFire !== false ? 'On' : 'Off'}</button></div>
      <div class="item"><div><b>Show sight circles</b><small>Always show how far cops and people can see. When off, you only see circles around cops while you're wanted.</small></div><button data-action="rings">${s.settings.alwaysRings ? 'On' : 'Off'}</button></div>
      <div class="item"><div><b>Invert camera up/down</b></div><button data-action="inv">${s.settings.invertY ? 'On' : 'Off'}</button></div>
      <div class="item"><div><b>Camera sensitivity</b><small>${s.settings.sensitivity.toFixed(1)}×</small></div><div class="chips"><button data-action="sens" data-d="-0.2">−</button><button data-action="sens" data-d="0.2">+</button></div></div>
      </div><p class="hint">Controls — PC: WASD/arrows move, Shift run, Space jump, mouse drag (or double-click to lock) to look, wheel zoom, E interact, Q weapons, G draw/holster, right mouse aim, left mouse fire, R reload, X surrender, M map, N music, K industry, I bag, P phone, Esc menu. Controller: left stick move, right stick look, A interact, B jump, RB/RT run, Y phone, LB bag, View map, Menu pause. Touch: left side stick, drag right side to look, buttons for actions.</p>
      <div class="row"><button data-action="v" data-v="main">Back</button></div>`,
    backup: `<h2>Save backup</h2><p>Your game already autosaves every second on this device (two copies), plus a private cloud copy when available. A backup lets you move your save to another device.</p>
      <textarea id="bk" readonly>${esc(exportSaveText())}</textarea>
      <div class="row"><button data-action="copy">Copy backup</button><button data-action="dl" id="dlBtn">Download file</button><button data-action="import">Import a backup</button><button data-action="v" data-v="main">Back</button></div><p class="hint" id="bkMsg">Last autosave: ${saveStatus.lastSave ? new Date(saveStatus.lastSave).toLocaleTimeString() : '—'}</p>`,
  };
  openPanel(menus.frame(view, views[view] + (view === 'main' || view === 'settings' ? MENU_FOOT : '')), async (act, ds) => {
    if (act === 'v') return openMenu(ds.v);
    if (act === 'music') return music_(atStudio());
    if (act === 'industry') return openIndustry();
    if (act === 'phone') return life.openPhone(ds.app);
    if (act === 'q') { s.settings.quality = ds.q; applyQuality(); return openMenu('settings'); }
    if (act === 'rGame') { s.settings.rhythmGame = s.settings.rhythmGame === false; return openMenu('settings'); }
    if (act === 'vVoice') { s.player.voice = ds.v; saveNow('voice'); return openMenu('settings'); }
    if (act === 'vGender') { s.player.voiceGender = ds.v; saveNow('voice'); return openMenu('settings'); }
    if (act === 'vRate') { s.player.voiceRate = Number(ds.v); saveNow('voice'); return openMenu('settings'); }
    if (act === 'vHear') { const m = document.getElementById('vSetMsg'); previewVoice(s.player.voice || 'buttery', Number(s.player.voiceRate || 1), s.player.artistName, s.player.voiceGender || 'male').catch((e) => { if (m) m.textContent = e.message || 'The voice could not play.'; }); return; }
    if (act === 'introRestart') { intro.restartIntro(); closePanel(); toast('Intro restarted. Follow the tip card.'); return; }
    if (act === 'rEasy') { s.settings.rhythmEasy = !s.settings.rhythmEasy; return openMenu('settings'); }
    if (act === 'rDiff') { s.settings.rhythmDiff = ds.q; return openMenu('settings'); }
    if (act === 'afire') { s.settings.autoFire = s.settings.autoFire === false; return openMenu('settings'); }
    if (act === 'rings') { s.settings.alwaysRings = !s.settings.alwaysRings; return openMenu('settings'); }
    if (act === 'inv') { s.settings.invertY = !s.settings.invertY; applyQuality(); return openMenu('settings'); }
    if (act === 'sens') { s.settings.sensitivity = Math.max(0.4, Math.min(2.4, s.settings.sensitivity + Number(ds.d))); applyQuality(); return openMenu('settings'); }
    if (act === 'copy') { try { await navigator.clipboard.writeText(exportSaveText()); $('bkMsg').textContent = 'Copied. Paste it somewhere safe.'; } catch { $('bk').select(); $('bkMsg').textContent = 'Copy was blocked — select the text above and copy it manually.'; } return; }
    if (act === 'dl') { downloadBackup(); return; }
    if (act === 'import') { closePanel(); return openImport(false); }
    if (act === 'goalCard') { s.goals.off = !s.goals.off; return openMenu('goals'); }
    if (act === 'quit') { saveNow('quit'); closePanel(); teardownWorld(); game.state = null; showTitle(); }
  }, null, { wide: true, plain: true });
}
async function downloadBackup() {
  const name = `rapperman-${(game.state.player.artistName || 'save').replace(/[^a-z0-9]+/gi, '-')}.json`;
  try {
    const d = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (d) { await d.save({ filename: name, data: exportSaveText() }); $('bkMsg').textContent = 'Saved.'; return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportSaveText()], { type: 'application/json' })); a.download = name; a.click();
    $('bkMsg').textContent = 'Download started (if your browser allows it). Copy backup also works.';
  } catch { $('bkMsg').textContent = 'Download was declined or blocked — use Copy backup instead.'; }
}
document.querySelectorAll('#hudbtns [data-ui]').forEach((b) => b.addEventListener('click', () => input.pressed.add(b.dataset.ui)));
$('prompt').addEventListener('click', () => input.pressed.add('interact'));

// ---------------- events from systems ----------------
bus.on('minutes', () => {
  const n = game.state.needs;
  if (n.energy < 12 && !R.lowEnergyWarned) { R.lowEnergyWarned = true; toast('You\'re exhausted. Go home and sleep.', 5000); }
});
bus.on('birthday', ({ age }) => toast(`Happy birthday — you're ${age}.`));

// ---------------- frame loop ----------------
const clock = new THREE.Clock();
const skyDay = { top: new THREE.Color(0x4f9be0), bot: new THREE.Color(0xcfe6f7) }, skyNight = { top: new THREE.Color(0x060914), bot: new THREE.Color(0x1b2140) }, skyDusk = new THREE.Color(0xf29a5c);
function updateLighting() {
  const m = cal.totalMinutes(), dl = cal.daylight(m), h = cal.hour(m);
  const dusk = Math.max(0, 1 - Math.abs(dl - 0.5) * 2) * (dl < 1 && dl > 0 ? 1 : 0);
  if (R.interior) { hemi.intensity = 0.8; sun.intensity = 0; R.city.setNight(0); return; }
  hemi.intensity = 0.4 + dl * 0.95; sun.intensity = 0.15 + dl * 2.1;
  sun.color.setHex(dusk > 0.2 ? 0xffb27a : 0xfff1dc);
  skyU.top.value.copy(skyNight.top).lerp(skyDay.top, dl);
  skyU.bot.value.copy(skyNight.bot).lerp(skyDay.bot, dl).lerp(skyDusk, dusk * 0.6);
  scene.fog.color.copy(skyU.bot.value);
  R.city.setNight(1 - dl); R.nightLevel = 1 - dl;
  // sun arc follows the clock; at night it acts as moonlight
  const ang = ((h - 6) / 12) * Math.PI;
  const p = R.player.pos;
  sun.position.set(p.x + Math.cos(ang) * 80, Math.max(25, Math.sin(Math.abs(ang)) * 120), p.z + 40);
  sun.target.position.set(p.x, 0, p.z);
}
function frame() {
  const rawDt = clock.getDelta();
  const dt = Math.min(0.05, rawDt);                 // physics/animation step
  const clockDt = Math.min(1, rawDt);               // game clock follows real time even on slow devices
  pollMenus();
  updateInput(dt);
  if (R.mode === 'creator') {
    if (cDrag == null) cYaw += dt * 0.4;
    if (cAvatar) { cAvatar.rotation.y = cYaw; cAvatar.userData.animate(dt, 0); }
    const h = cAvatar ? cAvatar.userData.height : 1.8;
    camera.position.set(0, h * 0.68, 1.6 + h * 0.55); camera.lookAt(0, h * 0.55, 0);
    renderer.render(cScene, camera); endFrame(); return;
  }
  if (R.mode !== 'play' || !game.state) { renderer.setClearColor(0x2a0d14); renderer.clear(); endFrame(); return; }
  if (stageOpen() || concertOpen()) { if (concertOpen()) renderConcert(renderer, dt); endFrame(); return; }   // on stage: draw the concert, not the city
  const s = game.state, modal = panelOpen() || miniOpen() || stageOpen() || cargoOpen(), talking = dialogOpen();
  intro.updateIntro(dt);
  const jailed = crime.inPrison() && R.interiorKind === 'prison';
  if (!modal) cal.tick(clockDt * (jailed ? crime.PRISON_SPEED : 1));
  if (celebrating() && (consume('interact') || consume('pause') || consume('jump'))) closeCelebrate();
  fun.updateFun(dt, { busy: modal || talking || street.playerLocked() || crime.wanted() > 0 || R.peds.list.some((p) => p.hostile && p.state !== 'dead'), free: funFree(), district: R.interior ? null : R.city.districtAt(R.player.pos.x, R.player.pos.z) });
  // one-shot actions
  if (miniOpen()) { input.pressed.clear(); }
  if (consume('pause')) { if (panelOpen()) closePanel(); else if (talking) { closeDialog(); R.talking = null; } else openMenu(); }
  if (!modal && !talking) {
    if (consume('map')) openMap(false);
    else if (consume('inventory')) openInventory();
    else if (consume('music')) music_(atStudio());
    else if (consume('industry')) openIndustry();
    else if (consume('phone')) life.openPhone();
  } else if (modal && (consume('map') || consume('inventory') || consume('music') || consume('industry') || consume('phone'))) closePanel();
  const frozen = modal || talking || street.playerLocked() || !!s.dead;
  const world = R.world;
  const wrapped = { resolve: (x, z, r) => { let q = world.resolve(x, z, r); if (!R.interior) { q = R.peds.push(q.x, q.z, r); q = R.traffic.push(q.x, q.z, r); q = drive.push(q.x, q.z, r); q = world.resolve(q.x, q.z, r); } return q; }, groundY: world.groundY };
  const inCar = !R.interior && drive.driving();
  let moved = 0;
  if (inCar) { s.stats.metersDriven = (s.stats.metersDriven || 0) + drive.update(dt, frozen); }
  else if (!street.playerLocked()) {
    if (input.sprint && !frozen && !sprintAllowed() && Math.hypot(input.move.x, input.move.y) > 0.3 && performance.now() - tiredToast > 45000) { tiredToast = performance.now();
      toast(s.needs.hunger < 10 ? "You're worn out and starving, so you run slower. Eat something (red $ store on your map), then sleep in your bed." : "You're worn out, so you run slower. Sleep in your bed to get your energy back.", 6000); }
    moved = R.player.update(dt, wrapped, R.cam.yaw, { canSprint: sprintAllowed(), frozen, inside: !!R.interior }); s.stats.metersWalked += moved; }
  street.update(dt, modal || talking);
  s.player.rotY = R.player.rotY;
  if (!R.interior) s.player.pos = { x: R.player.pos.x, y: R.player.pos.y, z: R.player.pos.z };
  if (!frozen || talking) R.cam.update(dt, R.player.pos, world, false, R.interior ? { minDist: 2.5, maxDist: 11 } : inCar ? { minDist: 6.5, maxDist: 14 } : street.debug.aimK > 0.3 ? { minDist: 3.0, maxDist: 3.8, side: 0.95, height: 1.55 } : {});
  fadePlayer();
  if (!R.interior) { R.peds.update(dt, R.player.pos, R.talking); R.traffic.update(dt, R.player.pos.x, R.player.pos.z); }
  else if (R.interior.update) R.interior.update(dt);
  if (R.dancing > 0) {
    if (moved > 0.02 || frozen) R.dancing = 0;
    else { R.dancing -= dt; R.player.avatar.userData.dance(dt, 1, 1, 0); night.danceTick(dt); if (R.dancing <= 0) toast(`Vibe ${Math.round(night.ensureNight().vibe)}/100. Press E on the floor to keep dancing.`); }
  }
  if (R.talking && Math.hypot(R.talking.x - R.player.pos.x, R.talking.z - R.player.pos.z) > 4) { closeDialog(); if (R.talking.o) R.talking.o.talking = false; R.talking = null; }
  // interaction focus
  R.focus = frozen ? null : findFocus();
  setPrompt(R.focus ? R.focus.label : null);
  if (consume('interact') && !frozen) interact(R.focus);
  // markers pulse
  if (!R.interior) { const t = performance.now() / 600; for (const it of R.city.interactables) if (it.marker) it.marker.scale.setScalar(1 + Math.sin(t) * 0.08); }
  updateDelivery(dt, modal); updateCarry();
  showReminder();
  updateLighting();
  const where = R.interior ? `${R.interior.name} · ${R.theme.name}` : `${R.theme.districts[R.city.districtAt(R.player.pos.x, R.player.pos.z)]} · ${R.theme.name}`;
  updateHud(where);
  $('minimap').classList.toggle('hidden', !!R.interior);
  if (!R.interior) {
    const dots = R.city.interactables.filter((i) => (i.target === 'home' && i.mine) || i.target === 'store').map((i) => ({ x: i.x, z: i.z, color: i.target === 'home' ? '#ffd23f' : '#e8322b', r: 9, edge: i.target === 'home', label: i.target === 'home' ? 'H' : '' }));
    for (const i of R.city.interactables) {
      if (i.target === 'prop' && (i.mine || i.owned)) dots.push({ x: i.x, z: i.z, color: '#ffd23f', r: 9, label: i.mine ? 'H' : 'P', edge: i.mine });
      if (i.target === 'venue' && (i.venue !== 'celebparty' || night.invitedTonight())) dots.push({ x: i.x, z: i.z, color: '#ff3fa4', r: 7, label: '♪' });
      if (i.target === 'stage') dots.push({ x: i.x, z: i.z, color: '#ffd23f', r: 8, label: '★', edge: !!shows.tonight() });
      if (i.target === 'dealer') dots.push({ x: i.x, z: i.z, color: '#c9a2ff', r: 7, label: 'C' });
      if (i.target === 'gas') dots.push({ x: i.x, z: i.z, color: '#ff9a3c', r: 6, label: 'G' });
      if (['gunstore', 'jeweler', 'hospital', 'police', 'trap'].includes(i.target)) dots.push({ x: i.x, z: i.z, color: { gunstore: '#e8322b', jeweler: '#d4af37', hospital: '#ffffff', police: '#5aa0ff', trap: '#7a5a3a' }[i.target], r: 6, label: { gunstore: '⌖', jeweler: '◆', hospital: '+', police: 'P', trap: 'T' }[i.target] });
      if (i.target === 'mechanic') dots.push({ x: i.x, z: i.z, color: '#9aa7b8', r: 6, label: 'M' });
      if (i.target === 'battle') dots.push({ x: i.x, z: i.z, color: '#ff4a4a', r: 7, label: 'B' });
      if (i.target === 'realty' || i.target === 'hotel' || i.target === 'furniture') dots.push({ x: i.x, z: i.z, color: '#2ad17a', r: 6, label: { realty: '$', hotel: 'Z', furniture: 'F' }[i.target] });
    }
    for (const i of R.city.interactables) if (i.target === 'work') dots.push({ x: i.x, z: i.z, color: '#3a7bd5', r: 8, label: 'J', edge: !!(s.job && s.job.id === i.job) });
    if (s.job && s.job.task) dots.push({ x: s.job.task.x, z: s.job.task.z, color: '#f2a20c', r: 10, label: 'D', edge: true });
    { const c = drive.parkedPos(); if (c) dots.push({ x: c.x, z: c.z, color: '#5fb0ff', icon: 'car', edge: true });
      const v = drive.vanPos(); if (v && !v.other && !v.driving) dots.push({ x: v.x, z: v.z, color: '#ffffff', icon: 'car', edge: true }); }
    for (const p of R.peds.list) if (!p.free && p.state !== 'dead') dots.push({ x: p.x, z: p.z, color: talk.contactOf(p.c) ? '#3ad1ff' : 'rgba(246,239,230,.75)', r: 3.5 });
    dots.unshift(...street.mapDots().filter((d) => d.ring)); dots.push(...street.mapDots().filter((d) => !d.ring));
    { const w = waypoint(); if (w) dots.push({ x: w.x, z: w.z, color: WAY_COLOR, r: 10, label: '◆', edge: true }); }
    const it_ = intro.introTarget(); if (it_) dots.push({ x: it_.x, z: it_.z, color: '#ffd23f', r: 11, label: '!', edge: true, ring: true });
    drawMinimap(R.city, R.player.pos.x, R.player.pos.z, R.cam.yaw, dots, R.player.rotY);
  }
  updateBeacon(dt); updateWaypoint(dt);
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
  endFrame();
}

// ---------------- boot ----------------
function boot() {
  initInput(canvas, $('touch')); initHud();
  drive.initDriving({ scene, R, toast, save: saveNow, pay: transact });
  street.initStreet({ scene, camera, R, toast, save: saveNow, inCar: () => drive.driving(), isTouch: () => isTouch || input.device === 'touch', showRings: () => !!(game.state && game.state.settings.alwaysRings),
    relook: () => { swapPlayerAvatar(); street.refreshHeld(true); }, onArrest, onRescued, onDeath: playerDied });
  cui.initCrimeUi({ toast, save: () => saveNow('crime'), relook: () => { swapPlayerAvatar(); street.refreshHeld(true); }, refreshHeld: () => street.refreshHeld(true), turnIn: () => onArrest(crime.arrest()),
    release: releaseFromPrison, openLyrics: () => music_('phone'), simPrison, die: (cause) => { cb.die(cause); playerDied(cause); } });
  initCarsUi({ toast, save: () => saveNow('car'), pos: () => R.player.pos, eat: (cost, hunger) => { if (!spend(cost, 'Gas station snack')) { toast('Not enough cash.'); return false; } restore('hunger', hunger); return true; }, reopen: (app) => life.openPhone(app) }); initCreatorEvents(); initPanels();
  if (isTouch) document.body.classList.add('touch');
  try { window.claude && window.claude.hot && window.claude.hot.snapshot(snapshotForHot); } catch {}
  resize(); applyQuality();
  renderer.setAnimationLoop(frame);
  $('loading').classList.add('hidden');
  showTitle();
  window.__rm = { scene, fun, enc, cargoUi: { open: openVanBack, close: closeCargo, isOpen: cargoOpen, ...cargoDbg }, cargo, R, game, intro, drive, closePanel, street, cb, crime, lifestyle, cui, saveNow, cal, input, jobs, ind, music, night, prop, life, interact, findFocus, enterInterior, exitInterior, travelTo, est,
  concert: concertInfo, open: { music: music_, industry: openIndustry, phone: life.openPhone, shows: stage.openShows, videos: stage.openVideos, battles: stage.openBattles, awards: stage.openAwards, dealer: openDealer, gas: openGas, mechanic: openMechanic, map: openMap, menu: openMenu, gun: cui.openGunStore, jeweler: cui.openJeweler, hospital: cui.openHospital, police: cui.openPolice, trap: cui.openTrap, court: cui.openCourt, hotel: life.openHotel, furniture: life.openFurnitureShop } }; // test hook
}
const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(() => boot()); else boot();
