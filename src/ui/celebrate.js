// Big moments. big(): a full-screen card (tap or press anything to close, closes itself after 6 s).
// banner(): a wide "GOAL COMPLETE" strip that never blocks the controls. Both wait their turn and
// only show while nothing else is going on.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const queue = []; let el = null, cur = null, until = 0;
export const big = (o) => { queue.push({ kind: 'big', ...o }); };
export const banner = (o) => { queue.push({ kind: 'banner', ...o }); };
export const celebrating = () => !!(cur && cur.kind === 'big');
export const clearCelebrations = () => { queue.length = 0; if (cur) close(true); };
function node() { if (!el) { el = document.createElement('div'); el.id = 'celebrate'; el.className = 'hidden'; el.addEventListener('pointerdown', (e) => { if (celebrating() && performance.now() > cur.at + 500) { e.preventDefault(); e.stopPropagation(); close(); } }); document.body.appendChild(el); } return el; }
export function close(quiet) { const c = cur; cur = null; node().className = 'hidden'; document.body.classList.remove('cheer'); if (!quiet && c && c.then) c.then(); }
export function updateCelebrate(busy) {
  const now = performance.now();
  if (cur) { if (now > until) close(); else if (busy && cur.kind === 'banner') { queue.unshift(cur); cur = null; document.body.classList.remove('cheer'); node().className = 'hidden'; } return; }
  if (busy || !queue.length) return;
  cur = queue.shift(); cur.at = now; until = now + (cur.ms || (cur.kind === 'big' ? 6000 : 4200)); const n = node();
  n.className = cur.kind; document.body.classList.toggle('cheer', cur.kind === 'banner');
  n.innerHTML = cur.kind === 'big'
    ? `<div class="cIn"><div class="cTag">${esc(cur.tag || '')}</div><h1>${esc(cur.title)}</h1><p>${esc(cur.sub || '')}</p>${(cur.lines || []).map((l, i) => `<div class="cLine" style="animation-delay:${0.5 + i * 0.25}s">${esc(l)}</div>`).join('')}<small>Tap to keep going</small></div>`
    : `<div class="cIn"><h1>${esc(cur.title)}</h1><p>${esc(cur.sub || '')}</p></div>`;
}
