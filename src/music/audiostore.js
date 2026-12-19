// Imported song files (MP3/WAV) live in IndexedDB on this device, keyed per save slot + song.
// They are too big for the save text, so the save keeps the key, name, size and duration.
const DB = 'rapperman-audio', STORE = 'files';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore(STORE); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  return dbp;
}
async function tx(mode, fn) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, mode); const r = fn(t.objectStore(STORE)); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); }
export async function putAudio(key, blob) { await tx('readwrite', (s) => s.put(blob, key)); try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {} }
export async function getAudio(key) { return tx('readonly', (s) => s.get(key)); }
export async function deleteAudio(key) { return tx('readwrite', (s) => s.delete(key)); }
export const ACCEPT = '.mp3,.wav,audio/mpeg,audio/wav,audio/x-wav,audio/wave';
export const MAX_BYTES = 60 * 1024 * 1024;
export function isAudioFile(f) { return /\.(mp3|wav)$/i.test(f.name) || /audio\/(mpeg|mp3|wav|x-wav|wave)/.test(f.type); }
// Reads the duration so the song card can show it (and the concert game can use it later).
export function readDuration(blob) {
  return new Promise((res) => { const url = URL.createObjectURL(blob); const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => { const d = a.duration; URL.revokeObjectURL(url); res(isFinite(d) ? d : 0); }; a.onerror = () => { URL.revokeObjectURL(url); res(0); }; a.src = url; setTimeout(() => res(0), 4000); });
}
