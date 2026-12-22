// Character creator UI. Builds tabs of fields from data, keeps a draft profile, and reports changes for the 3D preview.
import * as O from '../data/options.js';
import { CITIES, CITY_IDS } from '../data/cities.js';
import { HOMES } from '../data/housing.js';
import { defaultAppearance } from '../core/state.js';
import { VOICES, DELIVERY, VOICE_DESC, DELIVERY_DESC, previewVoice, vocalAvailable, voiceSource } from '../music/vocal.js';
let voiceOk = null; vocalAvailable().then((v) => { voiceOk = v; if (!v) document.querySelectorAll('#creator [data-preview]').forEach((b) => { b.outerHTML = NO_VOICE; }); });
const NO_VOICE = '<div class="hint">No voice is available on this device, so voices can\'t be previewed here. Your choice is still saved and used wherever the voice works.</div>';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const chips = (key, opts, src = 'a') => ({ type: 'chips', key, opts, src });
const sw = (key, colors, src = 'a') => ({ type: 'swatch', key, colors, src });
const slider = (key, label, min = 0, max = 1, step = 0.01) => ({ type: 'slider', key, label, min, max, step, src: 'a' });
const toggle = (key, label) => ({ type: 'toggle', key, label, src: 'a' });

const TABS = {
  identity: { label: 'Identity', profile: true, fields: [
    { label: 'Artist name', f: { type: 'text', key: 'artistName', src: 'p', max: 24 } },
    { label: 'Gender', f: chips('gender', O.GENDERS) },
    { label: 'Starting age', f: { type: 'number', key: 'age', src: 'p', min: 13, max: 99 }, hint: '18 is recommended, but any age works. Everyone starts unknown, broke and unsigned.' },
    { label: 'Personality', f: { type: 'chips', key: 'personality', opts: O.PERSONALITIES.map(([k, l]) => [k, l]), src: 'p' }, hintFn: (d) => (O.PERSONALITIES.find((x) => x[0] === d.p.personality) || [])[2] },
    { label: 'Primary rap genre', f: { type: 'select', key: 'genre', opts: O.GENRES, src: 'p' }, hint: 'Your starting sound. You can add influences and change direction later.' },
    { label: 'Voice', f: { type: 'chips', key: 'voice', opts: VOICES, src: 'p' }, hintFn: (d) => `${VOICE_DESC[d.p.voice || 'buttery'] || ''} This is your demo voice in the studio: an AI voice that reads your bars over the beat (spoken, not rapped or sung). For a real performance, import a finished song.` },
    { label: 'Voice type', f: { type: 'chips', key: 'voiceGender', opts: [['male', 'Male'], ['female', 'Female']], src: 'p' }, hint: 'Follows your gender; change it here if you want.' },
    { label: '', f: { type: 'voicepreview' } },
    { label: 'Delivery', f: { type: 'chips', key: 'voiceRate', opts: DELIVERY, src: 'p' }, hintFn: (d) => DELIVERY_DESC[d.p.voiceRate || '1'] },
  ] },
  start: { label: 'Start', profile: true, fields: [
    { label: 'Starting city', f: { type: 'chips', key: 'cityId', opts: CITY_IDS.map((k) => [k, CITIES[k].name]), src: 'p' }, hintFn: (d) => CITIES[d.p.cityId].scene },
    { label: 'Where you live', f: { type: 'homes' } },
  ] },
  body: { label: 'Body', fields: [
    { label: 'Skin tone', f: sw('skin', O.SKINS) },
    { label: 'Body type', f: chips('build', O.BUILDS) },
    { label: 'Height', f: { type: 'slider', key: 'height', min: 150, max: 205, step: 1, src: 'a', unit: 'cm' } },
  ] },
  face: { label: 'Face', fields: [
    { label: 'Face width', f: slider('faceWidth') }, { label: 'Jaw', f: slider('jaw') }, { label: 'Eye size', f: slider('eyeSize') },
    { label: 'Eye colour', f: sw('eyeColor', O.EYE_COLORS) }, { label: 'Nose', f: slider('nose') }, { label: 'Lips', f: slider('lips') }, { label: 'Brows', f: slider('brows') },
  ] },
  hair: { label: 'Hair', fields: [
    { label: 'Hairstyle', f: chips('hair', O.HAIR) }, { label: 'Hair colour', f: sw('hairColor', O.HAIR_COLORS) }, { label: 'Facial hair', f: chips('facialHair', O.FACIAL_HAIR) },
  ] },
  clothes: { label: 'Clothes', fields: [
    { label: 'Top', f: chips('top', O.TOPS) }, { label: 'Top colour', f: sw('topColor', O.CLOTH_COLORS) },
    { label: 'Bottoms', f: chips('bottom', O.BOTTOMS) }, { label: 'Bottoms colour', f: sw('bottomColor', O.CLOTH_COLORS) },
    { label: 'Shoes', f: chips('shoes', O.SHOES) }, { label: 'Shoe colour', f: sw('shoeColor', O.CLOTH_COLORS) },
  ] },
  ink: { label: 'Ink & piercings', fields: [
    { label: 'Arm tattoos', f: chips('tattooArms', O.TATTOO_ARMS) },
    { label: 'Other tattoos', f: { type: 'toggles', items: [['tattooNeck', 'Neck'], ['tattooFace', 'Face (teardrop)']] } },
    { label: 'Piercings', f: { type: 'toggles', items: [['pierceEars', 'Ears'], ['pierceNose', 'Nose ring'], ['pierceBrow', 'Eyebrow'], ['pierceLip', 'Lip']] } },
  ] },
  bling: { label: 'Jewelry', fields: [
    { label: 'Chain', f: chips('chain', O.CHAINS) },
    { label: 'Extras', f: { type: 'toggles', items: [['watch', 'Gold watch'], ['rings', 'Rings'], ['grill', 'Gold grill']] } },
  ] },
  acc: { label: 'Accessories', fields: [
    { label: 'Headwear', f: chips('hat', O.HATS) }, { label: 'Headwear colour', f: sw('hatColor', O.CLOTH_COLORS) }, { label: 'Glasses', f: chips('glasses', O.GLASSES) },
  ] },
};

let draft = null, mode = 'new', tab = 'identity', cb = {};

export function openCreator(opts) {
  mode = opts.mode; cb = opts;
  draft = { p: opts.profile ? { ...opts.profile } : { artistName: '', age: 18, personality: 'hustler', genre: 'trap', cityId: 'houston', homeType: 'apartment', voice: 'buttery', voiceRate: '1', voiceGender: (opts.appearance && opts.appearance.gender === 'female') ? 'female' : 'male' }, a: { ...(opts.appearance || defaultAppearance()) } };
  tab = mode === 'new' ? 'identity' : 'body';
  $('creatorTitle').textContent = mode === 'new' ? 'Create your artist' : 'Change your look';
  $('cDone').textContent = mode === 'new' ? 'Start career' : 'Save look';
  $('cBack').textContent = mode === 'new' ? 'Back' : 'Cancel';
  $('creator').classList.remove('hidden');
  render();
  cb.onChange && cb.onChange(draft.a);
}
export function closeCreator() { $('creator').classList.add('hidden'); }

function tabList() { return Object.entries(TABS).filter(([, t]) => mode === 'new' || !t.profile); }
function val(f) { return f.src === 'p' ? draft.p[f.key] : draft.a[f.key]; }

function fieldHtml(f) {
  switch (f.type) {
    case 'text': return `<input type="text" id="f_${f.key}" maxlength="${f.max}" value="${esc(val(f))}" placeholder="e.g. Lil Nobody" autocomplete="off">`;
    case 'number': return `<input type="number" id="f_${f.key}" min="${f.min}" max="${f.max}" value="${esc(val(f))}">`;
    case 'select': return `<select id="f_${f.key}">${f.opts.map(([k, l]) => `<option value="${k}" ${val(f) === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    case 'chips': return `<div class="chips">${f.opts.map(([k, l]) => `<button data-k="${f.key}" data-src="${f.src}" data-v="${k}" class="${val(f) === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
    case 'swatch': return `<div class="sw">${f.colors.map((c) => `<button aria-label="${c}" data-k="${f.key}" data-src="a" data-v="${c}" class="${val(f) === c ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>`;
    case 'slider': return `<input type="range" id="f_${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${val(f)}">${f.unit ? `<div class="hint" id="u_${f.key}">${val(f)} ${f.unit} (${Math.floor(val(f) / 30.48)}'${Math.round((val(f) / 2.54) % 12)}")</div>` : ''}`;
    case 'toggles': return `<div class="chips">${f.items.map(([k, l]) => `<button data-k="${k}" data-src="a" data-toggle="1" class="${draft.a[k] ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
    case 'voicepreview': return voiceOk === false ? NO_VOICE : `<button class="ghost" data-preview="1">▶ Hear this voice</button><div class="hint" id="vPrevMsg"></div>`;
    case 'homes': return Object.entries(HOMES).map(([k, h]) => `<button class="homecard ${draft.p.homeType === k ? 'on' : ''}" data-home="${k}"><b>${esc(h.name)}</b><small class="where">📍 ${esc(CITIES[draft.p.cityId].districts[h.district])} · ${h.district === 'hood' ? 'the hood' : 'the suburbs'}</small><small>${esc(h.blurb)}<br>Start with $${h.cash.toLocaleString()} · rent $${h.rentWeekly}/week</small></button>`).join('');
    default: return '';
  }
}

function render() {
  $('ctabs').innerHTML = tabList().map(([k, t]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${t.label}</button>`).join('') + `<button data-tab="__rand">Randomize look</button>`;
  const t = TABS[tab];
  $('cfields').innerHTML = t.fields.map((x) => `<div class="field"><label>${esc(x.label)}</label>${fieldHtml(x.f)}${x.hint ? `<div class="hint">${esc(x.hint)}</div>` : ''}${x.hintFn ? `<div class="hint">${esc(x.hintFn(draft) || '')}</div>` : ''}</div>`).join('') + '<div class="err" id="cErr"></div>';
}

function changed() { cb.onChange && cb.onChange(draft.a); }

function randomize() {
  const r = (a) => a[Math.floor(Math.random() * a.length)];
  const a = draft.a;
  Object.assign(a, { skin: r(O.SKINS), build: r(O.BUILDS)[0], height: 160 + Math.floor(Math.random() * 35), faceWidth: Math.random(), jaw: Math.random(), eyeSize: Math.random(), nose: Math.random(), lips: Math.random(), brows: Math.random(), eyeColor: r(O.EYE_COLORS),
    hair: r(O.HAIR)[0], hairColor: r(O.HAIR_COLORS), facialHair: a.gender === 'female' ? 'none' : r(O.FACIAL_HAIR)[0], top: r(O.TOPS)[0], topColor: r(O.CLOTH_COLORS), bottom: r(O.BOTTOMS)[0], bottomColor: r(O.CLOTH_COLORS), shoes: r(O.SHOES)[0], shoeColor: r(O.CLOTH_COLORS),
    tattooArms: r(O.TATTOO_ARMS)[0], chain: r(O.CHAINS)[0], hat: Math.random() < 0.4 ? r(O.HATS)[0] : 'none', hatColor: r(O.CLOTH_COLORS), glasses: Math.random() < 0.25 ? r(O.GLASSES)[0] : 'none' });
}

function validate() {
  const p = draft.p;
  p.artistName = (p.artistName || '').trim().replace(/\s+/g, ' ');
  if (!p.artistName) return 'Give your artist a name (Identity tab).';
  const age = Math.round(Number(p.age));
  if (!Number.isFinite(age) || age < 13 || age > 99) return 'Starting age must be between 13 and 99.';
  p.age = age; return '';
}

export function initCreatorEvents() {
  $('ctabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab === '__rand') { randomize(); if (draft.a.gender !== 'nonbinary') draft.p.voiceGender = draft.a.gender === 'female' ? 'female' : 'male'; render(); changed(); return; }
    tab = b.dataset.tab; render();
  });
  $('cfields').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.home) { draft.p.homeType = b.dataset.home; render(); return; }
    if (b.dataset.preview) { const m = $('vPrevMsg'); if (m) m.textContent = 'Playing with your device\'s built-in voices, so it sounds a little different on each phone or computer.'; previewVoice(draft.p.voice || 'buttery', Number(draft.p.voiceRate || 1), draft.p.artistName, draft.p.voiceGender || 'male').catch((err) => { if (m) m.textContent = err.message || 'Preview failed.'; }); return; }
    const k = b.dataset.k; if (!k) return;
    const obj = b.dataset.src === 'p' ? draft.p : draft.a;
    obj[k] = b.dataset.toggle ? !obj[k] : b.dataset.v;
    if (k === 'gender' && draft.a.gender === 'female' && draft.a.facialHair !== 'none') draft.a.facialHair = 'none';
    if (k === 'gender' && draft.a.gender !== 'nonbinary') draft.p.voiceGender = draft.a.gender === 'female' ? 'female' : 'male';
    render(); if (b.dataset.src !== 'p') changed();
  });
  $('cfields').addEventListener('input', (e) => {
    const el = e.target; if (!el.id || !el.id.startsWith('f_')) return;
    const key = el.id.slice(2);
    if (key in draft.p) draft.p[key] = el.type === 'number' ? el.value : el.value;
    else { draft.a[key] = el.type === 'range' ? Number(el.value) : el.value; const u = $('u_' + key); if (u) u.textContent = `${el.value} cm (${Math.floor(el.value / 30.48)}'${Math.round((el.value / 2.54) % 12)}")`; changed(); }
  });
  $('cfields').addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') { draft.p[e.target.id.slice(2)] = e.target.value; } });
  $('cDone').addEventListener('click', () => {
    if (mode === 'new') { const err = validate(); if (err) { const el = $('cErr'); if (el) el.textContent = err; if (err.includes('Identity')) { tab = 'identity'; render(); $('cErr').textContent = err; } return; } }
    cb.onDone && cb.onDone({ profile: draft.p, appearance: { ...draft.a } });
  });
  $('cBack').addEventListener('click', () => cb.onCancel && cb.onCancel());
}
