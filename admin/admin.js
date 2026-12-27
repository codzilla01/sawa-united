(() => {
'use strict';
const LANGS = [['ar', 'العربية'], ['en', 'English'], ['fr', 'Français']];
const SEC_NAMES = { home: 'الرئيسية', cars: 'السيارات', realestate: 'العقارات', grains: 'المواد الغذائية', petroleum: 'البترول' };
const COLORS = { views: '#d4af5a', wa: '#25d366', home: '#c8ccd2', cars: '#d4af5a', realestate: '#6aa9ff', grains: '#7ed67e', petroleum: '#ff9b5e' };
let csrf = '', schema = null, me = null, view = 'dashboard';
const $ = (s, r = document) => r.querySelector(s);
function add(e, kids) { for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); } }
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  add(e, kids); return e;
}
const svg = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); add(e, kids); return e; };
function toast(msg, bad) { if (bad && msg === ENDED_MSG) return; const e = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status' }, msg); document.body.append(e); setTimeout(() => e.remove(), 3500); }
// The session can end while this page is open: idle timeout, or someone entering with the 2FA code on another
// device (that replaces this session). Say so in a bar at the top (in the page flow, so it pushes the page down rather
// than covering it; it stays in view when scrolling and can be hidden) and keep the page, so unsaved text can be copied.
let ended = false;
const ENDED_MSG = 'انتهت الجلسة';
function sessionEnded() {
  if (ended) return; ended = true;
  const bar = h('div', { class: 'ended', role: 'alert' },
    h('div', null, h('b', null, 'انتهت جلستك في هذه النافذة'),
      h('span', null, 'إمّا لأن أحداً دخل الإدارة من جهاز آخر برمز التحقق، أو لانتهاء مدة عدم النشاط. آخر تعديل لم يُحفظ؛ انسخ ما تحتاجه من الصفحة قبل المغادرة.')),
    h('div', { class: 'acts' },
      h('button', { class: 'btn gold', onclick: () => { location.href = '/'; } }, 'العودة إلى الموقع'),
      h('button', { class: 'btn', 'aria-label': 'إخفاء التنبيه', onclick: () => bar.remove() }, 'إخفاء')));
  document.body.prepend(bar);
}
async function authFetch(url, opt) {
  const r = await fetch(url, opt);
  if (r.status === 401) { sessionEnded(); throw new Error(ENDED_MSG); }
  return r;
}
async function api(url, method = 'GET', body) {
  const opt = { method, headers: { 'X-CSRF-Token': csrf } };
  if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await authFetch(url, opt);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || r.status), { details: data.details });
  return data;
}
// Photos are shrunk in the browser before upload (max 1600px wide, WebP): a 3 MB photo becomes ~150 KB, so the site stays fast.
async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 250 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 1600 / bmp.width);
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.82));
    return blob && blob.type === 'image/webp' && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' }) : file;
  } catch { return file; }
}
async function upload(file) {
  file = await shrinkImage(file);
  const r = await authFetch('/api/admin/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf, 'Content-Type': file.type || 'application/octet-stream' }, body: file });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 413 ? 'الملف كبير جداً (الصور 10MB، الفيديو 50MB)' : r.status === 415 ? 'نوع الملف غير مدعوم (JPG/PNG/WEBP/GIF أو MP4/WebM)' : 'فشل الرفع');
  return d.url;
}
const mlv = o => (o && (o.ar || o.en || o.fr)) || '';
const refCache = {};
async function refItems(type) { return refCache[type] ||= await api('/api/admin/items?type=' + type); }

// the browser draws file inputs in its own language, so ours stays hidden behind an Arabic button (still keyboard reachable)
const dropzone = (input, title, hint) => h('label', { class: 'drop' }, input, h('b', null, '+ ' + title), h('small', null, hint));

/* ---------- field editors: each returns {el, get()} ---------- */
function editor(fd, value) {
  const wrap = (...kids) => h('div', { class: 'fld' }, h('b', null, fd.label + (fd.required ? ' *' : '')), ...kids);
  switch (fd.type) {
    case 'text': case 'url': case 'number': case 'date': {
      const i = h('input', { type: fd.type === 'number' ? 'number' : fd.type === 'date' ? 'date' : 'text', step: fd.integer ? '1' : 'any', value: value ?? '', maxlength: fd.max || null, dir: fd.type === 'url' ? 'ltr' : null });
      return { el: wrap(i), get: () => i.value };
    }
    case 'ml': case 'mltext': {
      const ins = {};
      const g = h('div', { class: 'mlg' }, LANGS.map(([l, n]) => { ins[l] = fd.type === 'ml' ? h('input', { value: value?.[l] ?? '', maxlength: fd.max || 300, dir: l === 'ar' ? 'rtl' : 'ltr' }) : h('textarea', { dir: l === 'ar' ? 'rtl' : 'ltr' }, value?.[l] ?? ''); if (fd.type === 'mltext') ins[l].value = value?.[l] ?? ''; return h('label', null, n, ins[l]); }));
      return { el: wrap(g), get: () => Object.fromEntries(LANGS.map(([l]) => [l, ins[l].value])) };
    }
    case 'select': {
      const s = h('select', null, h('option', { value: '' }, fd.empty || '— اختر —'), fd.options.map(o => h('option', { value: o.v }, o.l)));
      s.value = value ?? fd.default ?? ''; return { el: wrap(s), get: () => s.value };
    }
    case 'bool': {
      const c = h('input', { type: 'checkbox' }); c.checked = value ?? fd.default ?? false;
      return { el: h('label', { class: 'f', style: 'flex-direction:row;align-items:center;gap:8px' }, c, fd.label), get: () => c.checked };
    }
    case 'ref': {
      const s = h('select', null, h('option', { value: '' }, '— بدون —')); s.value = '';
      refItems(fd.ref).then(list => { list.forEach(it => s.append(h('option', { value: it.id }, `#${it.id} ${mlv(it.name || it.title)}`))); s.value = value ?? ''; });
      return { el: wrap(s), get: () => s.value };
    }
    case 'image': case 'images': {
      const multi = fd.type === 'images'; let list = multi ? [...(value || [])] : (value ? [value] : []);
      const box = h('div', { class: 'imgs' }), file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', multiple: multi });
      const draw = () => box.replaceChildren(...list.map((u, i) => h('div', { class: 'im' }, h('img', { src: u, alt: '' }),
        h('div', null, multi && i > 0 ? h('button', { type: 'button', class: 'btn sm', title: 'تقديم', onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); } }, '↑') : null, h('button', { type: 'button', class: 'btn sm del', onclick: () => { list.splice(i, 1); draw(); } }, '✕')))));
      file.addEventListener('change', async () => {
        for (const f of file.files) {
          try { const u = await upload(f); if (multi) { if (list.length < (fd.max || 30)) list.push(u); } else list = [u]; draw(); } catch (e) { toast(e.message, true); }
        } file.value = '';
      });
      draw(); return { el: wrap(box, dropzone(file, multi ? 'اختر صوراً' : 'اختر صورة', 'JPG · PNG · WEBP · GIF')), get: () => multi ? list : (list[0] || '') };
    }
    case 'video': {
      let cur = value || ''; const box = h('div', { class: 'imgs' }), file = h('input', { type: 'file', accept: 'video/mp4,video/webm' });
      const draw = () => box.replaceChildren(...(cur ? [h('div', { class: 'im vid' }, h('video', { src: cur, controls: true, preload: 'metadata' }), h('div', null, h('button', { type: 'button', class: 'btn sm del', title: 'حذف الفيديو', onclick: () => { cur = ''; draw(); } }, '✕')))] : []));
      file.addEventListener('change', async () => { const f = file.files[0]; if (f) { try { toast('جاري رفع الفيديو…'); cur = await upload(f); draw(); } catch (e) { toast(e.message, true); } } file.value = ''; });
      draw(); return { el: wrap(box, dropzone(file, 'اختر فيديو', 'MP4 · WebM، حتى 50MB')), get: () => cur };
    }
    case 'videos': {
      let list = [...(value || [])]; const box = h('div', { class: 'imgs' }), file = h('input', { type: 'file', accept: 'video/mp4,video/webm', multiple: true });
      const draw = () => box.replaceChildren(...list.map((u, i) => h('div', { class: 'im vid' }, h('video', { src: u, controls: true, preload: 'metadata' }), h('div', null, h('button', { type: 'button', class: 'btn sm del', onclick: () => { list.splice(i, 1); draw(); } }, '✕')))));
      file.addEventListener('change', async () => {
        for (const f of file.files) { try { toast('جاري رفع الفيديو…'); const u = await upload(f); if (list.length < (fd.max || 6)) list.push(u); draw(); } catch (e) { toast(e.message, true); } }
        file.value = '';
      });
      draw(); return { el: wrap(box, dropzone(file, 'اختر فيديوهات', 'MP4 · WebM، حتى 50MB للفيديو')), get: () => list };
    }
    case 'order': {
      let arr = (value && value.length ? value : fd.options.map(o => o.v)); const box = h('div', { class: 'ord' });
      const lab = v => fd.options.find(o => o.v === v)?.l || v;
      const draw = () => box.replaceChildren(...arr.map((v, i) => h('div', null, h('span', null, `${i + 1}. ${lab(v)}`), h('button', { type: 'button', class: 'btn sm', disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; draw(); } }, '↑'), h('button', { type: 'button', class: 'btn sm', disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; draw(); } }, '↓'))));
      draw(); return { el: wrap(box), get: () => arr };
    }
  }
  return { el: h('div'), get: () => null };
}
function buildForm(fields, values) {
  const eds = fields.map(fd => ({ fd, ed: editor(fd, values?.[fd.key]) }));
  const errBox = h('div', { class: 'errs', hidden: true });
  const el = h('div', { class: 'form' }, errBox);
  const groups = new Map();
  for (const x of eds) { const g = x.fd.group || ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); }
  const WIDE = ['ml', 'mltext', 'images', 'videos', 'order', 'image', 'video'];
  const secs = [...groups].map(([name, list]) => h('section', { class: 'fsec' }, name ? h('h3', { class: 'group' }, name) : null,
    h('div', { class: 'fgrid' }, list.map(({ fd, ed }) => { if (WIDE.includes(fd.type)) ed.el.classList.add('wide'); return ed.el; }))));
  if (groups.size > 1) el.append(h('nav', { class: 'chips', 'aria-label': 'أقسام النموذج' }, [...groups.keys()].map((name, i) => name ? h('button', { type: 'button', onclick: () => secs[i].scrollIntoView() }, name) : null)));
  el.append(...secs);
  return { el, errBox, get: () => Object.fromEntries(eds.map(({ fd, ed }) => [fd.key, ed.get()])) };
}
function showErr(box, e) {
  box.hidden = false; box.replaceChildren(...(e.details && e.details.length ? e.details.map(d => h('div', null, d)) : [h('div', null, 'تعذر الحفظ: ' + e.message)]));
  box.scrollIntoView({ block: 'center' });
}

/* ---------- entity CRUD views ---------- */
function cell(fd, it) {
  const v = it[fd.key];
  if (fd.type === 'ml') return mlv(v);
  if (fd.type === 'select') return fd.options.find(o => o.v === v)?.l || v || '';
  if (fd.type === 'ref') return v ? '#' + v : '';
  if (fd.type === 'number') return v ?? '';
  return v == null ? '' : String(v);
}
async function entityView(type, main) {
  const ent = schema.entities[type];
  const top = h('div', { class: 'bar' }, h('h1', { style: 'margin:0' }, ent.plural), h('span', { class: 'sp' }), h('button', { class: 'btn gold', onclick: () => form(null) }, `+ إضافة ${ent.label}`));
  const body = h('div');
  main.replaceChildren(top, body);
  let lastList = [];
  const normQ = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const META = ['id', 'type', 'created_at'];
  // search box + tick boxes + bulk actions over the list that load0() just drew
  function enhance() {
    const tbl = body.querySelector('table.tbl'); if (!tbl || !lastList.length || tbl.tBodies[0].rows.length !== lastList.length) return;
    const rows = [...tbl.tBodies[0].rows], sel = new Set(), canPub = ent.fields.some(f => f.key === 'published');
    const count = h('span', { class: 'muted' }), actions = h('span', { class: 'row', hidden: true });
    const upd = () => { const vis = rows.filter(r => !r.hidden).length; count.textContent = vis === rows.length ? rows.length + ' عنصر' : vis + ' من ' + rows.length; actions.hidden = !sel.size; selAll.checked = !!sel.size && rows.every((r, i) => r.hidden || sel.has(i)); bulkN.textContent = sel.size + ' محدد'; };
    const bulkN = h('b'), selAll = h('input', { type: 'checkbox', 'aria-label': 'تحديد الكل' });
    const search = h('input', { type: 'search', placeholder: 'بحث في القائمة…', style: 'max-width:260px' });
    search.addEventListener('input', () => { const q = normQ(search.value); rows.forEach((r, i) => { r.hidden = !!q && !normQ(r.textContent).includes(q); if (r.hidden) sel.delete(i); }); rows.forEach((r, i) => { const c = r.querySelector('.bulkc'); if (c) c.checked = sel.has(i); }); upd(); });
    selAll.addEventListener('change', () => { rows.forEach((r, i) => { if (r.hidden) return; if (selAll.checked) sel.add(i); else sel.delete(i); r.querySelector('.bulkc').checked = selAll.checked; }); upd(); });
    tbl.tHead.rows[0].prepend(h('th', null, selAll));
    rows.forEach((r, i) => { const c = h('input', { type: 'checkbox', class: 'bulkc', 'aria-label': 'تحديد' }); c.addEventListener('change', () => { if (c.checked) sel.add(i); else sel.delete(i); upd(); }); r.prepend(h('td', null, c)); });
    const run = async (label, fn) => { if (!confirm(label + ' ' + sel.size + ' عنصر؟')) return; let ok = 0, bad = 0; for (const i of [...sel]) { try { await fn(lastList[i]); ok++; } catch (e) { if (e.message === ENDED_MSG) return; bad++; } } delete refCache[type]; toast(ok + ' تم' + (bad ? ' — ' + bad + ' فشل' : ''), !!bad && !ok); load(); };
    const setPub = v => it => { const d = { ...it, published: v }; META.forEach(k => delete d[k]); return api('/api/admin/items/' + it.id, 'PUT', { data: d }); };
    if (canPub) actions.append(h('button', { class: 'btn sm', onclick: () => run('نشر', setPub(true)) }, 'نشر المحدد'), h('button', { class: 'btn sm', onclick: () => run('إخفاء', setPub(false)) }, 'إخفاء المحدد'));
    actions.append(h('button', { class: 'btn sm del', onclick: () => run('حذف نهائي لـ', it => api('/api/admin/items/' + it.id, 'DELETE')) }, 'حذف المحدد'), bulkN);
    body.prepend(h('div', { class: 'bar', style: 'margin-bottom:10px' }, search, count, actions)); upd();
  }
  async function load() { await load0(); enhance(); }
  async function move(id, dir) { try { await api('/api/admin/items/' + id + '/move', 'POST', { dir }); delete refCache[type]; await load(); } catch (e) { if (e.message !== ENDED_MSG) toast('تعذر تغيير الترتيب', true); } }
  async function load0() {
    body.replaceChildren(h('p', { class: 'muted' }, 'جارٍ التحميل…'));
    let list; try { list = lastList = await api('/api/admin/items?type=' + type); } catch (e) { body.replaceChildren(h('p', { class: 'errs' }, 'تعذر التحميل')); return; }
    const cols = ent.list.map(k => ent.fields.find(f => f.key === k)).filter(Boolean);
    const hasImg = ent.fields.some(f => f.key === 'images');
    if (!list.length) { body.replaceChildren(h('p', { class: 'muted' }, 'لا توجد عناصر بعد. اضغط «إضافة» للبدء.')); return; }
    body.replaceChildren(h('div', { class: 'tblw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, hasImg ? h('th') : null, h('th', null, '#'), cols.map(c => h('th', null, c.label)), ent.fields.some(f => f.key === 'published') ? h('th', null, 'منشور') : null, h('th'))),
      h('tbody', null, list.map(it => h('tr', null, hasImg ? h('td', null, it.images && it.images[0] ? h('img', { src: it.images[0], alt: '' }) : '') : null, h('td', null, it.id), cols.map(c => h('td', null, cell(c, it))), ent.fields.some(f => f.key === 'published') ? h('td', null, h('span', { class: 'badge ' + (it.published === false ? 'off' : 'ok') }, it.published === false ? 'مخفي' : 'منشور')) : null,
        h('td', { class: 'acts-cell' }, h('button', { class: 'btn sm', title: 'أعلى القائمة', 'aria-label': 'نقل لأعلى', onclick: () => move(it.id, 'up') }, '▲'), h('button', { class: 'btn sm', title: 'أسفل القائمة', 'aria-label': 'نقل لأسفل', onclick: () => move(it.id, 'down') }, '▼'), ' ', h('button', { class: 'btn sm', onclick: () => form(it) }, 'تعديل'), ' ', h('button', { class: 'btn sm', title: 'ينشئ نسخة مخفية يمكنك تعديلها ثم نشرها', onclick: async () => { const d = { ...it }; for (const k of ['id', 'type', 'created_at', 'sort']) delete d[k]; for (const k of ['name', 'title']) if (d[k] && typeof d[k] === 'object') d[k] = { ...d[k], ar: (d[k].ar || '') + ' (نسخة)' }; d.published = false; try { await api('/api/admin/items', 'POST', { type, data: d }); delete refCache[type]; toast('تم النسخ — النسخة الجديدة مخفية حتى تراجعها وتنشرها'); load(); } catch (e) { if (e.message !== ENDED_MSG) toast('تعذر النسخ', true); } } }, 'نسخ'), ' ', h('button', { class: 'btn sm del', onclick: async () => { if (!confirm('حذف هذا العنصر نهائياً؟ لا يمكن التراجع.')) return; try { await api('/api/admin/items/' + it.id, 'DELETE'); delete refCache[type]; toast('تم الحذف'); load(); } catch { toast('تعذر الحذف', true); } } }, 'حذف'))))))));
  }
  function form(it) {
    const f = buildForm(ent.fields, it);
    main.replaceChildren(h('div', { class: 'bar' }, h('h1', { style: 'margin:0' }, it ? `تعديل ${ent.label} #${it.id}` : `إضافة ${ent.label}`)), f.el,
      h('div', { class: 'savebar' }, h('button', { class: 'btn gold', onclick: async e => {
        e.target.disabled = true;
        try { const data = f.get(); if (it) await api('/api/admin/items/' + it.id, 'PUT', { data }); else await api('/api/admin/items', 'POST', { type, data }); delete refCache[type]; toast('تم الحفظ'); entityView(type, main); }
        catch (er) { showErr(f.errBox, er); e.target.disabled = false; }
      } }, 'حفظ ونشر'), h('button', { class: 'btn', onclick: () => entityView(type, main) }, 'إلغاء')));
  }
  load();
}

/* ---------- settings ---------- */
async function settingsView(main) {
  const vals = await api('/api/admin/settings');
  const CARDS = [['cars', 'تأجير السيارات', '255,40,50'], ['realestate', 'العقارات', '255,196,40'], ['grains', 'المواد الغذائية', '40,230,100'], ['petroleum', 'نقل البترول', '210,216,224']];
  // group title in the schema → [order, short title, explanation]
  const INFO = {
    'الصفحة الرئيسية': [1, 'الصفحة الرئيسية', 'العبارة التعريفية، ووصف الموقع في محركات البحث، وترتيب الأقسام.'],
    'نصوص بطاقات الأقسام (الشاشة الرئيسية)': [2, 'بطاقات الأقسام', 'العنوان والوصف ونص الزر لكل بطاقة. اترك الحقل فارغاً ليظهر النص الأصلي.'],
    'خطوط الموقع': [2.5, 'خطوط الموقع', 'خط العناوين وخط النصوص، ويُطبَّقان على الموقع العام بعد الحفظ.'],
    'الهوية والصور': [3, 'الهوية والصور', 'الشعار، وصور الغلاف والبطاقات، والفيديو.'],
    'بيانات الشركة': [4, 'بيانات الشركة', 'اسم الشركة، والمقر، والدول التي تعمل فيها.'],
    'التواصل': [5, 'التواصل', 'رابط واتساب والهاتف والبريد.'],
    'التواصل الاجتماعي': [6, 'التواصل الاجتماعي', 'روابط الحسابات. اترك الرابط فارغاً لإخفاء أيقونته.']
  };
  const eds = {}, groups = new Map();
  for (const fd of schema.settings) { const g = fd.group || 'أخرى'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(fd); }
  const names = [...groups.keys()].sort((x, y) => (INFO[x]?.[0] || 99) - (INFO[y]?.[0] || 99));
  const make = (fd, label) => { const ed = eds[fd.key] = editor(label ? { ...fd, label } : fd, vals[fd.key]); if (['ml', 'mltext', 'order', 'videos', 'video'].includes(fd.type)) ed.el.classList.add('wide'); return ed.el; };
  const previews = [];
  const cardBlock = (fields, [key, name, glow]) => {
    const by = p => fields.find(x => x.key === p + key);
    const title = h('h4'), text = h('p'), btn = h('span'), img = h('img', { alt: '', hidden: true });
    previews.push(() => {
      const src = eds['img_' + key]?.get() || '';
      img.hidden = !src; if (src && img.getAttribute('src') !== src) img.src = src;
      title.textContent = eds['card_title_' + key].get().ar.trim() || I18N.ar['nav.' + key] || name;
      text.textContent = eds['card_text_' + key].get().ar.trim() || I18N.ar['card.' + key] || '';
      btn.textContent = (eds['card_btn_' + key].get().ar.trim() || I18N.ar['home.explore'] || '') + ' ←';
    });
    return h('article', { class: 'scard', style: '--glow:' + glow },
      h('div', { class: 'scard-preview', 'aria-hidden': 'true' }, img, h('div', null, title, text, btn)),
      h('div', { class: 'scard-fields' }, h('h4', null, name), [['card_title_', 'العنوان'], ['card_text_', 'الوصف'], ['card_btn_', 'نص الزر']].map(([p, l]) => by(p) ? make(by(p), l) : null)));
  };
  const sections = names.map(g => {
    const fields = groups.get(g), [, title, help] = INFO[g] || [0, g, ''];
    const cards = fields.some(x => x.key.startsWith('card_title_'));
    const body = cards ? h('div', { class: 'scards' }, CARDS.filter(([k]) => fields.some(x => x.key === 'card_title_' + k)).map(c => cardBlock(fields, c)))
      : h('div', { class: 'fgrid' }, fields.map(fd => make(fd)));
    if (fields.some(x => x.key === 'font_head')) {
      const sample = h('h4', null, 'مجموعة سوا المتحدة · SAWA UNITED'), text = h('p', null, 'نستثمر اليوم لنصنع فرص الغد. أراضٍ وشقق للبيع والإيجار · 1234567890');
      const loaded = new Set();
      previews.push(() => [[sample, 'font_head'], [text, 'font_body']].forEach(([el, key]) => {
        const n = eds[key].get();
        if (n && !loaded.has(n)) { loaded.add(n); document.head.append(h('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=' + n.replace(/ /g, '+') + ':wght@400;700&display=swap' })); }
        // with no heading font chosen the site's headings follow the text font
        const use = n || (key === 'font_head' ? eds.font_body.get() : '');
        el.style.fontFamily = use ? '"' + use + '"' : '';
      }));
      body.append(h('div', { class: 'wide fontprev', 'aria-label': 'معاينة الخط' }, sample, text));
    }
    return { g, title, el: h('section', { class: 'fsec', 'aria-label': title }, h('h3', { class: 'group' }, title), help ? h('p', { class: 'muted shelp' }, help) : null, body) };
  });

  const nav = h('div', { class: 'tx-nav', role: 'group', 'aria-label': 'أقسام الإعدادات' });
  let current = sections[0];
  const show = sec => {
    current = sec;
    for (const x of sections) x.el.hidden = x !== sec;
    nav.replaceChildren(...sections.map(x => h('button', { type: 'button', 'aria-pressed': String(x === current), onclick: () => { show(x); window.scrollTo({ top: 0 }); } }, h('span', null, x.title), h('i', { class: 'dot', title: 'فيه تعديلات غير محفوظة', hidden: !changed(x) }))));
  };
  const get = () => Object.fromEntries(Object.entries(eds).map(([k, ed]) => [k, ed.get()]));
  let saved = null;
  const changed = sec => !!saved && groups.get(sec.g).some(fd => JSON.stringify(eds[fd.key].get()) !== saved[fd.key]);
  const snapshot = () => Object.fromEntries(Object.entries(get()).map(([k, v]) => [k, JSON.stringify(v)]));
  const status = h('span', { class: 'muted', role: 'status' });
  const errBox = h('div', { class: 'errs', hidden: true });
  const saveBtn = h('button', { type: 'button', class: 'btn gold', onclick: async () => {
    saveBtn.disabled = true; const data = get(), snap = snapshot();
    try { await api('/api/admin/settings', 'PUT', data); saved = snap; errBox.hidden = true; toast('تم حفظ الإعدادات'); } catch (er) { showErr(errBox, er); }
    refresh();
  } }, 'حفظ الإعدادات');
  let queued = false;
  const refresh = () => {
    queued = false;
    previews.forEach(p => p());
    const dirtySecs = sections.filter(changed);
    saveBtn.disabled = !dirtySecs.length;
    status.textContent = dirtySecs.length ? 'تعديلات غير محفوظة في: ' + dirtySecs.map(x => x.title).join('، ') : 'كل التعديلات محفوظة';
    status.classList.toggle('pending', !!dirtySecs.length);
    [...nav.children].forEach((btn, i) => { btn.querySelector('.dot').hidden = !changed(sections[i]); });
  };
  const later = () => { if (!queued) { queued = true; setTimeout(refresh, 60); } };
  const list = h('div', { class: 'tx-list' }, sections.map(x => x.el));
  ['input', 'change', 'click'].forEach(ev => list.addEventListener(ev, later));
  // uploads finish later and only redraw their thumbnails, so watch the fields themselves too (not the previews)
  const watch = new MutationObserver(m => { if (m.some(x => x.target.closest && x.target.closest('.imgs, .ord'))) later(); });
  watch.observe(list, { childList: true, subtree: true });
  main.replaceChildren(h('div', { class: 'bar' }, h('h1', { style: 'margin:0' }, 'المحتوى والإعدادات'), h('span', { class: 'sp' }), h('a', { class: 'btn', href: '/ar/', target: '_blank' }, 'معاينة الموقع ↗')),
    errBox, h('div', { class: 'tx-wrap' }, nav, list),
    h('div', { class: 'savebar' }, status, h('span', { style: 'flex:1' }), saveBtn));
  show(current);
  saved = snapshot(); refresh();
  leaveCheck = () => main.isConnected && sections.some(changed);
}

/* ---------- Excel / CSV import ---------- */
async function importView(main) {
  let type = 'car', parsed = null; const imageMap = {};
  const typeSel = h('select', { onchange: () => { type = typeSel.value; parsed = null; draw(); } }, [['car', 'السيارات'], ['property', 'العقارات'], ['product', 'منتجات المواد الغذائية']].map(([v, l]) => h('option', { value: v }, l)));
  const body = h('div'); const imgStatus = h('p', { class: 'muted' }, 'لم تُرفع صور بعد.'); const result = h('div');
  main.replaceChildren(h('h1', null, 'استيراد من Excel'), h('div', { class: 'card form' }, h('label', { class: 'f' }, 'نوع البيانات', typeSel)), body, result);
  const imgInput = h('input', { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp,image/gif' });
  imgInput.addEventListener('change', async () => {
    let ok = 0, bad = 0; imgStatus.textContent = 'جارٍ رفع الصور…';
    for (const f of imgInput.files) { try { imageMap[f.name.toLowerCase()] = await upload(f); ok++; } catch { bad++; } imgStatus.textContent = `تم رفع ${ok} صورة${bad ? ` — فشل ${bad}` : ''} (إجمالي الصور الجاهزة: ${Object.keys(imageMap).length})`; }
    imgInput.value = '';
  });
  const fileInput = h('input', { type: 'file', accept: '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0]; if (!f) return; result.replaceChildren(h('p', { class: 'muted' }, 'جارٍ قراءة الملف…'));
    try {
      const r = await authFetch('/api/admin/import/parse?type=' + type, { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: f });
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'تعذر قراءة الملف');
      parsed = d; await check();
    } catch (e) { result.replaceChildren(h('div', { class: 'errs' }, e.message)); }
    fileInput.value = '';
  });
  async function commit(dry) { return api('/api/admin/import/commit', 'POST', { type, rows: parsed.rows, imageMap, dryRun: dry }); }
  async function check() {
    if (!parsed.rows.length) { result.replaceChildren(h('div', { class: 'errs' }, 'لا توجد صفوف بيانات في الملف.')); return; }
    const d = await commit(true);
    const problems = d.results.filter(x => !x.ok || x.warnings.length);
    result.replaceChildren(h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, '٣. نتيجة الفحص'),
      parsed.unknown.length ? h('p', { class: 'muted' }, 'أعمدة غير معروفة تم تجاهلها: ' + parsed.unknown.join('، ')) : null,
      h('div', { class: 'grid4' }, h('div', { class: 'kpi' }, h('small', null, 'إجمالي الصفوف'), h('b', null, d.results.length)), h('div', { class: 'kpi' }, h('small', null, 'صالحة للاستيراد'), h('b', null, d.valid)), h('div', { class: 'kpi' }, h('small', null, 'بها أخطاء (لن تُستورد)'), h('b', { style: d.invalid ? 'color:var(--bad)' : '' }, d.invalid))),
      problems.length ? h('div', { class: 'tblw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'الصف'), h('th', null, 'الحالة'), h('th', null, 'التفاصيل'))), h('tbody', null, problems.map(p => h('tr', null, h('td', null, p.row), h('td', null, p.ok ? 'تنبيه' : 'خطأ'), h('td', null, [...p.errors, ...p.warnings].join(' — ')))))))
        : h('p', { class: 'muted' }, 'لا توجد مشكلات.'),
      h('div', { class: 'bar', style: 'margin-top:14px' }, h('button', { class: 'btn gold', disabled: !d.valid, onclick: async e => {
        e.target.disabled = true;
        try { const r = await commit(false); delete refCache.category; delete refCache.product; toast(`تم استيراد ${r.created} عنصر`); parsed = null; result.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'ok', style: 'color:var(--ok)' }, `تم استيراد ${r.created} عنصر بنجاح${r.invalid ? ` (تم تجاهل ${r.invalid} صفاً بها أخطاء)` : ''}.`), h('button', { class: 'btn', onclick: () => go(type === 'car' ? 'car' : type === 'property' ? 'property' : 'product') }, 'عرض العناصر المستوردة'))); }
        catch { toast('فشل الاستيراد', true); e.target.disabled = false; }
      } }, `استيراد ${d.valid} صف صالح`), h('button', { class: 'btn', onclick: () => { parsed = null; result.replaceChildren(); } }, 'إلغاء'))));
  }
  async function draw() {
    result.replaceChildren();
    let cols = []; try { cols = await api('/api/admin/import/columns?type=' + type); } catch {}
    body.replaceChildren(
      h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, '١. حمّل القالب واملأه'), h('p', { class: 'muted' }, 'كل عنصر في صف مستقل بدءاً من الصف الثاني. لا تغيّر أسماء الأعمدة. يُقبل ملف .xlsx أو .csv (UTF-8). الحد الأقصى 2000 صف.'),
        h('a', { class: 'btn gold', href: '/api/admin/import/template?type=' + type, download: '' }, 'تحميل قالب Excel'),
        h('details', { style: 'margin-top:12px' }, h('summary', null, 'شرح الأعمدة'), h('div', { class: 'tblw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'العمود'), h('th', null, 'الوصف'), h('th', null, 'ملاحظات'))), h('tbody', null, cols.map(c => h('tr', null, h('td', { dir: 'ltr' }, c.col), h('td', null, c.label + (c.required ? ' *' : '')), h('td', null, c.note)))))))),
      h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, '٢. ارفع الصور (اختياري)'), h('p', { class: 'muted' }, 'اختر ملفات الصور، ثم اكتب أسماءها كما هي (مثل car1.jpg) في عمود images مفصولة بـ ; . يمكنك أيضاً إضافة الصور لاحقاً من نموذج التعديل.'), imgInput, imgStatus),
      h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, '٣. ارفع ملف البيانات'), h('p', { class: 'muted' }, 'سيُفحص الملف أولاً وتظهر لك النتيجة قبل أي استيراد فعلي.'), fileInput));
  }
  draw();
}

/* ---------- translations ---------- */
const TX_GROUPS = [
  ['الصفحة الرئيسية', ['home', 'card', 'presence']], ['القائمة والتذييل', ['nav', 'footer', 'theme']], ['السيارات والحجز', ['cars', 'rent', 'quote', 'cal']],
  ['العقارات', ['re', 'price', 'per', 'map', 'similar']], ['المواد الغذائية', ['gr']], ['نقل البترول', ['pe']], ['الأسئلة الشائعة', ['faq']],
  ['الفلاتر والبحث والخيارات', ['f', 'opt', 'search', 'common']], ['المفضلة والمقارنة والمشاركة', ['fav', 'cmp', 'recent', 'share', 'print', 'vid']], ['رسائل واتساب', ['wa', 'msg']]
];
async function translationsView(main) {
  const ov = await api('/api/admin/translations');
  const keys = Object.keys(I18N.en);
  const def = (l, k) => I18N[l][k] || '';
  const saved = {}, values = {};
  for (const [l] of LANGS) for (const k of keys) saved[l + '|' + k] = values[l + '|' + k] = (ov[l] && ov[l][k]) || def(l, k);
  const groupOf = k => { const p = k.split('.')[0]; const g = TX_GROUPS.find(x => x[1].includes(p)); return g ? g[0] : 'أخرى'; };
  const groups = [...TX_GROUPS.map(g => g[0]), 'أخرى'].map(name => ({ name, keys: keys.filter(k => groupOf(k) === name) })).filter(g => g.keys.length);
  const norm = v => String(v || '').toLowerCase().replace(/[\u064B-\u0652]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  const isEdited = k => LANGS.some(([l]) => values[l + '|' + k].trim() !== def(l, k) && values[l + '|' + k].trim() !== '');
  const dirty = () => Object.keys(values).filter(id => values[id] !== saved[id]);
  const tokens = t => (t.match(/\{\w+\}/g) || []);
  let group = groups[0].name, query = '', onlyEdited = false;
  const nav = h('div', { class: 'tx-nav', role: 'group', 'aria-label': 'أقسام النصوص' }), list = h('div', { class: 'tx-list' });
  const status = h('span', { class: 'muted', role: 'status' });
  const saveBtn = h('button', { type: 'button', class: 'btn gold', onclick: () => save() }, 'حفظ النصوص');
  const undoBtn = h('button', { type: 'button', class: 'btn', onclick: () => { if (!confirm('التراجع عن كل التعديلات غير المحفوظة؟')) return; Object.assign(values, saved); draw(); } }, 'تراجع');
  const bar = () => { const n = dirty().length; status.textContent = n ? 'تعديلات غير محفوظة: ' + n : 'كل التعديلات محفوظة'; status.classList.toggle('pending', !!n); saveBtn.disabled = !n; undoBtn.hidden = !n; };
  const grow = t => { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; };

  const card = k => {
    const badge = h('span', { class: 'tag tag-manual' }, 'معدّل'), reset = h('button', { type: 'button', class: 'linkbtn' }, '↺ استرجاع الأصلي');
    const areas = [], syncs = [];
    const state = () => { const e = isEdited(k); badge.hidden = reset.hidden = !e; };
    const fields = LANGS.map(([l, name]) => {
      const id = l + '|' + k, warn = h('small', { class: 'tx-warn' });
      const t = h('textarea', { rows: 1, maxlength: 1000, dir: l === 'ar' ? 'rtl' : 'ltr', lang: l, placeholder: def(l, k) }); t.value = values[id];
      const sync = () => {
        const miss = tokens(def(l, k)).filter(x => !t.value.includes(x));
        warn.textContent = !t.value.trim() ? 'فارغ: سيظهر النص الأصلي' : miss.length ? 'ينقص: ' + miss.join(' ') : '';
        t.classList.toggle('dirty', values[id] !== saved[id]);
      };
      t.addEventListener('input', () => { values[id] = t.value; grow(t); sync(); state(); bar(); });
      areas.push(t); syncs.push(sync); sync();
      return h('label', null, h('span', null, name), t, warn);
    });
    reset.addEventListener('click', () => { LANGS.forEach(([l], i) => { values[l + '|' + k] = areas[i].value = def(l, k); grow(areas[i]); syncs[i](); }); state(); bar(); });
    state();
    return h('article', { class: 'tx' }, h('header', null, h('b', null, def('ar', k) || k), badge, h('code', { dir: 'ltr' }, k), reset), h('div', { class: 'tx-fields' }, fields));
  };

  function draw() {
    const q = norm(query.trim());
    const match = k => (!onlyEdited || isEdited(k)) && (!q || norm([k, ...LANGS.map(([l]) => values[l + '|' + k] + ' ' + def(l, k))].join(' ')).includes(q));
    nav.replaceChildren(...groups.map(g => { const n = g.keys.filter(match).length; return h('button', { type: 'button', 'aria-pressed': String(!q && group === g.name), disabled: !n, onclick: () => { group = g.name; query = ''; search.value = ''; draw(); window.scrollTo({ top: 0 }); } }, h('span', null, g.name), h('small', null, n)); }));
    // a search looks through every section; otherwise one section at a time
    let shown = q ? groups : groups.filter(g => g.name === group);
    if (!q && !shown[0].keys.some(match)) { const next = groups.find(g => g.keys.some(match)); if (next) { group = next.name; return draw(); } shown = []; }
    const out = [];
    for (const g of shown) { const ks = g.keys.filter(match); if (ks.length) out.push(h('h3', { class: 'tx-title' }, g.name), ...ks.map(card)); }
    list.replaceChildren(...(out.length ? out : [h('div', { class: 'empty' }, h('b', null, onlyEdited && !q ? 'لم يُعدَّل أي نص بعد' : 'لا توجد نتائج'), h('span', null, 'جرّب كلمة أخرى، أو أزل التصفية.'))]));
    list.querySelectorAll('textarea').forEach(grow);
    bar();
  }

  async function save() {
    if (!dirty().length) return;
    const out = { ar: {}, en: {}, fr: {} };
    for (const [l] of LANGS) for (const k of keys) { const v = values[l + '|' + k].trim(); out[l][k] = v === def(l, k) ? '' : v; }
    saveBtn.disabled = true;
    try {
      await api('/api/admin/translations', 'PUT', out);
      for (const [l] of LANGS) for (const k of keys) saved[l + '|' + k] = values[l + '|' + k] = out[l][k] || def(l, k);
      toast('تم حفظ نصوص الموقع'); draw();
    } catch (e) { if (e.message !== ENDED_MSG) toast('تعذر الحفظ', true); bar(); }
  }

  const search = h('input', { type: 'search', class: 'ld-search', placeholder: 'ابحث في كل النصوص…', 'aria-label': 'بحث في النصوص', oninput: () => { query = search.value; draw(); } });
  const only = h('input', { type: 'checkbox', onchange: () => { onlyEdited = only.checked; draw(); } });
  main.replaceChildren(h('div', { class: 'bar' }, h('h1', { style: 'margin:0' }, 'نصوص الموقع'), h('span', { class: 'sp' }), h('label', { class: 'tx-only' }, only, 'المعدَّلة فقط'), search),
    h('details', { class: 'info' }, h('summary', null, 'ما الذي يُعدَّل هنا؟'), h('p', null, 'نصوص واجهة الموقع بالعربية والإنجليزية والفرنسية. محتوى السيارات والعقارات والمنتجات والخدمات والعبارة التعريفية يُعدَّل من صفحاتها. اترك الرموز مثل {name} كما هي داخل رسائل واتساب.')),
    h('div', { class: 'tx-wrap' }, nav, list),
    h('div', { class: 'savebar' }, status, h('span', { class: 'sp', style: 'flex:1' }), undoBtn, saveBtn));
  draw();
  leaveCheck = () => main.isConnected && dirty().length > 0;
}

/* ---------- charts ---------- */
function lineChart(keys, series, W = 760, H = 240) {
  const p = { l: 40, r: 12, t: 12, b: 28 }; const max = Math.max(1, ...series.flatMap(s => s.data));
  const nice = Math.ceil(max / 4) * 4 || 4; const x = i => p.l + (keys.length < 2 ? (W - p.l - p.r) / 2 : i * (W - p.l - p.r) / (keys.length - 1)); const y = v => H - p.b - v / nice * (H - p.t - p.b);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'رسم بياني' });
  for (let i = 0; i <= 4; i++) { const v = nice / 4 * i; s.append(svg('line', { x1: p.l, x2: W - p.r, y1: y(v), y2: y(v), stroke: '#2c2c31' }), svg('text', { x: p.l - 6, y: y(v) + 4, 'text-anchor': 'end' }, String(Math.round(v)))); }
  const step = Math.ceil(keys.length / 8);
  keys.forEach((k, i) => { if (i % step === 0) s.append(svg('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }, k.length > 7 ? k.slice(5) : k)); });
  for (const se of series) {
    if (se.fill && keys.length > 1) s.append(svg('polygon', { points: x(0) + ',' + y(0) + ' ' + se.data.map((v, i) => `${x(i)},${y(v)}`).join(' ') + ' ' + x(keys.length - 1) + ',' + y(0), fill: se.color, opacity: .12 }));
    s.append(svg('polyline', { points: se.data.map((v, i) => `${x(i)},${y(v)}`).join(' '), fill: 'none', stroke: se.color, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
    se.data.forEach((v, i) => { if (keys.length <= 40) s.append(svg('circle', { cx: x(i), cy: y(v), r: 3, fill: se.color }, svg('title', {}, `${keys[i]}: ${v}`))); });
  }
  return s;
}
const legend = items => h('div', { class: 'legend' }, items.map(([n, c]) => h('span', null, h('i', { style: `background:${c}` }), n)));

async function dashboardView(main) {
  const DAY = 864e5;
  const iso = d => new Date(d).toISOString().slice(0, 10);
  const out = h('div'), period = h('p', { class: 'muted period' });
  let last = null, seq = 0, active = 30;
  const from = h('input', { type: 'date', value: iso(Date.now() - 29 * DAY) }), to = h('input', { type: 'date', value: iso(Date.now()) });
  const grp = h('select', null, [['day', 'يومي'], ['week', 'أسبوعي'], ['month', 'شهري'], ['year', 'سنوي']].map(([v, l]) => h('option', { value: v }, l)));
  const PRESETS = [[1, 'day', 'اليوم'], [7, 'day', '7 أيام'], [30, 'day', '30 يوماً'], [90, 'week', '90 يوماً'], [365, 'month', 'سنة'], [1825, 'year', '5 سنوات']];
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'الفترة' });
  const drawSeg = () => seg.replaceChildren(...PRESETS.map(([days, g, l]) => h('button', { type: 'button', 'aria-pressed': String(active === days), onclick: () => { active = days; from.value = iso(Date.now() - (days - 1) * DAY); to.value = iso(Date.now()); grp.value = g; drawSeg(); load(); } }, l)));
  drawSeg();
  const custom = h('details', { class: 'info' }, h('summary', null, 'فترة مخصصة'),
    h('div', { class: 'bar', style: 'margin:12px 0 6px' }, h('label', { class: 'f' }, 'من', from), h('label', { class: 'f' }, 'إلى', to), h('label', { class: 'f' }, 'التجميع', grp), h('button', { type: 'button', class: 'btn gold', onclick: () => { active = 0; drawSeg(); load(); } }, 'تطبيق')));
  const exportCsv = () => {
    if (!last) return;
    const rows = [['النوع', 'العنصر', 'المشاهدات', 'واتساب', 'طلبات']];
    for (const t of Object.keys(last.top)) for (const r of last.top[t]) rows.push([t, r.name, r.views, r.wa, r.leads || 0]);
    const q = c => '"' + String(c).replace(/"/g, '""').replace(/^([=+@-])/, "'$1") + '"';
    const u = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
    const l = h('a', { href: u, download: 'stats-' + last.from + '_' + last.to + '.csv' });
    document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  main.replaceChildren(h('div', { class: 'bar' }, h('h1', { style: 'margin:0' }, 'الإحصائيات'), h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', onclick: exportCsv }, '⤓ تصدير CSV')),
    h('div', { class: 'bar' }, seg, h('span', { class: 'sp' }), period), custom, out);
  healthBanner(main);

  const n = v => (v || 0).toLocaleString('en');
  const conv = T => T.detail ? Math.round(((T.leads || 0) + T.wa) / T.detail * 1000) / 10 : 0;
  // change against the period of the same length that ends the day before
  const delta = (c, p) => {
    if (p == null) return null;
    if (!p) return h('span', { class: 'delta' }, c ? 'لا توجد بيانات سابقة للمقارنة' : 'لا تغيير');
    const ch = Math.round((c - p) / p * 100);
    return h('span', { class: 'delta ' + (ch > 0 ? 'up' : ch < 0 ? 'down' : '') }, h('bdi', { dir: 'ltr' }, (ch > 0 ? '▲ +' : ch < 0 ? '▼ ' : '') + ch + '%'), ' عن الفترة السابقة');
  };
  const big = (label, value, d, color) => h('div', { class: 'kpi big', style: '--c:' + color }, h('small', null, label), h('b', null, value), d);
  const panel = (title, ...kids) => h('section', { class: 'card' }, h('h3', { class: 'ph' }, title), ...kids);
  const chart = node => h('div', { class: 'chart' }, node);

  const topPanel = d => {
    const TABS = [['car', 'السيارات'], ['property', 'العقارات'], ['product', 'المواد الغذائية'], ['petservice', 'خدمات البترول']];
    let tab = (TABS.find(([k]) => d.top[k].length) || TABS[0])[0];
    const tabs = h('div', { class: 'seg' }), list = h('div');
    const draw = () => {
      tabs.replaceChildren(...TABS.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; draw(); } }, l)));
      const rows = d.top[tab], max = Math.max(1, ...rows.map(r => r.views));
      list.replaceChildren(rows.length ? h('ol', { class: 'rank' }, rows.map((r, i) => h('li', null, h('span', { class: 'rk' }, i + 1),
        h('div', { class: 'rk-main' }, h('b', null, r.name), h('div', { class: 'meter' }, h('i', { style: 'width:' + Math.round(r.views / max * 100) + '%' }))),
        h('div', { class: 'rk-nums' }, [['مشاهدة', r.views], ['واتساب', r.wa], ['طلب', r.leads || 0]].map(([l, v]) => h('span', null, h('b', null, n(v)), h('small', null, l)))))))
        : h('div', { class: 'empty' }, h('span', null, 'لا توجد بيانات في هذه الفترة.')));
    };
    draw();
    return panel('الأكثر مشاهدة', tabs, list);
  };

  async function load() {
    const my = ++seq;
    out.replaceChildren(h('p', { class: 'muted' }, 'جارٍ التحميل…'));
    const start = new Date(from.value), end = new Date(to.value);
    const days = Math.max(1, Math.round((end - start) / DAY) + 1);
    let d, prev = null;
    try {
      const q = (f, t, g) => api('/api/admin/stats?from=' + f + '&to=' + t + '&group=' + g);
      [d, prev] = await Promise.all([q(from.value, to.value, grp.value), q(iso(+start - days * DAY), iso(+start - DAY), grp.value).catch(() => null)]);
    } catch { if (my === seq) out.replaceChildren(h('p', { class: 'errs' }, 'تعذر تحميل الإحصائيات')); return; }
    if (my !== seq) return; // a newer period was chosen while this one loaded
    last = d;
    period.textContent = 'من ' + d.from + ' إلى ' + d.to;
    const T = d.totals, P = prev ? prev.totals : null;
    const secs = d.engagement, max = Math.max(1, ...secs.map(e => e.total));
    const names = ['home', 'cars', 'realestate', 'grains', 'petroleum'];
    out.replaceChildren(
      h('div', { class: 'grid4 heroes' },
        big('إجمالي الزيارات', n(T.views), delta(T.views, P && P.views), COLORS.views),
        big('نقرات واتساب', n(T.wa), delta(T.wa, P && P.wa), COLORS.wa),
        big('طلبات العملاء', n(T.leads), delta(T.leads || 0, P && (P.leads || 0)), '#7ab2ff'),
        big('نسبة التحويل', conv(T) + '%', delta(conv(T), P && conv(P)), '#c79bff')),
      h('div', { class: 'ministats' }, [['متوسط الزيارات يومياً', n(Math.round(T.views / days))], ['زيارات صفحات التفاصيل', n(T.detail)]].map(([l, v]) => h('span', null, l, h('b', null, v)))),
      panel('الزيارات ونقرات واتساب', legend([['الزيارات', COLORS.views], ['نقرات واتساب', COLORS.wa]]), chart(lineChart(d.series.keys, [{ data: d.series.views, color: COLORS.views, fill: true }, { data: d.series.wa, color: COLORS.wa }]))),
      h('div', { class: 'cols2' },
        panel('الأقسام الأكثر تفاعلاً', h('ul', { class: 'secbars' }, secs.map(e => h('li', null,
          h('div', { class: 'sb-top' }, h('b', null, SEC_NAMES[e.section]), h('span', { class: 'muted' }, n(e.views) + ' زيارة · ' + n(e.wa) + ' واتساب')),
          h('div', { class: 'meter' }, h('i', { style: 'width:' + Math.round(e.total / max * 100) + '%;background:' + COLORS[e.section] })))))),
        panel('زيارات الأقسام عبر الزمن', legend(names.map(k => [SEC_NAMES[k], COLORS[k]])), chart(lineChart(d.series.keys, names.map(k => ({ data: d.series.bySection[k], color: COLORS[k] })), 520, 260)))),
      topPanel(d),
      h('p', { class: 'muted' }, 'تُسجَّل الأحداث دون أي بيانات شخصية (لا عنوان IP ولا ملفات تعريف ارتباط ولا معرّف زائر).'));
  }
  load();
}

/* ---------- account ---------- */
function accountView(main) {
  const cur = h('input', { type: 'password', autocomplete: 'current-password' }), nw = h('input', { type: 'password', autocomplete: 'new-password' }), box = h('div', { class: 'errs', hidden: true });
  main.replaceChildren(h('h1', null, 'الحساب'), h('div', { class: 'card form' }, h('p', null, `المستخدم: ${me.username}`), box, h('label', { class: 'f' }, 'كلمة المرور الحالية', cur), h('label', { class: 'f' }, 'كلمة المرور الجديدة (12 حرفاً على الأقل)', nw),
    h('div', null, h('button', { class: 'btn gold', onclick: async () => {
      try { await api('/api/admin/password', 'POST', { current: cur.value, next: nw.value }); cur.value = nw.value = ''; box.hidden = true; toast('تم تغيير كلمة المرور'); }
      catch (e) { box.hidden = false; box.textContent = e.message === 'wrong_current' ? 'كلمة المرور الحالية غير صحيحة' : e.message === ENDED_MSG ? ENDED_MSG : 'كلمة المرور الجديدة ضعيفة (12 حرفاً على الأقل)'; }
    } }, 'تغيير كلمة المرور'))), twofaCard());
}

/* two-factor authentication (Google Authenticator / Microsoft Authenticator / Authy ...) */
function twofaCard() {
  const card = h('div', { class: 'card form', style: 'margin-top:16px' });
  const msg = h('div', { class: 'errs', hidden: true });
  const fail = text => { msg.hidden = false; msg.textContent = text; };
  const ERR = { wrong_password: 'كلمة المرور غير صحيحة', bad_code: 'الرمز غير صحيح أو منتهي، جرّب رمزاً جديداً', no_setup: 'ابدأ الإعداد من جديد', already: 'التحقق بخطوتين مفعّل بالفعل' };
  const show = async () => {
    let st; try { st = await api('/api/admin/2fa'); } catch { card.replaceChildren(h('p', null, 'تعذر تحميل حالة التحقق بخطوتين')); return; }
    msg.hidden = true;
    const head = h('h3', { style: 'margin-top:0' }, 'التحقق بخطوتين (2FA)');
    if (st.enabled) {
      const pw = h('input', { type: 'password', autocomplete: 'current-password' }), cd = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', dir: 'ltr', maxlength: 24 });
      card.replaceChildren(head, h('p', null, h('b', { style: 'color:var(--ok,#3ecf8e)' }, 'مفعّل'), ` — رموز الاسترداد المتبقية: ${st.recoveryLeft}`), msg,
        h('p', { class: 'muted' }, 'لإيقافه أدخل كلمة المرور ورمزاً من التطبيق (أو رمز استرداد).'),
        h('label', { class: 'f' }, 'كلمة المرور', pw), h('label', { class: 'f' }, 'رمز التحقق', cd),
        h('div', null, h('button', { class: 'btn', onclick: async () => {
          if (!confirm('إيقاف التحقق بخطوتين سيجعل الحساب أقل أماناً. متابعة؟')) return;
          try { await api('/api/admin/2fa/disable', 'POST', { password: pw.value, code: cd.value }); toast('تم إيقاف التحقق بخطوتين'); show(); } catch (e) { fail(ERR[e.message] || 'تعذر الإيقاف'); }
        } }, 'إيقاف التحقق بخطوتين')));
      return;
    }
    const pw = h('input', { type: 'password', autocomplete: 'current-password' });
    card.replaceChildren(head, h('p', { class: 'muted' }, 'غير مفعّل. عند التفعيل يُطلب رمز من تطبيق Google Authenticator (أو ما يشبهه) بعد كلمة المرور في كل دخول، فلا تكفي كلمة المرور وحدها.'), msg,
      h('label', { class: 'f' }, 'كلمة المرور (للتأكيد)', pw),
      h('div', null, h('button', { class: 'btn gold', onclick: async () => {
        try { const r = await api('/api/admin/2fa/setup', 'POST', { password: pw.value }); confirmStep(r); } catch (e) { fail(ERR[e.message] || 'تعذر بدء الإعداد'); }
      } }, 'تفعيل التحقق بخطوتين')));
  };
  const confirmStep = r => {
    const cd = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', dir: 'ltr', maxlength: 7, placeholder: '000000' });
    card.replaceChildren(h('h3', { style: 'margin-top:0' }, 'إعداد التحقق بخطوتين'), msg,
      h('ol', { style: 'line-height:1.9;padding-inline-start:20px' }, h('li', null, 'ثبّت تطبيق Google Authenticator (أو Microsoft Authenticator / Authy) على جوالك.'),
        h('li', null, 'اختر «إضافة حساب» ثم «إدخال مفتاح الإعداد» (أو افتح الرابط أدناه من الجوال).'),
        h('li', null, 'أدخل المفتاح التالي (الزمن: يعتمد على الوقت):')),
      h('div', { dir: 'ltr', style: 'font:600 1.25rem/1.6 monospace;letter-spacing:.06em;background:var(--field,#1a1a1d);padding:12px 14px;border-radius:10px;user-select:all;text-align:center;word-break:break-all' }, r.spaced),
      h('p', null, h('a', { href: r.uri, style: 'color:var(--gold,#d4af5a)' }, 'فتح في تطبيق المصادقة (من الجوال)')),
      h('label', { class: 'f' }, 'ثم اكتب الرمز المكوّن من 6 أرقام الظاهر في التطبيق للتأكيد', cd),
      h('div', { class: 'row' }, h('button', { class: 'btn gold', onclick: async () => {
        try { const d = await api('/api/admin/2fa/enable', 'POST', { code: cd.value }); recovery(d.codes); } catch (e) { fail(ERR[e.message] || 'تعذر التفعيل'); }
      } }, 'تأكيد وتفعيل'), h('button', { class: 'btn', onclick: show }, 'إلغاء')));
    cd.focus();
  };
  const recovery = codes => card.replaceChildren(h('h3', { style: 'margin-top:0' }, 'تم التفعيل ✓'),
    h('p', null, h('b', null, 'احفظ رموز الاسترداد هذه الآن في مكان آمن.'), ' كل رمز يُستخدم مرة واحدة لو فقدت جوالك. لن تظهر مرة أخرى.'),
    h('pre', { dir: 'ltr', style: 'font:600 1.05rem/1.9 monospace;background:var(--field,#1a1a1d);padding:14px;border-radius:10px;user-select:all;white-space:pre-wrap' }, codes.join('\n')),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => navigator.clipboard && navigator.clipboard.writeText(codes.join('\n')).then(() => toast('تم النسخ')) }, 'نسخ'), h('button', { class: 'btn gold', onclick: show }, 'حفظتها، متابعة')));
  show();
  return card;
}

/* ---------- backups ---------- */
async function backupView(main) {
  const size = b => b > 1 << 30 ? (b / (1 << 30)).toFixed(2) + ' GB' : b > 1 << 20 ? (b / (1 << 20)).toFixed(1) + ' MB' : Math.ceil(b / 1024) + ' KB';
  const REASON = { manual: 'يدوية', auto: 'تلقائية', open: 'عند فتح اللوحة', 'pre-restore': 'قبل الاستعادة', uploaded: 'مرفوعة' };
  const body = h('div');
  let filter = '', shown = 8;
  const dateFmt = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const timeFmt = new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit' });
  const ago = ts => { const m = Math.round((Date.now() - new Date(ts)) / 60000); const r = new Intl.RelativeTimeFormat('ar-EG', { numeric: 'auto' }); return m < 60 ? r.format(-Math.max(m, 0), 'minute') : m < 1440 ? r.format(-Math.round(m / 60), 'hour') : r.format(-Math.round(m / 1440), 'day'); };
  const del = (b, load) => async () => { if (!confirm('حذف نسخة ' + dateFmt.format(new Date(b.created)) + ' الساعة ' + timeFmt.format(new Date(b.created)) + ' نهائياً؟')) return; try { await api('/api/admin/backups/' + b.id, 'DELETE'); await load(); } catch { toast('تعذر الحذف', true); } };
  const card = (b, latest, load) => { const d = new Date(b.created), url = '/api/admin/backups/' + b.id + '/download';
    return h('article', { class: 'bk' + (latest ? ' latest' : '') },
      h('div', { class: 'bk-when' },
        h('div', { class: 'bk-title' }, h('b', null, dateFmt.format(d)), latest ? h('span', { class: 'badge ok' }, 'الأحدث') : null),
        h('div', { class: 'muted' }, timeFmt.format(d) + ' · ' + ago(b.created))),
      h('span', { class: 'tag tag-' + b.reason }, REASON[b.reason] || b.reason),
      h('div', { class: 'bk-meta' }, h('span', null, h('small', null, 'قاعدة البيانات'), h('bdi', null, size(b.dbSize))), h('span', null, h('small', null, 'الملفات (' + b.uploads + ')'), h('bdi', null, size(b.uploadsSize)))),
      h('div', { class: 'bk-acts' },
        h('a', { class: 'btn sm', href: url, title: 'قاعدة البيانات مع كل الصور والفيديو' }, '⤓ تنزيل كامل'),
        h('a', { class: 'btn sm', href: url + '?full=0', title: 'قاعدة البيانات بدون الصور والفيديو' }, '⤓ البيانات فقط'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => restoreModal(b.id, load) }, '↺ استعادة'),
        h('button', { type: 'button', class: 'btn sm del', 'aria-label': 'حذف النسخة', onclick: del(b, load) }, 'حذف'))); };
  const load = async () => {
    const d = await api('/api/admin/backups');
    const list = [...d.list].sort((x, y) => new Date(y.created) - new Date(x.created));
    if (!list.length) { body.replaceChildren(h('div', { class: 'card muted' }, 'لا توجد نسخ احتياطية بعد. اضغط «إنشاء نسخة الآن».')); return; }
    const reasons = [...new Set(list.map(b => b.reason))]; if (filter && !reasons.includes(filter)) filter = '';
    const draw = () => {
      const vis = list.filter(b => !filter || b.reason === filter);
      const kpi = (label, val) => h('div', { class: 'kpi' }, h('small', null, label), h('b', null, val));
      body.replaceChildren(
        h('div', { class: 'grid4' }, kpi('آخر نسخة', ago(list[0].created)), kpi('عدد النسخ المحفوظة', list.length), kpi('حجم قاعدة البيانات', h('bdi', null, size(list[0].dbSize))), kpi('الصور والفيديو', h('bdi', null, size(list[0].uploadsSize)))),
        h('div', { class: 'chips', role: 'group', 'aria-label': 'تصفية النسخ' }, ['', ...reasons].map(r => h('button', { type: 'button', 'aria-pressed': String(filter === r), onclick: () => { filter = r; shown = 8; draw(); } }, (r ? REASON[r] || r : 'الكل') + ' (' + list.filter(b => !r || b.reason === r).length + ')'))),
        h('div', { class: 'bks' }, vis.slice(0, shown).map(b => card(b, b === list[0], load))),
        vis.length > shown ? h('button', { type: 'button', class: 'btn', style: 'display:flex;margin:14px auto 0', onclick: () => { shown += 20; draw(); } }, 'عرض المزيد (' + (vis.length - shown) + ')') : '');
    };
    draw();
  };
  const btn = h('button', { class: 'btn gold', onclick: async () => { btn.disabled = true; btn.textContent = 'جارٍ إنشاء النسخة...'; try { const r = await api('/api/admin/backups', 'POST', {}); toast('تم إنشاء النسخة في ' + (r.ms / 1000).toFixed(1) + ' ث'); await load(); } catch { toast('فشل إنشاء النسخة', true); } btn.disabled = false; btn.textContent = 'إنشاء نسخة الآن'; } }, 'إنشاء نسخة الآن');
  const ERRS = { 'unsupported file': 'نوع الملف غير مدعوم. ارفع ملف .tar.gz من «تنزيل كامل» أو sawa.db أو ملف نسخة JSON', 'invalid json': 'ملف JSON ليس نسخة احتياطية صالحة من الموقع', 'no database in archive': 'الملف المضغوط لا يحتوي على قاعدة بيانات', 'invalid database': 'قاعدة البيانات في الملف تالفة أو ليست لهذا الموقع', 'too large': 'الملف أكبر من 2GB' };
  const file = h('input', { type: 'file', accept: '.gz,.tgz,.db,.json,application/gzip,application/json', hidden: true, onchange: async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    upBtn.disabled = true; upBtn.textContent = 'جارٍ الرفع...';
    try {
      const r = await authFetch('/api/admin/backups/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/octet-stream' }, body: f });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(ERRS[d.error] || ('تعذر رفع النسخة: ' + (d.error || r.status)));
      await load();
      toast('تم رفع النسخة ✓ — اضغط «استعادة» بجانبها لمعاينة ما سيتغير قبل التنفيذ');
    } catch (e) { toast(e.message, true); }
    upBtn.disabled = false; upBtn.textContent = 'رفع نسخة احتياطية';
  } });
  const upBtn = h('button', { class: 'btn', onclick: () => file.click() }, 'رفع نسخة احتياطية');
  main.replaceChildren(h('div', { class: 'bar' }, h('h1', { style: 'margin:0' }, 'النسخ الاحتياطي'), h('span', { class: 'sp' }), upBtn, btn, file),
    h('details', { class: 'info' }, h('summary', null, 'كيف تعمل النسخ الاحتياطية؟'), h('p', null, 'تُنشأ نسخة تلقائية كل 24 ساعة وتُحفظ آخر 14 نسخة، ونسخة عند فتح اللوحة وتُحفظ آخر 10 منها. النسخ سريع: الصور والفيديو تُحفظ مرة واحدة فقط. الاستعادة تعرض الفروق أولاً ولا تغيّر حساب الدخول.')),
    body);
  await load();
}

/* ---------- first login: force setting a real password (the auto-created account has none anyone knows) ---------- */
function forceSetPasswordView() {
  const nw = h('input', { type: 'password', autocomplete: 'new-password' }), cf = h('input', { type: 'password', autocomplete: 'new-password' });
  const box = h('div', { class: 'errs', hidden: true });
  const fail = t => { box.hidden = false; box.textContent = t; };
  const submit = async () => {
    if (nw.value.length < 12) return fail('كلمة المرور يجب أن تكون 12 حرفاً على الأقل');
    if (nw.value !== cf.value) return fail('كلمتا المرور غير متطابقتين');
    try { await api('/api/admin/password/initial', 'POST', { next: nw.value }); me.mustSetPassword = false; toast('تم تعيين كلمة المرور ✓'); render(); }
    catch { fail('تعذر حفظ كلمة المرور، حاول مرة أخرى'); }
  };
  $('#app').replaceChildren(h('div', { class: 'shell', style: 'display:flex;align-items:center;justify-content:center;min-height:100vh' },
    h('div', { class: 'card form', style: 'max-width:420px;width:100%' },
      h('img', { src: '/assets/img/logo.png', alt: 'SAWA UNITED', style: 'display:block;margin:0 auto 18px;max-width:120px' }),
      h('h2', { style: 'margin-top:0;text-align:center' }, 'أول دخول: عيّن كلمة مرور'),
      h('p', { class: 'muted' }, 'هذا الحساب أُنشئ بلا كلمة مرور معروفة. عيّن كلمة مرور الآن؛ ستُستخدم لاحقاً عند تغيير كلمة المرور أو تفعيل التحقق بخطوتين (الدخول نفسه يبقى بالضغط المطوّل على الشعار).'),
      box,
      h('label', { class: 'f' }, 'كلمة المرور الجديدة (12 حرفاً على الأقل)', nw),
      h('label', { class: 'f' }, 'تأكيد كلمة المرور', cf),
      h('div', null, h('button', { class: 'btn gold', style: 'width:100%', onclick: submit }, 'حفظ ومتابعة')))));
};

/* ---------- shell ---------- */
// ---------- protection: safe restore, content health, audit log ----------

const TYPE_AR = { car: 'السيارات', property: 'العقارات', product: 'المنتجات', category: 'التصنيفات', route: 'المسارات', petservice: 'خدمات البترول', faq: 'الأسئلة الشائعة', blocked: 'فترات الحجز' };
// Restore never runs blindly: show what would change, and require typing a word to confirm.
async function restoreModal(id, after) {
  let c; try { c = await api('/api/admin/backups/' + id + '/compare'); } catch { toast('تعذر قراءة النسخة', true); return; }
  const types = [...new Set([...Object.keys(c.current), ...Object.keys(c.backup)])];
  const rows = types.map(t => { const a = c.current[t] || 0, b = c.backup[t] || 0, d = b - a; return h('tr', null, h('td', null, TYPE_AR[t] || t), h('td', null, a), h('td', null, b), h('td', { style: 'font-weight:700;color:' + (d < 0 ? 'var(--bad)' : d > 0 ? 'var(--ok)' : 'var(--mute)') }, d === 0 ? '—' : (d > 0 ? '+' : '') + d)); });
  const lost = types.filter(t => (c.backup[t] || 0) < (c.current[t] || 0));
  const warns = [];
  if (lost.length) warns.push('ستفقد عناصر: ' + lost.map(t => (TYPE_AR[t] || t) + ' (' + ((c.current[t] || 0) - (c.backup[t] || 0)) + ')').join('، ') + '. هذه العناصر غير موجودة في النسخة.');
  if (c.photosMissing) warns.push(c.photosMissing + ' من ' + c.photoRefs + ' صورة في هذه النسخة غير موجودة على السيرفر، وستظهر بدون صورة.');
  if (c.settingsChanged.length) warns.push('ستتغير هذه الإعدادات: ' + c.settingsChanged.join('، '));
  const word = 'استعادة';
  const input = h('input', { type: 'text', placeholder: 'اكتب: ' + word, autocomplete: 'off', dir: 'rtl' });
  const go1 = h('button', { class: 'btn danger', disabled: true }, 'استعادة الآن');
  const close = () => bg.remove();
  input.addEventListener('input', () => { go1.disabled = input.value.trim() !== word; });
  go1.addEventListener('click', async () => {
    go1.disabled = true; go1.textContent = 'جارٍ الاستعادة…';
    try { const r = await api('/api/admin/backups/' + id + '/restore', 'POST', {}); close(); toast('تمت الاستعادة ✓ (' + r.restoredUploads + ' ملف). نسخة من المحتوى السابق محفوظة تحت «قبل الاستعادة».'); after && after(); } catch (e) { if (e.message !== ENDED_MSG) toast('فشلت الاستعادة', true); go1.disabled = false; go1.textContent = 'استعادة الآن'; }
  });
  const bg = h('div', { class: 'modal-bg', onclick: e => { if (e.target === bg) close(); } }, h('div', { class: 'modal-box', role: 'dialog', 'aria-modal': 'true' },
    h('h2', { style: 'margin-top:0' }, 'معاينة الاستعادة'),
    h('p', { class: 'muted' }, 'نسخة ' + new Date(c.created).toLocaleString('ar-EG') + ' — ستُستبدل بيانات الموقع الحالية بمحتوى هذه النسخة. تُحفظ نسخة من الوضع الحالي أولاً.'),
    h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'القسم'), h('th', null, 'الآن'), h('th', null, 'بعد الاستعادة'), h('th', null, 'الفرق'))), h('tbody', null, rows)),
    warns.length ? h('div', { class: 'warn' }, warns.map(w => h('div', null, '⚠ ' + w))) : h('p', { class: 'muted' }, 'لا فروق مقلقة.'),
    h('label', { class: 'f', style: 'margin-top:14px' }, 'للتأكيد اكتب كلمة «' + word + '»', input),
    h('div', { class: 'row', style: 'margin-top:14px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: close }, 'إلغاء'), go1)));
  document.body.append(bg); input.focus();
}
const ago = iso => { if (!iso) return null; const d = Math.floor((Date.now() - new Date(iso)) / 864e5); return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : 'منذ ' + d + ' يوماً'; };
// Banner at the top of the dashboard: missing photos, and no off-server copy for a while
async function healthBanner(main) {
  let d; try { d = await api('/api/admin/health'); } catch { return; }
  const items = [];
  if (d.newLeads) items.push(h('div', null, '📩 ', d.newLeads + ' طلب جديد من العملاء بانتظار المتابعة. ', h('a', { href: '#', onclick: e => { e.preventDefault(); go('leads'); } }, 'فتح الطلبات')));
  if (d.missingImages.length) items.push(h('div', null, '🖼 ', d.missingImages.length + ' صورة مرتبطة بالمحتوى غير موجودة على السيرفر. ', h('a', { href: '#', onclick: e => { e.preventDefault(); go('health'); } }, 'عرض القائمة')));
  if (items.length) main.prepend(h('div', { class: 'warn', style: 'margin-bottom:16px' }, items));
}
async function healthView(main) {
  const d = await api('/api/admin/health');
  const edit = r => r.type === 'settings' ? h('button', { class: 'btn sm', onclick: () => go('settings') }, 'الإعدادات') : h('button', { class: 'btn sm', onclick: () => go(r.type) }, 'فتح القسم');
  main.replaceChildren(h('h1', null, 'صحة المحتوى'),
    h('p', { class: 'muted' }, 'آخر نسخة احتياطية على السيرفر: ' + (ago(d.lastBackup) || 'لا توجد') + ' (' + d.backupCount + ' نسخة). آخر نسخة كاملة نزّلتها: ' + (ago(d.lastFullDownload) || 'لم تنزّل بعد') + '.'),
    h('p', { class: 'muted' }, d.emailAlerts ? '✉ إشعارات البريد للطلبات الجديدة: مفعّلة.' : '✉ إشعارات البريد للطلبات الجديدة: غير مفعّلة (تظهر الطلبات في صفحة «طلبات العملاء» فقط).'),
    d.missingImages.length ? h('div', null, h('p', { class: 'errs' }, d.missingImages.length + ' صورة مرتبطة بالمحتوى لكنها غير موجودة. أعد رفعها من صفحة العنصر.'),
      h('div', { class: 'tblw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'النوع'), h('th', null, 'العنصر'), h('th', null, 'الملف المفقود'), h('th'))),
        h('tbody', null, d.missingImages.map(r => h('tr', null, h('td', null, r.type === 'settings' ? 'إعدادات' : TYPE_AR[r.type] || r.type), h('td', null, r.title || '#' + r.id), h('td', { dir: 'ltr' }, r.file), h('td', null, edit(r))))))))
      : h('p', { class: 'okcard' }, '✓ كل الصور المرتبطة بالمحتوى موجودة.'));
}
// Quote / booking requests from the public site
async function leadsView(main) {
  let filter = 'new', query = '', all = [];
  const stats = h('div'), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'تصفية الطلبات' }), body = h('div', { class: 'leads' });
  const WA = p => { let n = String(p).replace(/[^\d+]/g, ''); if (n.startsWith('+')) n = n.slice(1); else if (n.startsWith('00')) n = n.slice(2); else if (/^0\d{9,10}$/.test(n)) n = '20' + n.slice(1); return n; };
  const when = r => new Date(r.ts.replace(' ', 'T') + 'Z');
  const full = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const rel = new Intl.RelativeTimeFormat('ar-EG', { numeric: 'auto' });
  const ago = d => { const m = Math.max(0, Math.round((Date.now() - d) / 60000)); return m < 60 ? rel.format(-m, 'minute') : m < 1440 ? rel.format(-Math.round(m / 60), 'hour') : rel.format(-Math.round(m / 1440), 'day'); };
  const norm = v => String(v || '').toLowerCase().replace(/[\u064B-\u0652]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  const save = async (fn, ok) => { try { await fn(); if (ok) toast(ok); await load(); } catch (e) { if (e.message !== ENDED_MSG) toast('تعذر تنفيذ العملية', true); } };
  // the note is edited inside the card, so a long note is readable while typing
  const noteBox = r => {
    const box = h('div', { class: 'ld-note' });
    const show = () => box.replaceChildren(r.note ? h('div', { class: 'ld-notetext' }, h('small', null, 'ملاحظتك'), r.note) : '', h('button', { type: 'button', class: 'linkbtn', onclick: edit }, r.note ? 'تعديل الملاحظة' : '+ إضافة ملاحظة'));
    const edit = () => {
      const t = h('textarea', { maxlength: 1000, 'aria-label': 'ملاحظة على الطلب', placeholder: 'مثلاً: اتصلت به، السعر المقترح…' }); t.value = r.note || '';
      box.replaceChildren(t, h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn sm gold', onclick: () => save(() => api('/api/admin/leads/' + r.id, 'PUT', { note: t.value }), 'تم حفظ الملاحظة') }, 'حفظ الملاحظة'), h('button', { type: 'button', class: 'btn sm', onclick: show }, 'إلغاء')));
      t.focus();
    };
    show(); return box;
  };
  const card = r => {
    const d = when(r), isNew = r.status === 'new', tel = r.phone.replace(/[^\d+]/g, '');
    const fact = (label, val, ltr) => val ? h('span', null, h('small', null, label), h('bdi', { dir: ltr ? 'ltr' : null }, val)) : null;
    return h('article', { class: 'ld' + (isNew ? ' new' : '') },
      h('header', { class: 'ld-head' },
        h('span', { class: 'ld-av', 'aria-hidden': 'true' }, [...r.name.trim()][0] || '؟'),
        h('div', { class: 'ld-who' }, h('b', null, r.name), h('a', { href: 'tel:' + tel, dir: 'ltr' }, r.phone)),
        h('div', { class: 'ld-tags' }, h('span', { class: 'tag ' + (r.kind === 'booking' ? 'tag-open' : 'tag-manual') }, r.kind === 'booking' ? 'حجز' : 'عرض سعر'), h('span', { class: 'badge ' + (isNew ? 'ok' : 'off') }, isNew ? 'جديد' : 'تمت المتابعة')),
        h('time', { class: 'ld-time', title: full.format(d) }, h('b', null, ago(d)), h('small', null, full.format(d)))),
      h('div', { class: 'ld-facts' }, fact('بخصوص', r.item_title), fact('من تاريخ', r.date_from, true), fact('إلى تاريخ', r.date_to, true), fact('البريد', r.email, true)),
      r.message ? h('p', { class: 'ld-msg' }, r.message) : null,
      noteBox(r),
      h('footer', { class: 'ld-acts' },
        h('a', { class: 'btn sm wa', href: 'https://wa.me/' + WA(r.phone), target: '_blank', rel: 'noopener noreferrer' }, 'واتساب'),
        h('a', { class: 'btn sm', href: 'tel:' + tel }, 'اتصال'),
        r.email ? h('a', { class: 'btn sm', href: 'mailto:' + r.email }, 'بريد') : null,
        h('button', { type: 'button', class: 'btn sm', onclick: async () => { try { await navigator.clipboard.writeText(r.phone); toast('تم نسخ الرقم'); } catch { toast('تعذر النسخ', true); } } }, 'نسخ الرقم'),
        h('span', { class: 'sp' }),
        h('button', { type: 'button', class: 'btn sm' + (isNew ? ' gold' : ''), onclick: () => save(() => api('/api/admin/leads/' + r.id, 'PUT', { status: isNew ? 'done' : 'new' }), isNew ? 'نُقل إلى «تمت المتابعة»' : 'أعيد فتح الطلب') }, isNew ? '✓ تمت المتابعة' : 'إعادة فتح'),
        h('button', { type: 'button', class: 'btn sm del', onclick: () => { if (confirm('حذف طلب ' + r.name + ' نهائياً؟')) save(() => api('/api/admin/leads/' + r.id, 'DELETE'), 'تم الحذف'); } }, 'حذف')));
  };
  const draw = () => {
    const n = s => all.filter(r => r.status === s).length, today = new Date().toDateString();
    const kpi = (label, val) => h('div', { class: 'kpi' }, h('small', null, label), h('b', null, val));
    stats.replaceChildren(h('div', { class: 'grid4' }, kpi('بانتظار المتابعة', n('new')), kpi('وصلت اليوم', all.filter(r => when(r).toDateString() === today).length), kpi('تمت متابعتها', n('done')), kpi('إجمالي الطلبات', all.length)));
    chips.replaceChildren(...[['new', 'الجديدة', n('new')], ['done', 'تمت المتابعة', n('done')], ['', 'الكل', all.length]].map(([k, l, c]) => h('button', { type: 'button', 'aria-pressed': String(filter === k), onclick: () => { filter = k; draw(); } }, l + ' (' + c + ')')));
    const q = norm(query.trim());
    const vis = all.filter(r => (!filter || r.status === filter) && (!q || norm([r.name, r.phone, r.email, r.item_title, r.message, r.note].join(' ')).includes(q)));
    body.replaceChildren(...(vis.length ? vis.map(card) : [h('div', { class: 'empty' }, h('b', null, q ? 'لا توجد نتائج لهذا البحث' : filter === 'new' ? 'لا توجد طلبات جديدة 🎉' : 'لا توجد طلبات هنا بعد'), h('span', null, 'تظهر هنا طلبات عروض الأسعار والحجز التي يرسلها الزوار من الموقع.'))]));
  };
  const load = async () => { all = await api('/api/admin/leads'); draw(); };
  const search = h('input', { type: 'search', class: 'ld-search', placeholder: 'بحث بالاسم أو الرقم أو المنتج…', 'aria-label': 'بحث في الطلبات', oninput: () => { query = search.value; draw(); } });
  main.replaceChildren(h('div', { class: 'bar' }, h('h1', { style: 'margin:0' }, 'طلبات العملاء'), h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', onclick: () => save(async () => {}, 'تم التحديث') }, '↻ تحديث'), h('a', { class: 'btn', href: '/api/admin/leads/export' }, '⤓ تنزيل Excel/CSV')),
    stats, h('div', { class: 'bar' }, chips, h('span', { class: 'sp' }), search), body);
  await load();
}
async function auditView(main) {
  const rows = await api('/api/admin/audit?limit=300');
  main.replaceChildren(h('h1', null, 'سجل التعديلات'), h('p', { class: 'muted' }, 'آخر العمليات على الموقع: من فعل ماذا ومتى (تُحفظ 180 يوماً، دون أي كلمات مرور أو محتوى).'),
    rows.length ? h('div', { class: 'tblw' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'الوقت'), h('th', null, 'العملية'), h('th', null, 'التفاصيل'), h('th', null, 'العنوان'), h('th', null, 'النتيجة'))),
      h('tbody', null, rows.map(r => h('tr', null, h('td', { dir: 'ltr' }, new Date(r.ts.replace(' ', 'T') + 'Z').toLocaleString('ar-EG')), h('td', null, r.action), h('td', null, r.detail || ''), h('td', { dir: 'ltr' }, r.ip || ''), h('td', { style: 'color:var(--' + (r.ok ? 'ok' : 'bad') + ')' }, r.ok ? 'تم' : 'فشل')))))) : h('p', { class: 'muted' }, 'لا توجد عمليات مسجلة بعد.'));
}
const NAV = [['', ['dashboard', 'leads']], ['السيارات', ['car', 'blocked']], ['العقارات', ['property']], ['المواد الغذائية', ['category', 'product', 'route']], ['البترول', ['petservice']], ['المحتوى', ['faq', 'settings', 'translations', 'import']], ['النظام', ['health', 'audit', 'backup', 'account']]];
const NAV_L = { dashboard: 'الإحصائيات', leads: 'طلبات العملاء', import: 'استيراد من Excel', settings: 'المحتوى والإعدادات', translations: 'نصوص الموقع', health: 'صحة المحتوى', audit: 'سجل التعديلات', backup: 'النسخ الاحتياطي', account: 'الحساب' };
// stroke icons (24x24)
const NAV_I = {
  dashboard: 'M4 20V10M10 20V4M16 20v-7M22 20H2', leads: 'M4 5h16v11H9l-5 4z', car: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2', blocked: 'M5 5h14v15H5zM5 9h14M9 3v4M15 3v4M9 13l6 4M15 13l-6 4',
  property: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6', category: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', product: 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10', route: 'M6 19a2 2 0 100-4 2 2 0 000 4zM18 9a2 2 0 100-4 2 2 0 000 4zM8 17h8a3 3 0 000-6H9a3 3 0 010-6h7',
  petservice: 'M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z', faq: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.500 1.200-1.500 2.300M12 17h.01', import: 'M12 3v12M7 10l5 5 5-5M4 20h16', settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  translations: 'M4 6h16M4 12h10M4 18h13', health: 'M3 12h4l2-6 4 12 2-6h6', audit: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', backup: 'M5 6c0-4 14-4 14 0s-14 4-14 0zM5 6v12c0 4 14 4 14 0V6M5 12c0 4 14 4 14 0', account: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  site: 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5', logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9'
};
const navIcon = k => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: NAV_I[k] || '' }));
let leaveCheck = null;
addEventListener('beforeunload', e => { if (leaveCheck && leaveCheck()) e.preventDefault(); });
function go(v) { if (leaveCheck && leaveCheck() && !confirm('لديك تعديلات غير محفوظة. المغادرة دون حفظ؟')) return; leaveCheck = null; view = v; render(); window.scrollTo({ top: 0, behavior: 'instant' }); }
function render() {
  if (me.mustSetPassword) return forceSetPasswordView();
  const toggle = open => side.classList.toggle('open', open);
  const side = h('aside', { class: 'side', id: 'side', onkeydown: e => { if (e.key === 'Escape') toggle(false); } },
    h('div', { class: 'brand' }, h('img', { src: '/assets/img/logo.png', alt: 'SAWA UNITED' }), h('div', null, h('b', null, 'SAWA UNITED'), h('small', null, 'لوحة التحكم'))),
    h('nav', { class: 'navs', 'aria-label': 'أقسام اللوحة' }, NAV.map(([title, keys]) => [title ? h('div', { class: 'navgrp' }, title) : null,
      keys.map(k => h('button', { type: 'button', class: 'nav' + (view === k ? ' on' : ''), 'aria-current': view === k ? 'page' : null, onclick: () => { toggle(false); go(k); } }, navIcon(k), NAV_L[k] || schema.entities[k].plural))])),
    h('div', { class: 'sidefoot' },
      h('a', { class: 'nav', href: '/ar/', target: '_blank' }, navIcon('site'), 'عرض الموقع'),
      h('button', { type: 'button', class: 'nav out', onclick: async () => { try { await api('/api/auth/logout', 'POST', {}); } catch {} location.href = '/'; } }, navIcon('logout'), 'تسجيل الخروج')));
  const main = h('main');
  $('#app').replaceChildren(h('div', { class: 'top' }, h('img', { src: '/assets/img/logo.png', alt: 'SAWA UNITED' }), h('button', { type: 'button', class: 'btn', 'aria-label': 'القائمة', onclick: () => toggle(true) }, '☰')),
    h('div', { class: 'shell' }, side, h('div', { class: 'scrim', onclick: () => toggle(false) }), main));
  Promise.resolve().then(() => view === 'dashboard' ? dashboardView(main) : view === 'settings' ? settingsView(main) : view === 'import' ? importView(main) : view === 'translations' ? translationsView(main) : view === 'account' ? accountView(main) : view === 'backup' ? backupView(main) : view === 'leads' ? leadsView(main) : view === 'health' ? healthView(main) : view === 'audit' ? auditView(main) : entityView(view, main))
    .catch(e => { if (e.message !== ENDED_MSG) main.replaceChildren(h('p', { class: 'errs' }, 'حدث خطأ: ' + e.message)); });
}
(async () => {
  try { me = await (await fetch('/api/admin/me')).json(); if (!me.csrf) throw 0; csrf = me.csrf; schema = await api('/api/admin/schema'); } catch { location.href = '/'; return; }
  render();
})();
})();
