// Save system: autosaves every second to two local stores (localStorage + IndexedDB mirror),
// plus an optional private cloud copy (artifact db) and the page's hot-reload snapshot.
// On load it picks the newest valid copy from every source. No network is needed for local saves.
import { game, migrate } from '../core/state.js';
import { bus } from '../core/events.js';

// Four save slots. Slot 1 uses the same keys the game used before slots existed, so old saves load as slot 1.
export const SLOTS = [1, 2, 3, 4];
let slot = 1;
export function currentSlot() { return slot; }
export function setSlot(n) { slot = SLOTS.includes(n) ? n : 1; lastJson = ''; }
const LS_KEY_OF = (n) => `rapperman.save.slot${n}`;
const LS_PREV_OF = (n) => `rapperman.save.slot${n}.prev`;        // last copy before the current one
const LS_REPLACED_OF = (n) => (n === 1 ? 'rapperman.save.replaced' : `rapperman.save.slot${n}.replaced`); // save that "New career" replaced
const LS_DELETED_OF = (n) => `rapperman.save.slot${n}.deleted`;   // when this slot was deleted: older copies of it are ignored
const IDB_NAME = 'rapperman', IDB_STORE = 'saves', IDB_KEY_OF = (n) => `slot${n}`;

let idbP = null;
function idb() {
  if (idbP) return idbP;
  idbP = new Promise((res) => {
    try {
      const r = indexedDB.open(IDB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(IDB_STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
  return idbP;
}
async function idbGet(key) {
  const db = await idb(); if (!db) return null;
  return new Promise((res) => { try { const q = db.transaction(IDB_STORE).objectStore(IDB_STORE).get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch { res(null); } });
}
async function idbPut(key, val) {
  const db = await idb(); if (!db) return false;
  return new Promise((res) => { try { const t = db.transaction(IDB_STORE, 'readwrite'); t.objectStore(IDB_STORE).put(val, key); t.oncomplete = () => res(true); t.onerror = () => res(false); } catch { res(false); } });
}
function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }

function parse(json) {
  if (!json || typeof json !== 'string') return null;
  try { return migrate(JSON.parse(json)); } catch { return null; }
}

// ---- optional cloud copy (only when the page is hosted as an artifact with the db capability) ----
let cloud = null; // { db, id }
let cloudLastWrite = 0, cloudPending = false;
async function initCloud() {
  try {
    if (!window.claude || !window.claude.use) return null;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return null;
    const id = await user.id();
    if (!id) return null;
    cloud = { doc: (n) => db.doc(`data/users/${id}/slot${n}`) };
    return cloud;
  } catch (e) { console.warn('cloud save unavailable', e); return null; }
}
async function cloudRead(n) {
  if (!cloud) return null;
  try {
    const snap = await Promise.race([cloud.doc(n).get(), new Promise((r) => setTimeout(() => r(null), 10000))]);
    if (!snap || !snap.exists) return null;
    const d = snap.data();
    return d && typeof d.json === 'string' ? d.json : null;
  } catch { return null; }
}
async function cloudWrite(json, savedAt, n = slot) {
  if (!cloud || cloudPending) return;
  cloudPending = true;
  try { await cloud.doc(n).set({ json, savedAt }); cloudLastWrite = Date.now(); status.cloud = true; }
  catch (e) { status.cloud = false; }
  finally { cloudPending = false; }
}

export const status = { lastSave: 0, foundOnLoad: null, sources: [], local: false, mirror: false, cloud: false };

// Gather every copy, return the newest valid one.
export async function findBestSave({ waitCloud = false, slot: n = slot } = {}) {
  const cands = [];
  const gone = Number(lsGet(LS_DELETED_OF(n))) || 0;
  const add = (src, json) => { const s = parse(json); if (s && !(gone && (s.savedAt || 0) <= gone)) cands.push({ src, s }); };
  add('local', lsGet(LS_KEY_OF(n)));
  add('local-prev', lsGet(LS_PREV_OF(n)));
  add('mirror', await idbGet(IDB_KEY_OF(n)));
  try { const h = window.claude && window.claude.hot && window.claude.hot.data; if (h && h.rapperman && (h.slot || 1) === n) add('hot', h.rapperman); } catch {}
  if (waitCloud) { await initCloud(); add('cloud', await cloudRead(n)); }
  cands.sort((a, b) => (b.s.savedAt || 0) - (a.s.savedAt || 0));
  return cands[0] || null;
}
// Best copy of every slot (null for empty slots).
export async function listSlots(opts = {}) {
  const out = {};
  for (const n of SLOTS) out[n] = await findBestSave({ ...opts, slot: n });
  return out;
}

let lastJson = '';
export function saveNow(reason = 'auto') {
  const s = game.state; if (!s) return false;
  s.savedAt = Date.now();
  let json;
  try { json = JSON.stringify(s); } catch (e) { console.error('save serialise failed', e); return false; }
  const prev = lsGet(LS_KEY_OF(slot));
  if (prev && prev !== lastJson) lsSet(LS_PREV_OF(slot), prev);
  status.local = lsSet(LS_KEY_OF(slot), json);
  if (!status.local) { try { localStorage.removeItem(LS_PREV_OF(slot)); } catch {} status.local = lsSet(LS_KEY_OF(slot), json); }
  idbPut(IDB_KEY_OF(slot), json).then((ok) => { status.mirror = ok; });
  lastJson = json;
  status.lastSave = s.savedAt;
  const now = Date.now();
  if (cloud && (reason !== 'auto' || now - cloudLastWrite > 30000)) cloudWrite(json, s.savedAt);
  bus.emit('saved', { reason });
  return status.local || status.mirror;
}

export function snapshotForHot() { return game.state ? { rapperman: JSON.stringify(game.state), slot } : {}; }

let timer = null;
export function startAutosave() {
  if (timer) return;
  timer = setInterval(() => saveNow('auto'), 1000);
  const flush = () => saveNow('flush');
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('pagehide', flush);
  addEventListener('beforeunload', flush);
  initCloud().then((c) => { if (c && game.state) cloudWrite(JSON.stringify(game.state), game.state.savedAt); });
}

// Called by "New Game" (after double-confirm): keep the old save under a separate key, then start fresh.
export function archiveCurrentSave() {
  const cur = lsGet(LS_KEY_OF(slot));
  if (cur) lsSet(LS_REPLACED_OF(slot), cur);
  try { localStorage.removeItem(LS_PREV_OF(slot)); } catch {}
}

export function isDeleted(n, s) { const g = Number(lsGet(LS_DELETED_OF(n))) || 0; return !!g && (s.savedAt || 0) <= g; }
// Delete a slot everywhere: both device copies and the private cloud copy.
export async function deleteSlot(n) {
  lsSet(LS_DELETED_OF(n), String(Date.now()));
  for (const k of [LS_KEY_OF(n), LS_PREV_OF(n), LS_REPLACED_OF(n)]) { try { localStorage.removeItem(k); } catch {} }
  const d = await idb(); if (d) await new Promise((res) => { try { const t = d.transaction(IDB_STORE, 'readwrite'); t.objectStore(IDB_STORE).delete(IDB_KEY_OF(n)); t.oncomplete = t.onerror = () => res(); } catch { res(); } });
  if (!cloud) await initCloud();
  if (cloud) { try { await cloud.doc(n).delete(); } catch (e) { console.warn('cloud copy not deleted', e); } }
}

export function exportSaveText() { return game.state ? JSON.stringify(game.state) : ''; }
export function importSaveText(text) {
  const s = parse((text || '').trim());
  if (!s) return null;
  return s;
}
