'use strict';
// Bulk import (Excel .xlsx / CSV) for cars, properties and grain products.
const { ENTITIES, clean, UPLOAD_RE } = require('./schema');
const { readXlsx, readCsv, writeXlsx } = require('./xlsx');

const TYPES = ['car', 'property', 'product'];
const LANGS = ['ar', 'en', 'fr'];
const LNAME = { ar: 'عربي', en: 'English', fr: 'Français' };
const MAX_ROWS = 2000;

function columns(type) {
  const cols = [];
  for (const f of ENTITIES[type].fields) {
    if (f.key === 'published' || f.key === 'sort' || f.type === 'videos') continue;
    if (f.type === 'ml' || f.type === 'mltext') {
      for (const l of LANGS) cols.push({ col: `${f.key}_${l}`, field: f, lang: l, label: `${f.label} (${LNAME[l]})`, required: !!f.required, note: f.required ? 'مطلوب بلغة واحدة على الأقل' : '' });
    } else if (f.type === 'ref') {
      if (f.key === 'category_id') cols.push({ col: 'category', field: f, label: 'التصنيف (اسمه)', note: 'اسم التصنيف؛ يُنشأ تلقائياً إن لم يكن موجوداً' });
    } else if (f.type === 'images') {
      cols.push({ col: 'images', field: f, label: 'الصور', note: 'أسماء ملفات الصور التي رفعتها في هذه الصفحة، مفصولة بـ ; (الأولى هي الرئيسية)' });
    } else {
      const c = { col: f.key, field: f, label: f.label, required: !!f.required, note: '' };
      if (f.type === 'select') c.note = 'القيم المسموحة: ' + f.options.map(o => `${o.v} (${o.l})`).join(' | ');
      if (f.type === 'bool') c.note = 'نعم / لا (yes / no)';
      if (f.type === 'number') c.note = 'رقم فقط';
      cols.push(c);
    }
  }
  return cols;
}

function template(type) {
  const cols = columns(type);
  return writeXlsx([
    { name: 'data', rows: [cols.map(c => c.col)] },
    { name: 'تعليمات', rows: [['العمود', 'الوصف', 'مطلوب', 'ملاحظات'], ...cols.map(c => [c.col, c.label, c.required ? 'نعم' : '', c.note]),
      [], ['ملاحظة: اكتب بيانات كل عنصر في صف مستقل بدءاً من الصف الثاني في ورقة data، ولا تغيّر أسماء الأعمدة في الصف الأول.']] }
  ]);
}

function parseFile(buf, type) {
  const rows2d = buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b ? readXlsx(buf) : readCsv(buf.toString('utf8'));
  const hi = rows2d.findIndex(r => r.some(c => String(c).trim()));
  if (hi < 0) throw Object.assign(new Error('empty'), { status: 422 });
  const headers = rows2d[hi].map(c => String(c).trim().toLowerCase());
  const known = new Set(columns(type).map(c => c.col));
  const unknown = headers.filter(h => h && !known.has(h));
  const rows = [];
  rows2d.slice(hi + 1).forEach((r, i) => {
    if (!r.some(c => String(c).trim())) return;
    const o = {}; headers.forEach((h, ci) => { if (h && known.has(h)) o[h] = String(r[ci] ?? '').trim(); });
    rows.push({ row: hi + i + 2, cells: o });
  });
  if (rows.length > MAX_ROWS) throw Object.assign(new Error('too many rows'), { status: 413 });
  return { rows, unknown, found: headers.filter(h => known.has(h)) };
}

const AR_DIGITS = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
const normNum = s => s.replace(/[٠-٩]/g, d => AR_DIGITS[d]).replace(/[٬,\s]/g, '').replace('٫', '.');
const YES = new Set(['yes', 'true', '1', 'y', 'نعم', 'oui', 'x', '✓']), NO = new Set(['no', 'false', '0', 'n', 'لا', 'non', '']);

// ctx: { imageMap: {lowercaseName: '/uploads/..'}, cats: Map(nameLower -> id), createCat(name) -> id | null (dry run) }
function convert(type, cells, ctx) {
  const e = ENTITIES[type]; const input = {}; const errors = []; const warnings = [];
  for (const f of e.fields) {
    if (f.key === 'published' || f.key === 'sort') continue;
    const g = k => (cells[k] ?? '').trim();
    switch (f.type) {
      case 'ml': case 'mltext': {
        const o = {}; for (const l of LANGS) o[l] = g(`${f.key}_${l}`);
        input[f.key] = o; break;
      }
      case 'select': {
        const s = g(f.key); if (!s) break;
        const nz = v => String(v).trim().toLowerCase().replace(/[ةه]$/, '');
        const o = f.options.find(x => nz(x.v) === nz(s) || nz(x.l) === nz(s));
        if (o) input[f.key] = o.v; else errors.push(`${f.label}: القيمة «${s}» غير معروفة`);
        break;
      }
      case 'bool': { const s = g(f.key).toLowerCase(); if (YES.has(s)) input[f.key] = true; else if (NO.has(s)) input[f.key] = s === '' ? undefined : false; else errors.push(`${f.label}: استخدم نعم أو لا`); break; }
      case 'number': { const s = g(f.key); if (s) input[f.key] = normNum(s); break; }
      case 'images': {
        const out = [];
        for (const tok of g('images').split(/[;\n|]+/).map(x => x.trim()).filter(Boolean)) {
          const url = UPLOAD_RE.test(tok) ? tok : ctx.imageMap[tok.toLowerCase()];
          if (url && UPLOAD_RE.test(url)) out.push(url); else warnings.push(`الصورة «${tok}» لم تُرفع في هذه الصفحة وتم تجاهلها`);
        }
        input.images = out; break;
      }
      case 'ref': {
        if (f.key !== 'category_id') break;
        const name = g('category'); if (!name) break;
        let id = ctx.cats.get(name.toLowerCase());
        if (!id) { id = ctx.createCat ? ctx.createCat(name) : null; if (id) ctx.cats.set(name.toLowerCase(), id); else warnings.push(`سيتم إنشاء تصنيف جديد: ${name}`); }
        input.category_id = id; break;
      }
      default: { const s = g(f.key); if (s) input[f.key] = s; }
    }
  }
  const r = clean(e.fields, input);
  return { data: r.data, errors: [...errors, ...r.errors], warnings };
}

module.exports = { TYPES, columns, template, parseFile, convert, MAX_ROWS };
