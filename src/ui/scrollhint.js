// Makes scrolling obvious: any scrollable area with more below gets a "▼ Scroll for more" pill at its bottom edge
// (tap it to scroll down), and a fade when there's more above. Checked a few times a second; cheap.
const SEL = ['#title', '#creator .side', '#creator .tabs', '.fields', '.dmthread', '#panel .card', '#mini .mcard', '.st-body', '.studio .preview'];
const pills = new Map();
function pillFor(el) {
  let p = pills.get(el);
  if (!p) {
    p = document.createElement('button'); p.className = 'scrollpill'; p.type = 'button'; p.textContent = '▼ More'; p.title = 'Scroll for more';
    p.addEventListener('click', (e) => { e.stopPropagation(); el.scrollBy({ top: el.clientHeight * 0.8, behavior: 'smooth' }); });
    document.body.appendChild(p); pills.set(el, p);
  }
  return p;
}
function check() {
  const seen = new Set();
  for (const sel of SEL) for (const el of document.querySelectorAll(sel)) {
    if (!el.isConnected || !el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
    const more = el.scrollHeight - el.clientHeight - el.scrollTop > 24, r = el.getBoundingClientRect();
    el.classList.toggle('scrollUp', el.scrollTop > 12);
    if (!more || r.height < 90 || r.bottom < 40 || r.top > innerHeight) continue;
    seen.add(el); const p = pillFor(el);
    p.style.left = `${Math.round(r.right - 14)}px`; p.hidden = false; p.style.top = `${Math.round(Math.min(innerHeight - p.offsetHeight - 6, Math.min(innerHeight, r.bottom) - p.offsetHeight - 8))}px`;
  }
  for (const [el, p] of pills) if (!seen.has(el)) { p.hidden = true; if (!el.isConnected) { p.remove(); pills.delete(el); } }
}
export function initScrollHints() {
  setInterval(check, 300);
  document.addEventListener('scroll', () => requestAnimationFrame(check), true);
}
