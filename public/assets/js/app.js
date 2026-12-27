(() => {
'use strict';
const LANGS = ['ar', 'en', 'fr'];
const SLUGS = { cars: 'cars', realestate: 'real-estate', grains: 'grains', petroleum: 'petroleum' };
const SEC_BY_SLUG = Object.fromEntries(Object.entries(SLUGS).map(([k, v]) => [v, k]));
const ITEM_TYPE = { cars: 'car', realestate: 'property', grains: 'product', petroleum: 'petservice' };
const BUSY_TXT = { ar: 'يوجد مسؤول آخر داخل الإدارة حالياً. حاول لاحقاً.', en: 'Another admin is currently signed in. Try again later.', fr: 'Un autre administrateur est connecté. Réessayez plus tard.' };
const LOCKED_TXT = { ar: 'محاولات كثيرة جداً. حاول بعد قليل.', en: 'Too many attempts. Try again shortly.', fr: 'Trop de tentatives. Réessayez bientôt.' };
const CODE_TITLE_TXT = { ar: 'التحقق بخطوتين', en: 'Two-factor verification', fr: 'Vérification en deux étapes' };
const APP_HINT_TXT = { ar: 'أدخل الرمز المكوّن من 6 أرقام من تطبيق المصادقة، وسيتم الدخول تلقائياً عند صحته.', en: 'Enter the 6-digit code from your authenticator app. You’ll be signed in automatically once it’s correct.', fr: 'Saisissez le code à 6 chiffres de votre appli d’authentification. La connexion se fait automatiquement s’il est correct.' };
const REC_HINT_TXT = { ar: 'أدخل أحد رموز الاسترداد (يُستخدم كل رمز مرة واحدة).', en: 'Enter one of your recovery codes (each works once).', fr: 'Saisissez un de vos codes de récupération (chacun sert une seule fois).' };
const USE_REC_TXT = { ar: 'استخدام رمز استرداد بدلاً من ذلك', en: 'Use a recovery code instead', fr: 'Utiliser plutôt un code de récupération' };
const USE_APP_TXT = { ar: 'استخدام رمز التطبيق', en: 'Use the app code', fr: 'Utiliser le code de l’appli' };
const CHECKING_TXT = { ar: 'جارٍ التحقق…', en: 'Verifying…', fr: 'Vérification…' };
const FILTER_TXT = { ar: 'تصفية النتائج', en: 'Filter results', fr: 'Filtrer les résultats' };
const USED_TXT = { ar: 'هذا الرمز استُخدم للتو. انتظر الرمز التالي في التطبيق ثم أدخله.', en: 'That code was just used. Wait for the next code in the app, then enter it.', fr: 'Ce code vient d’être utilisé. Attendez le code suivant dans l’appli, puis saisissez-le.' };
const NET_ERR_TXT = { ar: 'تعذّر الاتصال. حاول مرة أخرى.', en: 'Connection failed. Try again.', fr: 'Échec de connexion. Réessayez.' };
const BAD_CODE_TXT = { ar: 'رمز غير صحيح', en: 'Incorrect code', fr: 'Code incorrect' };
const CONFIRM_TXT = { ar: 'تأكيد', en: 'Confirm', fr: 'Confirmer' };
const CANCEL_TXT = { ar: 'إلغاء', en: 'Cancel', fr: 'Annuler' };
const ICONS = {
  wa: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16.04 3C9.4 3 4 8.4 4 15.03c0 2.12.55 4.18 1.6 6L4 28l7.17-1.88a12 12 0 0 0 4.87 1.02h.01C22.68 27.14 28 21.74 28 15.1A12.03 12.03 0 0 0 16.04 3zm0 21.9h-.01a9.97 9.97 0 0 1-5.08-1.39l-.36-.22-3.78.99 1.01-3.69-.24-.38a9.96 9.96 0 0 1-1.53-5.3c0-5.5 4.48-9.98 10-9.98 2.67 0 5.18 1.04 7.06 2.93a9.9 9.9 0 0 1 2.92 7.06c0 5.5-4.48 9.98-9.99 9.98zm5.47-7.47c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.27-.47-2.42-1.49-.9-.8-1.5-1.78-1.67-2.08-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35z"/></svg>',
  cars: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 30v-6l5-9h22l6 9h3v6z"/><circle cx="14" cy="32" r="4" fill="#0b0b0c"/><circle cx="34" cy="32" r="4" fill="#0b0b0c"/><path d="M12 24h24"/></svg>',
  realestate: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 42V20l12-8v30M20 42V8l20 8v26M6 42h36M26 20h4M26 28h4M26 36h4M12 26h4M12 34h4"/></svg>',
  grains: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 44V16M24 16c-5-1-7-5-7-9 5 1 7 5 7 9zM24 16c5-1 7-5 7-9-5 1-7 5-7 9zM24 28c-5-1-7-5-7-9 5 1 7 5 7 9zM24 28c5-1 7-5 7-9-5 1-7 5-7 9zM24 40c-5-1-7-5-7-9 5 1 7 5 7 9zM24 40c5-1 7-5 7-9-5 1-7 5-7 9z"/></svg>',
  petroleum: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 5C16 16 11 22 11 29a13 13 0 0 0 26 0c0-7-5-13-13-24z"/><path d="M18 30a6 6 0 0 0 6 6"/></svg>'
};

let lang = 'ar', S = {}, OV = {}, curSection = 'home', navSeq = 0;
const cache = {};

/* ---------- utils ---------- */
const $ = (s, r = document) => r.querySelector(s);
function add(e, kids) { for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); } }
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids); return e;
}
// Fonts picked in the admin panel. Only names from this list are loaded, so a stored value can't inject anything.
const FONTS = ['Cairo','Tajawal','Almarai','Noto Kufi Arabic','Readex Pro','Changa','El Messiri','Amiri'];
function applyFonts() {
  const head = FONTS.includes(S.font_head) ? S.font_head : '', body = FONTS.includes(S.font_body) ? S.font_body : '';
  if (!head && !body) return;
  const fam = [...new Set([head, body].filter(Boolean))].map(n => 'family=' + n.replace(/ /g, '+') + ':wght@400;700').join('&');
  const stack = n => '"' + n + '","IBM Plex Sans Arabic","IBM Plex Sans","Segoe UI",Tahoma,sans-serif';
  document.head.append(h('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?' + fam + '&display=swap' }),
    h('style', null, (body ? 'html body,html[dir=rtl] body{font-family:' + stack(body) + '}' : '') + (head ? 'html body h1,html body h2,html body h3,html body h4{font-family:' + stack(head) + '}' : body ? 'html body h1,html body h2,html body h3,html body h4{font-family:inherit}' : '')));
}
const icon = name => { const s = document.createElement('span'); s.innerHTML = ICONS[name]; s.style.display = 'contents'; return s; };
const t = (k, vars) => {
  let s = (OV[lang] && OV[lang][k]) || (I18N[lang] && I18N[lang][k]) || I18N.en[k] || k;
  if (vars) for (const [a, b] of Object.entries(vars)) s = s.replaceAll('{' + a + '}', b);
  return s;
};
const ml = o => (o && (o[lang] || o.ar || o.en || o.fr)) || '';
const lines = o => ml(o).split('\n').map(x => x.trim()).filter(Boolean);
const num = n => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : lang).format(n);
const money = (n, cur) => n == null ? '' : `${num(n)} ${cur || ''}`.trim();
const optLabel = v => v ? t('opt.' + v) : '';
const L = p => `/${lang}${p || ''}`;
const sectionPath = (sec, id) => L(`/${SLUGS[sec]}${id ? '/' + id : ''}`);

async function api(url, opts) {
  const r = await fetch(url, opts); if (!r.ok) throw new Error(r.status); return r.json();
}
function items(type) {
  const c = cache[type];
  if (c && Date.now() - c.t < 60000) return c.p;
  const p = api('/api/public/items?type=' + type); cache[type] = { t: Date.now(), p };
  p.catch(() => delete cache[type]); return p;
}
function track(type, section, itemType, itemId) {
  const body = { type, section, lang }; if (itemId != null) { body.item_type = itemType; body.item_id = itemId; }
  fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
}
function toast(msg) { const e = h('div', { class: 'toast', role: 'status' }, msg); document.body.append(e); setTimeout(() => e.remove(), 3500); }

/* ---------- unified WhatsApp component ---------- */
function waNumber() {
  const m = /^https?:\/\/wa\.me\/(\d{10,15})\/?$/.exec(S.whatsapp_url || '');
  if (m) return m[1];
  let p = String(S.phone || '').replace(/[^\d+]/g, '');
  if (p.startsWith('+')) p = p.slice(1); else if (p.startsWith('00')) p = p.slice(2); else if (/^0\d{9,10}$/.test(p)) p = '20' + p.slice(1);
  return /^\d{10,15}$/.test(p) ? p : '';
}
function waButton(message, ctx = {}) {
  const a = h('a', { class: 'wa-btn', href: S.whatsapp_url, target: '_blank', rel: 'noopener noreferrer' }, icon('wa'), t('wa'));
  a.addEventListener('click', () => {
    track('wa', ctx.section || curSection, ctx.itemType, ctx.itemId);
    const msg = typeof message === 'function' ? message() : message;
    // wa.me/message/... cannot carry text; with the company number we can prefill the chat.
    const num = waNumber();
    a.href = msg && num ? `https://wa.me/${num}?text=${encodeURIComponent(msg)}` : S.whatsapp_url;
    if (msg && navigator.clipboard) navigator.clipboard.writeText(msg).catch(() => {});
  });
  return a;
}
// Opens the place in Google Maps (no embedded map: nothing external is loaded on our pages)
function mapButton(p) {
  const q = [ml(p.district), ml(p.city), p.country ? optLabel(p.country) : ''].filter(Boolean).join(' ');
  if (!q) return null;
  return h('a', { class: 'btn btn-line', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q), target: '_blank', rel: 'noopener noreferrer' }, '📍 ' + t('map.btn'));
}
// "Request a quote": a short form whose request lands in the admin inbox, then offers to continue on WhatsApp.
function quoteButton(itemType, id, name, extra) {
  const b = h('button', { type: 'button', class: 'btn btn-line quote-btn' }, t('quote.btn'));
  b.addEventListener('click', () => quoteModal(itemType, id, name, extra, b));
  return b;
}
function quoteModal(itemType, id, name, extra, opener) {
  const f = (type, ph, max, ac) => h('input', { type, maxlength: max, autocomplete: ac || 'off', placeholder: ph || '' });
  const nm = f('text', '', 80, 'name'), ph = f('tel', '', 30, 'tel'), em = f('email', '', 120, 'email'); ph.setAttribute('dir', 'ltr'); em.setAttribute('dir', 'ltr'); ph.inputMode = 'tel';
  const msg = h('textarea', { maxlength: 1000, rows: 3 }); const trap = h('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true', style: 'position:absolute;left:-9999px;opacity:0;height:0' });
  const err = h('div', { class: 'err', role: 'alert' }); const send = h('button', { type: 'submit', class: 'btn btn-gold', style: 'flex:1' }, t('quote.send'));
  const close = () => { overlay.remove(); opener && opener.focus(); };
  const body = h('form', { novalidate: true, onsubmit: async e => {
    e.preventDefault(); err.textContent = '';
    const ex = (extra && extra()) || {};
    send.disabled = true; send.textContent = t('quote.sending');
    try {
      const r = await fetch('/api/public/leads', { method: 'POST', headers: { 'X-Requested-With': 'sawa', 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: ex.from ? 'booking' : 'quote', itemType, itemId: id, name: nm.value, phone: ph.value, email: em.value, message: msg.value, website: trap.value, lang, from: ex.from, to: ex.to }), signal: AbortSignal.timeout(20000) });
      if (r.status === 201 || r.status === 200) {
        track('wa', curSection, itemType, id);
        const text = t('msg.general', { company: ml(S.company_name) }) + (name ? ' ' + t('quote.about', { name }) : '') + ' — ' + nm.value;
        const n = waNumber();
        form.replaceChildren(h('h3', null, t('quote.thanks')), h('p', null, t('quote.thanks2')), h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, n ? h('a', { class: 'wa-btn', href: 'https://wa.me/' + n + '?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener noreferrer' }, icon('wa'), t('wa')) : null, h('button', { type: 'button', class: 'btn btn-line', onclick: close }, t('quote.cancel'))));
        return;
      }
      err.textContent = r.status === 429 ? t('quote.many') : r.status === 422 ? t('quote.bad') : t('quote.err');
    } catch { err.textContent = t('quote.err'); }
    send.disabled = false; send.textContent = t('quote.send');
  } },
    h('h3', null, t('quote.title')), name ? h('p', { style: 'margin:0;color:var(--silver)' }, t('quote.about', { name })) : null,
    h('label', { class: 'f' }, t('quote.name'), nm), h('label', { class: 'f' }, t('quote.phone'), ph), h('label', { class: 'f' }, t('quote.email'), em), h('label', { class: 'f' }, t('quote.msg'), msg), trap, err,
    h('div', { style: 'display:flex;gap:10px' }, send, h('button', { type: 'button', class: 'btn btn-line', style: 'flex:1', onclick: close }, t('quote.cancel'))));
  const form = body;
  const overlay = h('div', { class: 'modal', onclick: e => { if (e.target === overlay) close(); }, onkeydown: e => { if (e.key === 'Escape') close(); } }, form);
  document.body.appendChild(overlay); nm.focus();
}
function waFloat() {
  const a = h('a', { class: 'wa-float', href: S.whatsapp_url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': t('wa') }, icon('wa'));
  a.addEventListener('click', () => track('wa', curSection));
  return a;
}

/* ---------- shared UI ---------- */
function setMeta(title, desc) {
  const co = ml(S.company_name);
  document.title = title && title !== co ? `${title} | ${co}` : co;
  const m = $('meta[name=description]'); if (m && desc) m.setAttribute('content', desc);
}
const state = (kind) => kind === 'loading' ? h('div', { class: 'state' }, h('div', { class: 'spin' }), t('common.loading')) : h('div', { class: 'state' }, t(kind === 'error' ? 'common.error' : 'common.empty'));
function ph(sec) { return h('div', { class: 'ph' }, icon(sec)); }
// A file the DB still points to can be missing on disk (e.g. after a data restore with no binaries) — fall back to the placeholder rather than showing a broken-image icon.
// card-sized copy of an uploaded photo when the server has one (it falls back to the original by itself)
const small = src => (/^\/uploads\/[a-f0-9]{24}\.(png|jpe?g)$/.test(src || '') ? src.replace('/uploads/', '/uploads/w640/') : src);
function cardImg(src, alt, sec, w, hh) {
  const el = h('img', { src: small(src), alt, loading: 'lazy', decoding: 'async', width: w, height: hh, onerror: () => el.replaceWith(ph(sec)) });
  return el;
}
function badge(status) { return h('span', { class: 'badge' + (status === 'available' ? '' : ' off') }, optLabel(status)); }
function link(href, cls, ...kids) { return h('a', { href, class: cls, 'data-link': '' }, ...kids); }
function spec(label, value) { return value || value === 0 ? h('div', { class: 'spec' }, h('small', null, label), h('b', null, String(value))) : null; }
function textBlock(label, o) { const v = typeof o === 'string' ? o : ml(o); return v ? h('div', null, h('h3', null, label), h('div', { class: 'txt' }, v)) : null; }
function listBlock(label, o) { const ls = lines(o); return ls.length ? h('div', null, h('h3', null, label), h('ul', { class: 'list' }, ls.map(x => h('li', null, x)))) : null; }
function distinct(arr, fn) { return [...new Set(arr.map(fn).filter(Boolean))]; }
function sel(label, options, value, onchange, allLabel) {
  const s = h('select', { onchange: e => onchange(e.target.value) }, h('option', { value: '' }, allLabel || t('common.all')), options.map(o => h('option', { value: o.v, selected: o.v === value }, o.l)));
  return h('label', { class: 'f' }, label, s);
}
function inp(label, type, value, onchange, ph) {
  return h('label', { class: 'f' }, label, h('input', { type, value: value ?? '', placeholder: ph || '', min: type === 'number' ? 0 : null, oninput: e => onchange(e.target.value) }));
}
function gallery(images, white, sec) {
  if (!images || !images.length) return h('div', { class: 'gal' }, h('div', { class: 'main' }, ph(sec)));
  const mainBox = h('div', { class: 'main' });
  const showMain = src => { const img = h('img', { src, alt: '', width: 800, height: 600, onerror: () => mainBox.replaceChildren(ph(sec)) }); mainBox.replaceChildren(img); };
  showMain(images[0]);
  const btns = images.map((src, i) => {
    const b = h('button', { type: 'button', 'aria-label': `${t('common.gallery')} ${i + 1}`, 'aria-current': i === 0 ? 'true' : 'false', onclick: () => { showMain(src); btns.forEach(x => x.setAttribute('aria-current', x === b ? 'true' : 'false')); } },
      h('img', { src: small(src), alt: '', loading: 'lazy', decoding: 'async', onerror: e => e.target.closest('button').remove() }));
    return b;
  });
  return h('div', { class: 'gal' + (white ? ' white' : '') }, mainBox, images.length > 1 ? h('div', { class: 'thumbs' }, btns) : null);
}
function crumbs(sec, name) {
  return h('nav', { class: 'crumb wrap', 'aria-label': 'breadcrumb' }, link(L('/'), '', t('nav.home')), ' / ', name ? link(sectionPath(sec), '', t('nav.' + sec)) : t('nav.' + sec), name ? ' / ' + name : '');
}
function pageHead(sec, title, sub) { return h('section', { class: 'sec phead' }, h('div', { class: 'wrap' }, h('div', { class: 'sechead' }, h('div', null, t('nav.' + sec) !== title ? h('div', { class: 'kicker' }, t('nav.' + sec)) : null, h('h1', null, title), sub ? h('p', { class: 'sub' }, sub) : null)))); }

/* ---------- cards ---------- */
function carCard(c) {
  const img = c.images && c.images[0];
  return link(sectionPath('cars', c.id), 'card hrow', img ? cardImg(img, ml(c.name), 'cars', 600, 450) : ph('cars'),
    h('div', { class: 'body' }, h('h3', null, ml(c.name)),
      h('div', { class: 'meta' }, [[c.brand, c.model, c.year].filter(Boolean).join(' · '), c.seats ? `${c.seats} ${t('f.seats')}` : null, c.transmission ? optLabel(c.transmission) : null].filter(Boolean).join(' · ')),
      h('div', { class: 'meta' }, [c.country ? optLabel(c.country) : null, ml(c.city)].filter(Boolean).join(' · ')),
      h('div', null, badge(c.status)),
      h('div', { class: 'price' }, c.price_daily != null ? `${money(c.price_daily, c.currency)} / ${t('per.day')}` : t('price.contact'))));
}
function propCard(p) {
  const img = p.images && p.images[0];
  return link(sectionPath('realestate', p.id), 'card hrow', img ? cardImg(img, ml(p.title), 'realestate', 600, 450) : ph('realestate'),
    h('div', { class: 'body' }, h('h3', null, ml(p.title)), h('div', { class: 'meta' }, [optLabel(p.ptype), p.size ? `${num(p.size)} ${t('f.sqm')}` : null].filter(Boolean).join(' · ')),
      h('div', { class: 'meta' }, [optLabel(p.country), ml(p.city), ml(p.district)].filter(Boolean).join(' · ')), h('div', null, badge(p.status)),
      h('div', { class: 'price' }, p.price != null ? money(p.price, p.currency) : t('price.contact'))));
}
function prodCard(p) {
  const img = p.images && p.images[0];
  return link(sectionPath('grains', p.id), 'card white', img ? cardImg(img, ml(p.name), 'grains', 600, 450) : ph('grains'),
    h('div', { class: 'body' }, h('h3', null, ml(p.name)), h('div', { class: 'meta' }, ml(p.origin) ? `${t('f.origin')}: ${ml(p.origin)}` : null), p.description ? h('div', { class: 'meta' }, ml(p.description).slice(0, 110)) : null));
}
function svcCard(s) {
  const img = s.images && s.images[0];
  return link(sectionPath('petroleum', s.id), 'card', img ? cardImg(img, ml(s.name), 'petroleum', 600, 450) : ph('petroleum'),
    h('div', { class: 'body' }, h('h3', null, ml(s.name)), h('div', { class: 'meta' }, ml(s.description).slice(0, 140))));
}
function routeCard(r, sec) {
  return h('div', { class: 'route' }, h('h4', null, ml(r.title)), r.description ? h('p', null, ml(r.description)) : null,
    waButton(t('msg.route', { name: ml(r.title) }), { section: sec }));
}
const grid = (nodes) => h('div', { class: 'grid reveal' }, nodes);

/* ---------- pages ---------- */
function soundBtn(v) {
  const b = h('button', { type: 'button', class: 'vid-sound' }, t('vid.on'));
  b.addEventListener('click', () => { v.muted = !v.muted; if (!v.muted) { v.volume = 1; v.play && v.play().catch(() => {}); } if (!v.muted) b.hidden = true; });
  v.addEventListener('volumechange', () => { b.hidden = !v.muted; });
  return b;
}
async function pageHome() {
  const order = (S.home_order && S.home_order.length ? S.home_order : ['cars', 'realestate', 'grains', 'petroleum']);
  const co = ml(S.company_name);
  setMeta(co, ml(S.seo_description));
  const countries = lines(S.countries);
  // The DB can point at an upload file that no longer exists on disk (e.g. after a data restore with no binaries);
  // fall back to the plain gradient hero instead of a photo frame with nothing in it.
  const heroImg = S.hero_image ? h('img', { src: S.hero_image, alt: '', class: 'hero-bg', onerror: () => { heroImg.remove(); hero.classList.remove('img'); } }) : null;
    const heroVid = S.hero_video ? h('div', { class: 'hero-video' }, h('video', { src: S.hero_video, controls: true, playsinline: true, muted: true, autoplay: true, loop: true, preload: 'auto', onerror: () => { heroVid.remove(); hero.classList.remove('hv'); } })) : null;
  if (heroVid) { const hv = heroVid.firstChild; hv.muted = true; hv.defaultMuted = true; hv.play && hv.play().catch(() => {}); heroVid.append(soundBtn(hv)); }
  const wrapEl = h('div', { class: 'wrap' });
  const hero = h('section', { class: 'hero' + (S.hero_image ? ' img' : '') + (heroVid ? ' hv' : '') }, heroImg, wrapEl);
  wrapEl.append(h('div', { class: 'hero-panel' }, ml(S.tagline) ? h('div', { class: 'kicker' }, co) : null, h('h1', null, ml(S.tagline) || co), heroVid,
      h('div', { class: 'row' }, waButton(t('msg.general', { company: co }), { section: 'home' }))));
  // "Our activities": products stay hidden until a section is tapped; they hide again after 10 s without interaction.
  const SECS = { cars: ['car', carCard], realestate: ['property', propCard], grains: ['product', prodCard], petroleum: ['petservice', svcCard] };
  const panel = h('div', { class: 'act-panel', hidden: true, 'aria-live': 'polite' });
  let openSec = null, timer = null, token = 0;
  const tileEls = {};
  const closePanel = () => { clearTimeout(timer); openSec = null; token++; panel.hidden = true; panel.replaceChildren(); Object.values(tileEls).forEach(e => { e.classList.remove('on'); e.setAttribute('aria-expanded', 'false'); }); };
  const arm = () => { clearTimeout(timer); if (openSec) timer = setTimeout(closePanel, 10000); };
  ['pointerdown', 'pointermove', 'touchstart', 'keydown', 'scroll', 'wheel'].forEach(ev => panel.addEventListener(ev, arm, { passive: true }));
  const openPanel = async sec => {
    if (openSec === sec) { closePanel(); return; }
    closePanel(); openSec = sec; const my = ++token;
    tileEls[sec].classList.add('on'); tileEls[sec].setAttribute('aria-expanded', 'true');
    panel.hidden = false; panel.replaceChildren(state('loading')); arm();
    let list = [];
    try { list = await items(SECS[sec] ? SECS[sec][0] : sec); } catch {}
    if (my !== token) return;
    let shown = list;
    if (sec === 'cars') shown = [...list.filter(c => c.featured), ...list.filter(c => !c.featured)].filter(c => c.status === 'available');
    const card = SECS[sec] ? SECS[sec][1] : null;
    panel.replaceChildren(h('h3', { class: 'act-title' }, t('nav.' + sec)),
      shown.length && card ? grid(shown.slice(0, 6).map(card)) : state('empty'),
      h('div', { class: 'row', style: 'margin-top:16px' }, link(sectionPath(sec), 'btn btn-gold', t('home.cars.all')), waButton(t('msg.general', { company: co }), { section: sec })));
    arm();
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const tiles = h('div', { class: 'tiles' }, order.map(sec => {
    const el = h('button', { type: 'button', class: 'tile tl-' + sec, 'aria-expanded': 'false' }, S['img_' + sec] ? (() => { const im = h('img', { src: S['img_' + sec], alt: '', loading: 'lazy', onerror: () => im.remove() }); return im; })() : null, 
      h('div', { class: 't' }, h('h3', null, ml(S['card_title_' + sec]) || t('nav.' + sec)), h('p', null, ml(S['card_text_' + sec]) || t('card.' + sec)), h('span', { class: 'go' }, (ml(S['card_btn_' + sec]) || t('home.explore')) + (lang === 'ar' ? ' ←' : ' →'))));
    el.addEventListener('click', () => {
      if (matchMedia('(max-width: 900px), (hover: none)').matches) { const a = link(sectionPath(sec), ''); a.style.display = 'none'; document.body.append(a); a.click(); a.remove(); }
      else openPanel(sec);
    }); tileEls[sec] = el; return el;
  }));
  const presence = h('section', { class: 'sec' }, h('div', { class: 'wrap' }, h('div', { class: 'kicker' }, t('presence.title')), h('h2', null, ml(S.presence_text) ? ml(S.presence_text) : t('presence.default')),
    ml(S.hq) ? h('p', { class: 'sub' }, `${t('presence.sub')} ${ml(S.hq)}`) : null, h('div', { class: 'chips' }, countries.map(c => h('span', { class: 'chip' }, c)))));
  return h('div', null, h('section', { class: 'sec acts' }, h('div', { class: 'wrap' }, h('h2', null, t('home.sections')), tiles, panel)), hero, presence);
}

async function pageCars() {
  setMeta(t('cars.title'), t('cars.sub'));
  const holder = h('div', { class: 'wrap' }, state('loading'));
  const root = h('div', null, pageHead('cars', t('cars.title'), t('cars.sub')), h('section', { class: 'sec', style: 'padding-top:0' }, holder));
  items('car').then(cars => {
    const f = { q: '', country: '', city: '', brand: '', status: '' };
    const out = h('div'), bar = h('div', { class: 'filters' }), { tog, update } = foldFilters(bar, f);
    const draw = () => {
      update();
      const q = f.q.toLowerCase();
      const res = cars.filter(c => (!q || `${ml(c.name)} ${c.brand} ${c.model}`.toLowerCase().includes(q)) && (!f.country || c.country === f.country) && (!f.city || ml(c.city) === f.city) && (!f.brand || c.brand === f.brand) && (!f.status || c.status === f.status));
      out.replaceChildren(h('p', { class: 'count' }, `${num(res.length)} ${t('common.results')}`), res.length ? grid(res.map(carCard)) : state('empty'));
    };
    const buildBar = () => bar.replaceChildren(inp(t('common.search'), 'search', f.q, v => { f.q = v; draw(); }),
      sel(t('f.country'), distinct(cars, c => c.country).map(v => ({ v, l: optLabel(v) })), f.country, v => { f.country = v; draw(); }),
      sel(t('f.city'), distinct(cars, c => ml(c.city)).map(v => ({ v, l: v })), f.city, v => { f.city = v; draw(); }),
      sel(t('f.brand'), distinct(cars, c => c.brand).map(v => ({ v, l: v })), f.brand, v => { f.brand = v; draw(); }, t('cars.brand')),
      sel(t('f.status'), ['available', 'unavailable'].map(v => ({ v, l: optLabel(v) })), f.status, v => { f.status = v; draw(); }),
      h('button', { class: 'btn btn-line', type: 'button', onclick: () => { Object.assign(f, { q: '', country: '', city: '', brand: '', status: '' }); buildBar(); draw(); } }, t('common.reset')));
    holder.replaceChildren(...(cars.length ? [tog, bar, out] : [state('empty')])); if (cars.length) { buildBar(); draw(); }
  }).catch(() => holder.replaceChildren(state('error')));
  return root;
}

function rentalBox(c) {
  const co = ml(S.company_name);
  const from = h('input', { type: 'datetime-local', id: 'rf' }), to = h('input', { type: 'datetime-local', id: 'rt' });
  const notes = h('textarea', { rows: 2, maxlength: 500, placeholder: t('rent.notes.ph') });
  const calc = h('div', { class: 'calc', 'aria-live': 'polite' }, t('rent.pick'));
  let info = null, seq = 0;
  const fmtDt = v => new Date(v).toLocaleString(lang === 'ar' ? 'ar-EG' : lang, { dateStyle: 'medium', timeStyle: 'short' });
  const estimate = days => {
    let rest = days, total = 0;
    if (c.price_monthly != null && rest >= 30) { const m = Math.floor(rest / 30); total += m * c.price_monthly; rest -= m * 30; }
    if (c.price_weekly != null && rest >= 7) { const w = Math.floor(rest / 7); total += w * c.price_weekly; rest -= w * 7; }
    if (c.price_daily != null) total += rest * c.price_daily; else if (rest > 0 && !total) return null;
    return total;
  };
  const update = async () => {
    info = null; const my = ++seq;
    if (c.status !== 'available') { calc.replaceChildren(h('span', { class: 'bad' }, t('rent.unavailable'))); return; }
    if (!from.value || !to.value) { calc.replaceChildren(t('rent.pick')); return; }
    const ms = new Date(to.value) - new Date(from.value);
    if (!(ms > 0)) { calc.replaceChildren(h('span', { class: 'bad' }, t('rent.invalid'))); return; }
    const days = Math.ceil(ms / 864e5), est = estimate(days);
    info = { days, price: est == null ? t('price.contact') : money(est, c.currency) };
    calc.replaceChildren(t('rent.checking'));
    let av = null; try { av = await api(`/api/public/cars/${c.id}/availability?from=${from.value.slice(0, 10)}&to=${to.value.slice(0, 10)}`); } catch {}
    if (my !== seq) return;
    info.av = av;
    calc.replaceChildren(h('div', null, `${t('rent.duration')}: `, h('b', null, `${num(days)} ${t('rent.days')}`)), h('div', null, `${t('rent.estimate')}: `, h('b', null, info.price)),
      av ? h('div', { class: av.available ? 'ok' : 'bad' }, av.available ? t('rent.ok') : t('rent.busy')) : null);
  };
  const now = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16); from.min = to.min = now;
  from.addEventListener('change', () => { if (to.value && to.value <= from.value) to.value = ''; to.min = from.value || now; update(); }); to.addEventListener('change', update);
  const msg = () => info && from.value && to.value ? t('msg.rent', { name: ml(c.name), from: fmtDt(from.value), to: fmtDt(to.value), days: num(info.days), price: info.price, notes: notes.value.trim() ? `\n*${t('rent.notes')}:* ${notes.value.trim()}\n` : '' }) : t('msg.car', { name: ml(c.name) });
  return h('div', { class: 'box' }, h('h3', null, t('rent.title')), h('div', { class: 'two' }, h('label', { class: 'f' }, t('rent.pickup'), from), h('label', { class: 'f' }, t('rent.return'), to)), calc,
    h('label', { class: 'f' }, t('rent.notes'), notes),
    waButton(msg, { section: 'cars', itemType: 'car', itemId: c.id }), quoteButton('car', c.id, ml(c.name), () => ({ from: from.value || undefined, to: to.value || undefined })), shareButton(ml(c.name)), printButton(), h('p', { class: 'note' }, t('rent.note')));
}

async function pageCar(id) {
  const c = await api('/api/public/items/' + id);
  if (c.type !== 'car') throw new Error('404');
  setMeta(ml(c.name), ml(c.description).slice(0, 160)); track('view', 'cars', 'car', c.id);
  const prices = [c.price_daily != null ? `${money(c.price_daily, c.currency)} / ${t('per.day')}` : null, c.price_weekly != null ? `${money(c.price_weekly, c.currency)} / ${t('per.week')}` : null, c.price_monthly != null ? `${money(c.price_monthly, c.currency)} / ${t('per.month')}` : null].filter(Boolean);
  return h('div', null, crumbs('cars', ml(c.name)), h('div', { class: 'wrap detail' }, gallery(c.images, false, 'cars'),
    h('div', { class: 'info' }, h('h1', null, ml(c.name)), badge(c.status), h('div', { class: 'bigprice' }, prices.length ? prices.map(p => h('div', null, p)) : t('price.contact')),
      h('div', { class: 'specs' }, spec(t('f.brand'), c.brand), spec(t('f.model'), c.model), spec(t('f.year'), c.year), spec(t('f.seats'), c.seats), spec(t('f.transmission'), optLabel(c.transmission)), spec(t('f.fuel'), optLabel(c.fuel)), spec(t('f.country'), optLabel(c.country)), spec(t('f.city'), ml(c.city)), spec(t('f.pickup'), ml(c.pickup))),
      rentalBox(c), availabilityCalendar(c.id), listBlock(t('f.specs'), c.specs), textBlock(t('f.description'), c.description))));
}

function flagshipVideo(src) {
  const v = h('video', { src, controls: true, playsinline: true, muted: true, autoplay: true, loop: true, preload: 'auto', onerror: () => box.remove() });
  v.muted = true; v.defaultMuted = true;
  const box = h('div', { class: 'flagship' }, h('div', { class: 'flag-badge' }, t('re.flagship')), h('div', { class: 'hero-video' }, v));
  v.play && v.play().catch(() => {});
  box.lastChild.append(soundBtn(v));
  return box;
}
async function pageRealEstate() {
  setMeta(t('re.title'), t('re.sub'));
  const holder = h('div', { class: 'wrap' }, state('loading'));
  const root = h('div', null, pageHead('realestate', t('re.title'), t('re.sub')), h('section', { class: 'sec', style: 'padding-top:0' }, S.realestate_video ? h('div', { class: 'wrap' }, flagshipVideo(S.realestate_video)) : null, holder));
  items('property').then(list => {
    const f = { country: '', city: '', ptype: '', status: '', amin: '', amax: '', pmin: '', pmax: '' };
    const out = h('div'), bar = h('div', { class: 'filters' }), { tog, update } = foldFilters(bar, f);
    const draw = () => {
      update();
      const res = list.filter(p => (!f.country || p.country === f.country) && (!f.city || ml(p.city) === f.city) && (!f.ptype || p.ptype === f.ptype) && (!f.status || p.status === f.status)
        && (f.amin === '' || (p.size != null && p.size >= +f.amin)) && (f.amax === '' || (p.size != null && p.size <= +f.amax)) && (f.pmin === '' || (p.price != null && p.price >= +f.pmin)) && (f.pmax === '' || (p.price != null && p.price <= +f.pmax)));
      out.replaceChildren(h('p', { class: 'count' }, `${num(res.length)} ${t('common.results')}`), res.length ? grid(res.map(propCard)) : state('empty'));
    };
    const buildBar = () => bar.replaceChildren(
      sel(t('f.country'), distinct(list, p => p.country).map(v => ({ v, l: optLabel(v) })), f.country, v => { f.country = v; draw(); }),
      sel(t('f.city'), distinct(list.filter(p => !f.country || p.country === f.country), p => ml(p.city)).map(v => ({ v, l: v })), f.city, v => { f.city = v; draw(); }),
      sel(t('f.type'), distinct(list, p => p.ptype).map(v => ({ v, l: optLabel(v) })), f.ptype, v => { f.ptype = v; draw(); }),
      sel(t('f.status'), ['available', 'sold', 'rented', 'unavailable'].map(v => ({ v, l: optLabel(v) })), f.status, v => { f.status = v; draw(); }),
      inp(t('re.areaFrom'), 'number', f.amin, v => { f.amin = v; draw(); }), inp(t('re.areaTo'), 'number', f.amax, v => { f.amax = v; draw(); }),
      inp(t('re.priceFrom'), 'number', f.pmin, v => { f.pmin = v; draw(); }), inp(t('re.priceTo'), 'number', f.pmax, v => { f.pmax = v; draw(); }),
      h('button', { class: 'btn btn-line', type: 'button', onclick: () => { Object.assign(f, { country: '', city: '', ptype: '', status: '', amin: '', amax: '', pmin: '', pmax: '' }); buildBar(); draw(); } }, t('common.reset')));
    holder.replaceChildren(...(list.length ? [tog, bar, out] : [state('empty')])); if (list.length) { buildBar(); draw(); }
  }).catch(() => holder.replaceChildren(state('error')));
  return root;
}

async function pageProperty(id) {
  const p = await api('/api/public/items/' + id);
  if (p.type !== 'property') throw new Error('404');
  setMeta(ml(p.title), ml(p.description).slice(0, 160)); track('view', 'realestate', 'property', p.id);
  return h('div', null, crumbs('realestate', ml(p.title)), h('div', { class: 'wrap detail' }, gallery(p.images, false, 'realestate'),
    h('div', { class: 'info' }, h('h1', null, ml(p.title)), badge(p.status), h('div', { class: 'bigprice' }, p.price != null ? money(p.price, p.currency) : t('price.contact')),
      h('div', { class: 'specs' }, spec(t('f.type'), optLabel(p.ptype)), spec(t('f.size'), p.size ? `${num(p.size)} ${t('f.sqm')}` : ''), spec(t('f.country'), optLabel(p.country)), spec(t('f.city'), ml(p.city)), spec(t('f.district'), ml(p.district)), spec(t('f.bedrooms'), p.bedrooms), spec(t('f.bathrooms'), p.bathrooms)),
      h('div', { class: 'row', style: 'margin:16px 0' }, waButton(t('msg.property', { name: ml(p.title) }), { section: 'realestate', itemType: 'property', itemId: p.id }), quoteButton('property', p.id, ml(p.title)), shareButton(ml(p.title)), printButton(), mapButton(p)),
      textBlock(t('f.description'), p.description), listBlock(t('f.details'), p.details),
      p.videos && p.videos.length ? h('div', { class: 'vids' }, h('h3', null, t('common.videos')), p.videos.map(propVideo)) : null)));
}

async function pageGrains() {
  setMeta(t('gr.title'), t('gr.sub'));
  const holder = h('div', { class: 'wrap' }, state('loading'));
  const root = h('div', null, pageHead('grains', t('gr.title'), t('gr.sub')), h('section', { class: 'sec', style: 'padding-top:0' }, holder));
  Promise.all([items('product'), items('category'), items('route')]).then(([prods, cats, routes]) => {
    let cat = ''; const out = h('div'), chips = h('div', { class: 'chips', style: 'margin-bottom:20px' });
    const draw = () => {
      chips.replaceChildren(...(cats.length ? [{ id: '', name: { ar: t('common.all'), en: t('common.all'), fr: t('common.all') } }, ...cats].map(c => h('button', { type: 'button', class: 'chip' + (String(c.id) === String(cat) ? ' on' : ''), onclick: () => { cat = c.id; draw(); } }, ml(c.name))) : []));
      const res = prods.filter(p => !cat || p.category_id === cat);
      out.replaceChildren(res.length ? grid(res.map(prodCard)) : state('empty'));
    };
    const rts = routes.filter(r => r.section === 'grains');
    // replaceChildren() prints null as the text "null", so empty parts are dropped first
    holder.replaceChildren(...[h('h2', { style: 'margin-top:0' }, t('gr.products')), chips, out, rts.length ? h('div', { style: 'margin-top:40px' }, h('h2', null, t('gr.routes')), h('div', { class: 'grid' }, rts.map(r => routeCard(r, 'grains')))) : null].filter(Boolean));
    draw();
  }).catch(() => holder.replaceChildren(state('error')));
  return root;
}

async function pageProduct(id) {
  const [p, routes] = await Promise.all([api('/api/public/items/' + id), items('route')]);
  if (p.type !== 'product') throw new Error('404');
  setMeta(ml(p.name), ml(p.description).slice(0, 160)); track('view', 'grains', 'product', p.id);
  const cats = await items('category').catch(() => []); const cat = cats.find(c => c.id === p.category_id);
  const rts = routes.filter(r => r.section === 'grains' && r.product_id === p.id);
  return h('div', null, crumbs('grains', ml(p.name)), h('div', { class: 'wrap detail' }, gallery(p.images, true, 'grains'),
    h('div', { class: 'info' }, h('h1', null, ml(p.name)),
      h('div', { class: 'specs' }, spec(t('f.category'), cat ? ml(cat.name) : ''), spec(t('f.origin'), ml(p.origin)), spec(t('f.packaging'), ml(p.packaging)), spec(t('f.quantity'), p.quantity)),
      h('div', { class: 'row', style: 'margin:16px 0' }, waButton(t('msg.product', { name: ml(p.name) }), { section: 'grains', itemType: 'product', itemId: p.id }), quoteButton('product', p.id, ml(p.name)), shareButton(ml(p.name))),
      textBlock(t('f.description'), p.description), listBlock(t('f.specs'), p.specs),
      rts.length ? h('div', null, h('h3', null, t('gr.routes')), h('div', { style: 'display:grid;gap:12px' }, rts.map(r => routeCard(r, 'grains')))) : null)));
}

async function pageFaq() {
  setMeta(t('faq.title'), t('faq.sub'));
  const list = h('div', { class: 'faq' }, state('loading'));
  const root = h('div', null, h('section', { class: 'sec' }, h('div', { class: 'wrap' }, h('div', { class: 'sechead' }, h('div', null, h('h1', null, t('faq.title')), h('p', { class: 'sub' }, t('faq.sub')))), list)));
  items('faq').then(qs => {
    const ok = qs.filter(q => ml(q.question) && ml(q.answer));
    list.replaceChildren(...(ok.length ? ok.map(q => h('details', null, h('summary', null, ml(q.question)), h('div', { class: 'ans' }, ml(q.answer)))) : [state('empty')]));
  }).catch(() => list.replaceChildren(state('error')));
  return root;
}

async function pagePetroleum() {
  setMeta(t('pe.title'), t('pe.sub'));
  const holder = h('div', { class: 'wrap' }, state('loading'));
  const root = h('div', null, pageHead('petroleum', t('pe.title'), t('pe.sub')), h('section', { class: 'sec', style: 'padding-top:0' }, holder));
  Promise.all([items('petservice'), items('route')]).then(([svcs, routes]) => {
    const rts = routes.filter(r => r.section === 'petroleum');
    holder.replaceChildren(...[svcs.length ? h('div', null, h('h2', { style: 'margin-top:0' }, t('pe.services')), grid(svcs.map(svcCard))) : state('empty'),
      rts.length ? h('div', { style: 'margin-top:40px' }, h('h2', null, t('pe.routes')), h('div', { class: 'grid' }, rts.map(r => routeCard(r, 'petroleum')))) : null].filter(Boolean));
  }).catch(() => holder.replaceChildren(state('error')));
  return root;
}

async function pageService(id) {
  const [s, routes] = await Promise.all([api('/api/public/items/' + id), items('route')]);
  if (s.type !== 'petservice') throw new Error('404');
  setMeta(ml(s.name), ml(s.description).slice(0, 160)); track('view', 'petroleum', 'petservice', s.id);
  const rts = routes.filter(r => r.section === 'petroleum' && r.service_id === s.id);
  return h('div', null, crumbs('petroleum', ml(s.name)), h('div', { class: 'wrap detail' }, gallery(s.images, false, 'petroleum'),
    h('div', { class: 'info' }, h('h1', null, ml(s.name)), h('div', { class: 'row', style: 'margin:16px 0' }, waButton(t('msg.service', { name: ml(s.name) }), { section: 'petroleum', itemType: 'petservice', itemId: s.id }), quoteButton('petservice', s.id, ml(s.name)), shareButton(ml(s.name))),
      textBlock(t('f.description'), s.description), textBlock(t('f.marketing'), s.marketing), listBlock(t('f.derivatives'), s.derivatives), listBlock(t('f.coverage'), s.coverage), textBlock(t('f.logistics'), s.logistics),
      rts.length ? h('div', null, h('h3', null, t('pe.routes')), h('div', { style: 'display:grid;gap:12px' }, rts.map(r => routeCard(r, 'petroleum')))) : null)));
}

// Property video: once its real size is known, the box takes the video's own shape (portrait or landscape),
// as wide as the screen allows but never taller than the visible screen, so it is never stretched or cropped.
function propVideo(src) {
  const v = h('video', { src: src + '#t=0.1', controls: true, preload: 'metadata', playsinline: true, 'webkit-playsinline': true });
  v.addEventListener('loadedmetadata', () => { if (v.videoWidth && v.videoHeight) v.style.setProperty('--ar', v.videoWidth / v.videoHeight); });
  return h('div', { class: 'vid' }, v);
}
// a logo upload that has gone missing falls back to the built-in logo instead of showing broken alt text
// On phones a section's filters fold behind one button (showing how many are active) so the listings come first.
function foldFilters(bar, f) {
  bar.classList.add('fold'); bar.id = bar.id || 'flt-' + Math.random().toString(36).slice(2, 8);
  const tog = h('button', { class: 'btn btn-line ftoggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': bar.id, onclick: () => { const o = bar.classList.toggle('open'); tog.setAttribute('aria-expanded', o); } });
  const update = () => { const on = Object.values(f).filter(v => v !== '').length; tog.textContent = FILTER_TXT[lang] + (on ? ` (${num(on)})` : ''); };
  return { tog, update };
}
// Automatic translation in the visitor's browser: on the English and French pages, any text that exists only in
// Arabic (ml() falls back to Arabic) is translated by Google Translate into the page language. Text already in the
// page language is left as is. The Arabic pages load nothing external.
// Only text that is still in Arabic is sent for translation. Everything else (the page's own English/French text,
// brand names, numbers) is marked translate="no", so the translator cannot reword it ("Ville" became "Serait",
// "Kia" became "Okay"). Re-run on every change since the pages are drawn by script.
const AR_RE = /[\u0600-\u06FF]/;
function markNoTranslate(root) {
  for (const el of root.querySelectorAll ? [root, ...root.querySelectorAll('*')] : []) {
    if (el.nodeType !== 1 || el.tagName === 'FONT' || el.closest('font') || el.closest('[translate=no]') !== el && el.closest('[translate=no]')) continue; // FONT: the translator's own wrappers
    // only elements that hold text themselves: a container may still receive Arabic content later
    const holdsText = [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()) || el.tagName === 'SELECT';
    if (holdsText && !AR_RE.test(el.textContent || '')) el.setAttribute('translate', 'no');
  }
}
function autoTranslate() {
  const host = location.hostname, past = 'expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  if (lang === 'ar') { document.cookie = 'googtrans=; ' + past; document.cookie = 'googtrans=; domain=.' + host + '; ' + past; return; }
  document.cookie = `googtrans=/auto/${lang}; path=/`;
  if (window.googleTranslateElementInit) return;
  markNoTranslate(document.body);
  // the translator does not touch the tab title: once the page heading is translated, the title follows it
  let tt = null;
  const syncTitle = () => { const h1 = document.querySelector('main h1'), co = ml(S.company_name); if (h1 && AR_RE.test(document.title) && !AR_RE.test(h1.innerText)) document.title = h1.innerText.trim() + (AR_RE.test(co) ? '' : ' | ' + co); };
  new MutationObserver(() => { clearTimeout(tt); tt = setTimeout(syncTitle, 300); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.tagName !== 'FONT' && !n.closest('font,.skiptranslate,#goog-gt-tt')) markNoTranslate(n); }).observe(document.body, { childList: true, subtree: true });
  window.googleTranslateElementInit = () => { try { new google.translate.TranslateElement({ pageLanguage: 'auto', includedLanguages: lang, autoDisplay: false }, 'gt-el'); } catch {} };
  document.body.append(h('div', { id: 'gt-el', hidden: true }), h('script', { src: 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit', async: true }));
}
function logoFallback(e) { const i = e.currentTarget; if (!i.src.endsWith('/assets/img/logo.png')) i.src = '/assets/img/logo.png'; }
function page404() { setMeta(t('common.notfound')); return h('div', { class: 'wrap state' }, h('h1', null, t('common.notfound')), link(L('/'), 'btn btn-gold', t('common.home'))); }

/* ---------- layout, header, footer ---------- */
let navEl, pageEl, footEl, hdrEl;
function buildHeader() {
  const logoImg = h('img', { src: S.logo || '/assets/img/logo.png', onerror: logoFallback, alt: ml(S.company_name), width: 67, height: 60 });
  const logo = h('a', { class: 'logo', href: L('/'), 'data-link': '', 'aria-label': ml(S.company_name) }, logoImg);
  // Holding the logo for 1 second enters the admin panel (one admin session at a time)
  let hold = null, held = false, sx = 0, sy = 0;
  const cancel = () => { clearTimeout(hold); hold = null; };
  logo.style.cssText += ';-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:manipulation';
  logo.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    held = false; sx = e.clientX; sy = e.clientY; cancel();
    hold = setTimeout(() => { hold = null; held = true; enterAdmin(); }, 1000);
  });
  logo.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - sx, e.clientY - sy) > 12) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => logo.addEventListener(ev, cancel));
  logo.addEventListener('click', e => { if (held) { held = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  logo.addEventListener('contextmenu', e => e.preventDefault());
  logo.addEventListener('dragstart', e => e.preventDefault());
  const order = (S.home_order && S.home_order.length ? S.home_order : ['cars', 'realestate', 'grains', 'petroleum']);
  navEl = h('nav', { class: 'nav', id: 'nav', 'aria-label': 'main' }, order.map((s, i) => link(sectionPath(s), 'nav-' + s + (i === 0 ? ' first' : ''), t('nav.' + s))),
    h('div', { class: 'lang', role: 'group', 'aria-label': 'language' }, LANGS.map(l => h('button', { type: 'button', lang: l, 'aria-current': l === lang ? 'true' : 'false', onclick: () => switchLang(l) }, l.toUpperCase()))));
  const burger = h('button', { class: 'burger', type: 'button', 'aria-label': 'menu', 'aria-expanded': 'false', onclick: () => { const o = navEl.classList.toggle('open'); burger.setAttribute('aria-expanded', o); } }, '☰');
  const tbtn = h('button', { class: 'tbtn', type: 'button', onclick: () => { const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; window.setTheme(next); tbtn.setAttribute('aria-label', t(next === 'light' ? 'theme.dark' : 'theme.light')); } });
  tbtn.innerHTML = '<svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  tbtn.setAttribute('aria-label', t(document.documentElement.dataset.theme === 'light' ? 'theme.dark' : 'theme.light'));
  favBadge = h('span', { class: 'favcount', hidden: !favs().length }, favs().length || '');
  const fbtn = h('button', { class: 'tbtn favbtn', type: 'button', 'aria-label': t('fav.title'), onclick: openFavs }, '♡', favBadge);
  const sbtn = h('button', { class: 'tbtn', type: 'button', 'aria-label': t('search.btn'), onclick: openSearch }, '⌕');
  sbtn.style.fontSize = '1.45rem';
  hdrEl = h('header', { class: 'hdr' }, h('div', { class: 'wrap' }, logo, navEl, sbtn, fbtn, tbtn, burger));
}
const SOCIAL_SVG = {
  facebook: '<path d="M13.6 21.5v-8h2.7l.5-3.2h-3.2V8.3c0-.9.4-1.6 1.7-1.6h1.6V3.9c-.3 0-1.3-.1-2.4-.1-2.5 0-4.1 1.5-4.1 4.2v2.3H7.7v3.2h2.7v8Z"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="17.3" cy="6.7" r="1.1"/>',
  linkedin: '<rect x="3" y="9" width="4" height="12" /><circle cx="5" cy="4.5" r="2.3"/><path d="M10 9h4v2a4.6 4.6 0 0 1 4-2c3 0 4.5 1.9 4.5 5.5V21h-4v-5.8c0-1.6-.6-2.7-2-2.7-1.1 0-1.8.8-2.1 1.5-.1.3-.1.6-.1 1V21h-4Z"/>',
  x: '<path d="M4 4l7 8.3L4.3 20H6l5.9-6.7 4.4 6.7H20l-7.4-8.8L19.3 4h-1.7l-5.4 6.2L8.1 4Z"/>',
  youtube: '<path fill-rule="evenodd" d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8ZM10 15V9l5.2 3Z"/>',
  tiktok: '<path d="M14 3h2.6c.3 1.8 1.5 3.2 3.4 3.5V9c-1.3 0-2.5-.4-3.4-1.1v6.7a4.9 4.9 0 1 1-4.9-4.9c.3 0 .6 0 .9.1v2.6a2.3 2.3 0 1 0 1.6 2.2V3Z"/>',
};
function socialIcon(k) { const s = h('span', { class: 'social-ic', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24">${SOCIAL_SVG[k] || ''}</svg>`; return s; }
function buildFooter() {
  const faqLi = h('li', { hidden: true }, link(L('/faq'), '', t('faq.title')));
  items('faq').then(l => { if (l.some(q => ml(q.question) && ml(q.answer))) faqLi.hidden = false; }).catch(() => {});
  const socials = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['tiktok', 'TikTok']].filter(([k]) => S['social_' + k]);
  footEl = h('footer', { class: 'ftr' }, h('div', { class: 'wrap' }, h('div', { class: 'cols' },
    h('div', null, h('img', { src: S.logo || '/assets/img/logo.png', onerror: logoFallback, alt: ml(S.company_name), height: 80, style: 'height:80px;width:auto;margin-bottom:12px' }), h('p', { style: 'color:var(--silver);margin:0 0 14px' }, ml(S.tagline)), waButton(t('msg.general', { company: ml(S.company_name) }))),
    h('div', null, h('h4', null, t('footer.sections')), h('ul', null, ['cars', 'realestate', 'grains', 'petroleum'].map(s => h('li', null, link(sectionPath(s), '', t('nav.' + s)))), faqLi)),
    h('div', null, h('h4', null, t('footer.about')), h('ul', null, ml(S.hq) ? h('li', null, `${t('footer.hq')}: ${ml(S.hq)}`) : null, [S.phone, S.phone2].filter(Boolean).map((ph, i) => h('li', null, i === 0 ? `${t('footer.phone')}: ` : '', h('a', { href: 'tel:' + ph.replace(/[^\d+]/g, ''), dir: 'ltr' }, ph))), S.email ? h('li', null, h('a', { href: 'mailto:' + S.email }, S.email)) : null),
      socials.length ? h('div', { class: 'social-row' }, socials.map(([k, n]) => h('a', { href: S['social_' + k], target: '_blank', rel: 'noopener noreferrer', 'aria-label': n, title: n, class: 'social-btn sb-' + k }, socialIcon(k)))) : null)),
    h('div', { class: 'copy' }, h('div', null, `© ${new Date().getFullYear()} ${ml(S.company_name)}. ${t('footer.rights')}`), h('div', { class: 'credit' }, t('footer.by') + ' ', h('a', { href: 'https://deve10per.vercel.app', target: '_blank', rel: 'noopener', dir: 'ltr' }, 'Mohamed Elnil')))));
}
async function callEnter(code) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000); // a stalled connection ends as a network error
  let r; try { r = await fetch('/api/auth/enter', { method: 'POST', headers: { 'X-Requested-With': 'sawa', 'Content-Type': 'application/json' }, body: JSON.stringify(code ? { code } : {}), signal: ctl.signal }); } finally { clearTimeout(t); }
  let j = null; try { j = await r.clone().json(); } catch {}
  return { ok: r.ok, status: r.status, error: j && j.error };
}
// The code is sent by itself once it is complete (6 digits from the app, or a full recovery code) and a correct code
// signs in at once. Typing or deleting waits for a short pause first, so a longer recovery code typed without its dash
// (or a code being corrected) is not cut short; a paste or an autofill goes straight away. Confirm still works too.
function twofaModal() {
  let rec = false, picked = false, sending = false, closed = false, timer = null;
  const toAscii = s => s.replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 0x660).replace(/[\u06F0-\u06F9]/g, d => d.charCodeAt(0) - 0x6F0);
  const input = h('input', { type: 'text', autocomplete: 'one-time-code', maxlength: 11, dir: 'ltr', autocapitalize: 'off', spellcheck: 'false', 'aria-label': CODE_TITLE_TXT[lang], style: 'text-align:center;letter-spacing:.3em;font-size:1.3rem' });
  const hint = h('p', { style: 'margin:0;color:var(--silver);font-size:.85rem' });
  const err = h('div', { class: 'err', role: 'alert', 'aria-live': 'assertive' });
  const swap = h('button', { type: 'button', style: 'background:none;border:0;padding:0;color:var(--gt);font:inherit;font-size:.85rem;cursor:pointer;text-decoration:underline;justify-self:start' });
  const okBtn = h('button', { type: 'submit', class: 'btn btn-gold', style: 'flex:1' }, CONFIRM_TXT[lang]);
  const cancelBtn = h('button', { type: 'button', class: 'btn btn-line', style: 'flex:1', onclick: () => close() }, CANCEL_TXT[lang]);
  const setMode = (r, byUser) => {
    rec = r; if (byUser !== undefined) picked = byUser;
    input.inputMode = r ? 'text' : 'numeric';
    input.placeholder = r ? 'xxxxx-xxxxx' : '••••••';
    hint.textContent = (r ? REC_HINT_TXT : APP_HINT_TXT)[lang];
    swap.textContent = (r ? USE_APP_TXT : USE_REC_TXT)[lang];
  };
  // a letter or a dash means a recovery code; once they are gone it is an app code again (unless chosen with the link)
  const complete = () => {
    const v = input.value, looksRec = /[a-z-]/i.test(v);
    if (!rec && looksRec) setMode(true, false);
    else if (rec && !picked && !looksRec) setMode(false);
    return rec ? v.replace(/[^a-z0-9]/gi, '').length === 10 : /^\d{6}$/.test(v.replace(/\s/g, ''));
  };
  // once a code has gone out it cannot be called back, so the box stays open until the answer arrives
  const close = () => { if (sending) return; closed = true; clearTimeout(timer); overlay.remove(); };
  const busyUi = on => { sending = on; input.readOnly = on; okBtn.disabled = on; cancelBtn.disabled = on; if (on) { err.textContent = ''; hint.textContent = CHECKING_TXT[lang]; } else setMode(rec); };
  const send = async () => {
    clearTimeout(timer);
    const code = rec ? input.value.trim() : input.value.replace(/\s/g, '');
    if (!code || sending || closed) return;
    busyUi(true);
    let r;
    try { r = await callEnter(code); } catch { busyUi(false); err.textContent = NET_ERR_TXT[lang]; input.focus(); return; }
    if (r.ok) { closed = true; location.href = '/admin'; return; }
    busyUi(false);
    if (r.status === 429) { err.textContent = LOCKED_TXT[lang]; input.value = ''; return; }
    if (r.status === 409) { close(); alert(BUSY_TXT[lang]); return; }
    err.textContent = (r.error === 'used_code' ? USED_TXT : BAD_CODE_TXT)[lang]; input.value = ''; complete(); input.focus();
  };
  input.addEventListener('input', e => {
    clearTimeout(timer);
    if (/[\u0660-\u0669\u06F0-\u06F9]/.test(input.value)) input.value = toAscii(input.value);
    if (err.textContent && input.value) err.textContent = '';
    if (!complete()) return;
    const whole = !e.inputType || /^insert(FromPaste|FromDrop|ReplacementText)/.test(e.inputType); // paste, drop, autofill
    if (whole) send(); else timer = setTimeout(() => { if (complete()) send(); }, 800);
  });
  swap.addEventListener('click', () => { if (sending) return; clearTimeout(timer); setMode(!rec, !rec); input.value = ''; err.textContent = ''; input.focus(); });
  const overlay = h('div', { class: 'modal', onclick: e => { if (e.target === overlay) close(); } },
    h('form', { onsubmit: e => { e.preventDefault(); send(); } },
      h('h3', null, CODE_TITLE_TXT[lang]),
      input, hint, err, swap,
      h('div', { style: 'display:flex;gap:10px' }, okBtn, cancelBtn)));
  setMode(false);
  document.body.appendChild(overlay);
  input.focus();
}
async function enterAdmin() {
  try {
    const r = await callEnter();
    if (r.ok) { location.href = '/admin'; return; }
    if (r.status === 401 && r.error === 'need_code') return twofaModal();
    if (r.status === 429) return alert(LOCKED_TXT[lang]);
    alert(r.status === 409 ? BUSY_TXT[lang] : 'Error');
  } catch { alert('Error'); }
}
function switchLang(l) {
  document.cookie = `lang=${l}; path=/; max-age=31536000; SameSite=Lax`;
  location.assign(location.pathname.replace(/^\/(ar|en|fr)(?=\/|$)/, '/' + l) + location.search);
}

/* ---------- router ---------- */
const ROUTE_RE = /^\/(ar|en|fr)(?:\/(cars|real-estate|grains|petroleum)(?:\/(\d+))?|\/(faq))?\/?$/;
async function route() {
  const seq = ++navSeq; const m = location.pathname.match(ROUTE_RE);
  const isFaq = !!(m && m[4]); const sec = isFaq ? 'faq' : m && m[2] ? SEC_BY_SLUG[m[2]] : 'home'; const id = m && m[3];
  curSection = m ? sec : 'home';
  navEl.classList.remove('open');
  navEl.querySelectorAll('a').forEach(a => { const on = sec !== 'home' && a.classList.contains('nav-' + sec); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  pageEl.replaceChildren(state('loading'));
  let node;
  try {
    if (!m) node = page404();
    else if (isFaq) node = await pageFaq();
    else if (sec === 'home') { node = await pageHome(); track('view', 'home'); }
    else if (id) node = await ({ cars: pageCar, realestate: pageProperty, grains: pageProduct, petroleum: pageService }[sec])(id);
    else { node = await ({ cars: pageCars, realestate: pageRealEstate, grains: pageGrains, petroleum: pagePetroleum }[sec])(); track('view', sec); }
  } catch (e) { node = String(e.message) === '404' ? page404() : state('error'); }
  if (seq !== navSeq) return;
  pageEl.replaceChildren(node); window.scrollTo(0, 0);
  if (m && m[3]) afterDetail(sec, Number(id)); else if (sec === 'home') afterHome();
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault(); history.pushState(null, '', a.getAttribute('href')); route();
});
window.addEventListener('popstate', route);

/* ---------- favorites (saved on this device) and car comparison ---------- */
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let favBadge = null, cmpBar = null;
const favs = () => store.get('sawa_fav', []);
const isFav = (ty, id) => favs().some(f => f.t === ty && f.id === id);
function toggleFav(ty, id) { const l = favs(); const i = l.findIndex(f => f.t === ty && f.id === id); if (i >= 0) l.splice(i, 1); else l.unshift({ t: ty, id }); store.set('sawa_fav', l.slice(0, 60)); if (favBadge) { favBadge.textContent = favs().length || ''; favBadge.hidden = !favs().length; } }
const cmpIds = () => store.get('sawa_cmp', []);
function toggleCmp(id) { const l = cmpIds(); const i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else if (l.length >= 3) { alert(t('cmp.max')); return false; } else l.push(id); store.set('sawa_cmp', l); drawCmpBar(); return true; }
function cardTools(type, item) {
  const heart = h('button', { type: 'button', class: 'ctool', 'aria-pressed': String(isFav(type, item.id)), title: t('fav.add') }, '♡');
  const sync = () => { const on = isFav(type, item.id); heart.setAttribute('aria-pressed', String(on)); heart.textContent = on ? '♥' : '♡'; heart.title = t(on ? 'fav.remove' : 'fav.add'); }; sync();
  const stop = e => { e.preventDefault(); e.stopPropagation(); };
  heart.addEventListener('click', e => { stop(e); toggleFav(type, item.id); sync(); });
  const kids = [heart];
  if (type === 'car') {
    const cmp = h('button', { type: 'button', class: 'ctool', title: t('cmp.add') }, '⇄');
    const s2 = () => { const on = cmpIds().includes(item.id); cmp.setAttribute('aria-pressed', String(on)); cmp.title = t(on ? 'cmp.remove' : 'cmp.add'); }; s2();
    cmp.addEventListener('click', e => { stop(e); toggleCmp(item.id); s2(); }); kids.push(cmp);
  }
  return h('div', { class: 'ctools' }, kids);
}
const wrapCard = (fn, type) => item => { const el = fn(item); el.append(cardTools(type, item)); return el; };
carCard = wrapCard(carCard, 'car'); propCard = wrapCard(propCard, 'property'); prodCard = wrapCard(prodCard, 'product'); svcCard = wrapCard(svcCard, 'petservice');
let itemsCache = {};
async function allItems(type) { return itemsCache[type] ||= await api('/api/public/items?type=' + type); }
const SEC_OF = { car: 'cars', property: 'realestate', product: 'grains', petservice: 'petroleum' };
function sheet(title, ...kids) {
  const close = () => ov.remove();
  const ov = h('div', { class: 'modal sheet', onclick: e => { if (e.target === ov) close(); }, onkeydown: e => { if (e.key === 'Escape') close(); } },
    h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'sheet-h' }, h('h3', null, title), h('button', { type: 'button', class: 'btn btn-line', onclick: close, 'aria-label': t('fav.close') }, '✕')), ...kids));
  ov.addEventListener('click', e => { if (e.target.closest && e.target.closest('a[data-link]')) ov.remove(); }); // following a link closes the sheet
  document.body.appendChild(ov); return { close, ov };
}
// Site-wide search: runs in the browser over the already-public lists (Arabic spelling variants are treated alike)
const norm = x => String(x == null ? '' : x).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const SEC_LABEL = { car: 'nav.cars', property: 'nav.realestate', product: 'nav.grains', petservice: 'nav.petroleum' };
async function openSearch() {
  const input = h('input', { type: 'search', class: 'searchin', placeholder: t('search.ph'), autocomplete: 'off', 'aria-label': t('search.title'), maxlength: 80 });
  const box = h('div', { class: 'searchres', 'aria-live': 'polite' }, h('p', { class: 'muted' }, t('search.hint')));
  const sh = sheet(t('search.title'), input, box);
  input.focus();
  let all = null; const load = async () => all ||= (await Promise.all(Object.keys(SEC_OF).map(async ty => { try { return (await allItems(ty)).map(it => ({ ty, it })); } catch { return []; } }))).flat();
  let timer = null;
  const run = async () => {
    const q = norm(input.value); if (q.length < 2) { box.replaceChildren(h('p', { class: 'muted' }, t('search.hint'))); return; }
    const words = q.split(' ').filter(Boolean); const items = await load();
    const scored = items.map(({ ty, it }) => {
      const title = norm([it.name && it.name.ar, it.name && it.name[lang], it.title && it.title.ar, it.title && it.title[lang]].join(' '));
      const other = norm([it.brand, it.model, it.year, it.city && it.city.ar, it.city && it.city[lang], it.district && it.district.ar, it.description && (it.description[lang] || it.description.ar), it.country, t(SEC_LABEL[ty])].join(' '));
      let sc = 0; for (const w of words) { if (title.includes(w)) sc += 3; else if (other.includes(w)) sc += 1; else return null; }
      return { ty, it, sc };
    }).filter(Boolean).sort((a, b) => b.sc - a.sc).slice(0, 24);
    box.replaceChildren(...(scored.length ? scored.map(({ ty, it }) => { const img = it.images && it.images[0];
      return link(sectionPath(SEC_OF[ty], it.id), 'favrow searchrow', img ? h('img', { src: small(img), alt: '', loading: 'lazy', width: 64, height: 48 }) : h('span', { class: 'favph' }, icon(SEC_OF[ty])),
        h('span', null, h('b', null, ml(it.name || it.title)), h('small', { class: 'muted', style: 'display:block' }, [t(SEC_LABEL[ty]), ml(it.city)].filter(Boolean).join(' · ')))); }) : [h('p', { class: 'muted' }, t('search.empty'))]));
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { const a = box.querySelector('a'); if (a) a.click(); } });
}
// Share this page: the phone's share sheet when available, otherwise copy the link
// Month calendar of a car: booked days are marked (dates only; nothing about who booked)
function availabilityCalendar(carId) {
  const box = h('div', { class: 'box cal' }, h('h3', null, t('cal.title')));
  const loc = lang === 'ar' ? 'ar-EG' : lang === 'fr' ? 'fr-FR' : 'en-GB';
  let ranges = [], status = 'available', month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const startMonth = new Date(month);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const body = h('div');
  const draw = () => {
    const first = new Date(month), days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), lead = first.getDay(), today = iso(new Date());
    const fmtW = new Intl.DateTimeFormat(loc, { weekday: 'short' });
    const head = Array.from({ length: 7 }, (_, i) => h('span', { class: 'cal-w' }, fmtW.format(new Date(2023, 0, 1 + i))));
    const cells = Array.from({ length: lead }, () => h('span', { class: 'cal-e' }));
    for (let d = 1; d <= days; d++) {
      const k = iso(new Date(first.getFullYear(), first.getMonth(), d)); const booked = status !== 'available' || ranges.some(([a, b]) => a <= k && b >= k);
      const cls = 'cal-d' + (k < today ? ' past' : booked ? ' booked' : ' free');
      cells.push(h('span', { class: cls, title: k < today ? t('cal.past') : booked ? t('cal.booked') : t('cal.free') }, new Intl.NumberFormat(loc).format(d)));
    }
    const prev = h('button', { type: 'button', class: 'btn btn-line sm', 'aria-label': t('cal.prev'), disabled: month <= startMonth, onclick: () => { month.setMonth(month.getMonth() - 1); draw(); } }, '‹');
    const next = h('button', { type: 'button', class: 'btn btn-line sm', 'aria-label': t('cal.next'), onclick: () => { month.setMonth(month.getMonth() + 1); draw(); } }, '›');
    body.replaceChildren(h('div', { class: 'cal-h' }, prev, h('b', null, new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric' }).format(first)), next), h('div', { class: 'cal-g' }, head, cells),
      h('div', { class: 'cal-l' }, h('span', null, h('i', { class: 'dot free' }), t('cal.free')), h('span', null, h('i', { class: 'dot booked' }), t('cal.booked'))), status !== 'available' ? h('p', { class: 'note' }, t('cal.unavail')) : null);
  };
  box.append(body); draw();
  api('/api/public/cars/' + carId + '/booked').then(r => { ranges = r.ranges || []; status = r.status || 'available'; draw(); }).catch(() => {});
  return box;
}
// Print or save the page as a PDF (the page has a clean print layout)
function printButton() { return h('button', { type: 'button', class: 'btn btn-line', onclick: () => window.print() }, '🖨 ' + t('print.btn')); }
function shareButton(title) {
  const b = h('button', { type: 'button', class: 'btn btn-line' }, '↗ ' + t('share.btn'));
  b.addEventListener('click', async () => {
    const data = { title, url: location.href };
    try { if (navigator.share) { await navigator.share(data); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(location.href); b.textContent = t('share.copied'); setTimeout(() => { b.textContent = '↗ ' + t('share.btn'); }, 2500); } catch { prompt(t('share.btn'), location.href); }
  });
  return b;
}
// Under a detail page: a few similar items (same country / brand / type first) and a trace of what was viewed
const CARD_OF = () => ({ cars: carCard, realestate: propCard, grains: prodCard, petroleum: svcCard });
const TYPE_OF = { cars: 'car', realestate: 'property', grains: 'product', petroleum: 'petservice' };
function rememberViewed(type, id) { const l = store.get('sawa_recent', []).filter(x => !(x.t === type && x.id === id)); l.unshift({ t: type, id }); store.set('sawa_recent', l.slice(0, 12)); }
async function afterDetail(sec, id) {
  const type = TYPE_OF[sec]; if (!type) return;
  rememberViewed(type, id);
  let all; try { all = await allItems(type); } catch { return; }
  const cur = all.find(x => x.id === id); if (!cur) return;
  const scored = all.filter(x => x.id !== id).map(x => ({ x, sc: (x.country && x.country === cur.country ? 2 : 0) + (x.brand && x.brand === cur.brand ? 2 : 0) + (x.ptype && x.ptype === cur.ptype ? 2 : 0) + (ml(x.city) && ml(x.city) === ml(cur.city) ? 1 : 0) }))
    .sort((a, b) => b.sc - a.sc || b.x.id - a.x.id).slice(0, 4);
  if (!scored.length || location.pathname.split('/').pop() !== String(id)) return; // the visitor already moved on
  pageEl.append(h('section', { class: 'sec' }, h('div', { class: 'wrap' }, h('h2', null, t('similar.title')), grid(scored.map(({ x }) => CARD_OF()[sec](x))))));
}
async function afterHome() {
  const l = store.get('sawa_recent', []); if (!l.length) return;
  const rows = [];
  for (const r of l) { const sec = Object.keys(TYPE_OF).find(k => TYPE_OF[k] === r.t); if (!sec) continue; try { const it = (await allItems(r.t)).find(x => x.id === r.id); if (it) rows.push({ sec, it }); } catch {} if (rows.length >= 4) break; }
  if (!rows.length || curSection !== 'home') return;
  pageEl.append(h('section', { class: 'sec' }, h('div', { class: 'wrap' }, h('h2', null, t('recent.title')), grid(rows.map(({ sec, it }) => CARD_OF()[sec](it))))));
}
async function openFavs() {
  const box = h('div'); const sh = sheet(t('fav.title'), box);
  const draw = async () => {
    const l = favs(); if (!l.length) { box.replaceChildren(h('p', { class: 'muted' }, t('fav.empty'))); return; }
    const data = {}; for (const ty of new Set(l.map(f => f.t))) { try { data[ty] = await allItems(ty); } catch { data[ty] = []; } }
    const rows = l.map(f => { const it = (data[f.t] || []).find(x => x.id === f.id); return it ? { f, it } : null; }).filter(Boolean);
    box.replaceChildren(...(rows.length ? rows.map(({ f, it }) => { const img = it.images && it.images[0]; const nm = ml(it.name || it.title);
      return h('div', { class: 'favrow' }, link(sectionPath(SEC_OF[f.t], it.id), 'favlink', img ? h('img', { src: small(img), alt: '', loading: 'lazy', width: 64, height: 48 }) : h('span', { class: 'favph' }, icon(SEC_OF[f.t])), h('span', null, nm)),
        h('button', { type: 'button', class: 'btn btn-line', onclick: () => { toggleFav(f.t, f.id); draw(); }, 'aria-label': t('fav.remove') }, '✕')); }) : [h('p', { class: 'muted' }, t('fav.empty'))]));
  };
  await draw();
}
function drawCmpBar() {
  const ids = cmpIds(); if (cmpBar) cmpBar.remove(); cmpBar = null; if (!ids.length) return;
  cmpBar = h('div', { class: 'cmpbar' }, h('span', null, t('cmp.bar') + ' (' + ids.length + ')'), h('button', { type: 'button', class: 'btn btn-gold', disabled: ids.length < 2, onclick: openCmp }, t('cmp.view')), h('button', { type: 'button', class: 'btn btn-line', onclick: () => { store.set('sawa_cmp', []); drawCmpBar(); document.querySelectorAll('.ctool[title]').forEach(b => { if (b.textContent === '⇄') b.setAttribute('aria-pressed', 'false'); }); } }, t('cmp.clear')));
  document.body.appendChild(cmpBar);
}
async function openCmp() {
  const cars = (await allItems('car')).filter(c => cmpIds().includes(c.id)); if (cars.length < 2) return;
  const rows = [['cmp.brand', c => c.brand], ['cmp.model', c => c.model], ['cmp.year', c => c.year], ['cmp.seats', c => c.seats], ['cmp.gear', c => c.transmission && optLabel(c.transmission)], ['cmp.fuel', c => c.fuel && optLabel(c.fuel)], ['cmp.price', c => c.price_daily != null ? money(c.price_daily, c.currency) : t('price.contact')], ['cmp.country', c => c.country && optLabel(c.country)], ['cmp.status', c => optLabel(c.status)]];
  sheet(t('cmp.title'), h('div', { class: 'cmpwrap' }, h('table', { class: 'cmptbl' },
    h('thead', null, h('tr', null, h('th'), cars.map(c => h('th', null, c.images && c.images[0] ? h('img', { src: small(c.images[0]), alt: '', width: 120, height: 90 }) : null, link(sectionPath('cars', c.id), '', ml(c.name)))))),
    h('tbody', null, rows.map(([k, fn]) => h('tr', null, h('th', null, t(k)), cars.map(c => h('td', null, fn(c) || '—'))))))));
}
(async function init() {
  const m = location.pathname.match(/^\/(ar|en|fr)(?=\/|$)/);
  lang = m ? m[1] : 'ar';
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.cookie = `lang=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  const root = $('#root');
  try { const b = await api('/api/public/bootstrap'); S = b.settings; OV = b.translations || {}; applyFonts(); } catch { root.replaceChildren(state('error')); return; }
  buildHeader(); buildFooter(); autoTranslate();
  pageEl = h('main', { class: 'page', id: 'main' });
  root.replaceChildren(h('a', { class: 'skip', href: '#main', 'aria-label': 'Skip to content / تخطي إلى المحتوى' }, '↓'), hdrEl, pageEl, footEl, waFloat());
  drawCmpBar();
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {}); // the site uses no service worker; drop any left from earlier tests
  route();
})();
})();
