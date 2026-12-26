// Modal panels and the NPC dialogue box. Content is built from data; clicks are routed by data-action attributes.
const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let handler = null, onClose = null;
export function openPanel(html, onAction, closeCb, opts = {}) {
  // every screen gets an ✕ that stays at the top while you scroll (the Music screen has its own Close bar)
  $('panelCard').innerHTML = (opts.noClose || /class="st-head"/.test(html) ? '' : '<button class="pX" data-action="close" aria-label="Close" title="Close">✕</button>') + html;
  $('panelCard').classList.toggle('wide', !!opts.wide); $('panelCard').classList.toggle('plain', !!opts.plain);
  handler = onAction; onClose = closeCb || null;
  $('panel').classList.remove('hidden');
  if (!opts.wide) { const first = $('panelCard').querySelector('button'); if (first) first.focus({ preventScroll: true }); }
}
export function closePanel() { if ($('panel').classList.contains('hidden')) return; $('panel').classList.add('hidden'); $('panelCard').innerHTML = ''; handler = null; const c = onClose; onClose = null; c && c(); }
export function panelOpen() { return !$('panel').classList.contains('hidden'); }

let dHandler = null;
export function openDialog(html, onPick) { $('dialog').innerHTML = html; $('dialog').classList.remove('hidden'); dHandler = onPick; }
export function closeDialog() { $('dialog').classList.add('hidden'); $('dialog').innerHTML = ''; dHandler = null; }
export function dialogOpen() { return !$('dialog').classList.contains('hidden'); }

export function initPanels() {
  $('panel').addEventListener('click', (e) => {
    if (e.target.id === 'panel') { closePanel(); return; }
    const b = e.target.closest('[data-action]'); if (!b) return;
    if (b.dataset.action === 'close') { closePanel(); return; }
    handler && handler(b.dataset.action, b.dataset, b);
  });
  $('dialog').addEventListener('click', (e) => { const b = e.target.closest('[data-opt]'); if (b && dHandler) dHandler(b.dataset.opt); });
}
