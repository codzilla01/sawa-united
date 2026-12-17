'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { loadEnv } = require('./lib/env');
loadEnv();
const { openDb, getSettings } = require('./lib/db');
const { createAuth } = require('./lib/auth');
const { ENTITIES, SETTINGS_FIELDS, clean } = require('./lib/schema');
const importer = require('./lib/importer');
const { createBackups } = require('./lib/backup');

const PORT = Number(process.env.PORT || 3000);
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');
const ROOT = __dirname;
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(ROOT, 'uploads'));
const SECURE = process.env.COOKIE_SECURE === 'true';
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';
const LANGS = ['ar', 'en', 'fr'];
const SECTIONS = ['home', 'cars', 'realestate', 'grains', 'petroleum'];
const ITEM_TYPES = { car: 'cars', property: 'realestate', product: 'grains', petservice: 'petroleum' };
const PUBLIC_TYPES = ['car', 'property', 'category', 'product', 'route', 'petservice'];

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
// Read-only starter content shipped with the code (used on hosts with no persistent disk, e.g. Vercel):
// vercel-seed/sawa.db is copied to the database path the first time, and vercel-seed/uploads is served as a fallback for photos.
const SEED_DIR = path.join(ROOT, 'vercel-seed'), SEED_UPLOADS = path.join(SEED_DIR, 'uploads');
{
  const dbPath = path.resolve(process.env.DB_PATH || path.join(ROOT, 'data', 'sawa.db'));
  if (!process.env.SAWA_NO_LISTEN || process.env.SAWA_SEED) {
    try { if (!fs.existsSync(dbPath) && fs.existsSync(path.join(SEED_DIR, 'sawa.db'))) { fs.mkdirSync(path.dirname(dbPath), { recursive: true }); fs.copyFileSync(path.join(SEED_DIR, 'sawa.db'), dbPath); } } catch (e) { console.error('seed copy failed', e.message); }
  }
}
const db = openDb(process.env.DB_PATH || path.join(ROOT, 'data', 'sawa.db'));
const auth = createAuth(db);
const DB_FILE = path.resolve(process.env.DB_PATH || path.join(ROOT, 'data', 'sawa.db'));
const backups = createBackups(db, { dir: path.resolve(process.env.BACKUP_DIR || path.join(path.dirname(DB_FILE), 'backups')), uploadDir: UPLOAD_DIR, keep: Number(process.env.BACKUP_KEEP || 14), intervalHours: Number(process.env.BACKUP_INTERVAL_HOURS ?? 24) });
if (!process.env.SAWA_NO_LISTEN) backups.schedule();

/* ---------- helpers ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"
};
// Public pages may load Google's in-browser translation (English/French pages translate Arabic-only content).
// The admin panel and everything else keep the strict policy above.
const GT = 'https://translate.google.com https://translate.googleapis.com https://translate-pa.googleapis.com https://www.gstatic.com';
const PUBLIC_CSP = "default-src 'self'; img-src 'self' data: blob: https://www.google.com https://fonts.gstatic.com " + GT + "; media-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com " + GT + "; font-src 'self' https://fonts.gstatic.com; script-src 'self' " + GT + "; connect-src 'self' " + GT + "; frame-src 'self' " + GT + "; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
const clientIp = req => (TRUST_PROXY && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : req.socket.remoteAddress) || '';
const parseCookies = req => Object.fromEntries(String(req.headers.cookie || '').split(';').map(c => c.trim().split(/=(.*)/s).slice(0, 2)).filter(x => x[0]));

function send(req, res, status, body, headers = {}) {
  const h = { ...SEC_HEADERS, ...(SECURE ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}), ...headers }; // HTTPS only: browsers always use https afterwards
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  const type = String(h['Content-Type'] || '');
  if (buf.length > 1024 && /text|json|javascript|xml|svg/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    buf = zlib.gzipSync(buf); h['Content-Encoding'] = 'gzip'; h['Vary'] = 'Accept-Encoding';
  }
  h['Content-Length'] = buf.length;
  res.writeHead(status, h); res.end(req.method === 'HEAD' ? undefined : buf);
}
const json = (req, res, status, obj, headers) => send(req, res, status, JSON.stringify(obj), { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store', ...headers });
const fail = (req, res, status, error, extra) => json(req, res, status, { error, ...extra });

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req, limit = 1024 * 1024) {
  const b = await readBody(req, limit);
  try { const v = JSON.parse(b.toString('utf8') || '{}'); return v && typeof v === 'object' ? v : {}; } catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
}

// Heavy photos can have lighter copies next to them: NAME.opt.jpg (max 1600px wide) and NAME.w640.jpg (card size).
// A request for /uploads/w640/NAME.png gets the card copy, a request for /uploads/NAME.png the 1600px copy, else the original file.
const HASHED_IMG = /^([a-f0-9]{24})\.(png|jpe?g)$/;
function lighterImage(file, w) {
  const m = HASHED_IMG.exec(path.basename(file)); if (!m) return file;
  const dir = path.dirname(file);
  for (const v of (w === '640' ? [m[1] + '.w640.jpg', m[1] + '.opt.jpg'] : [m[1] + '.opt.jpg'])) { const c = path.join(dir, v); if (fs.existsSync(c)) return c; }
  return file;
}
function serveFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(req, res, 404, 'Not found', { 'Content-Type': MIME['.txt'] });
    const etag = `"${st.size}-${Math.floor(st.mtimeMs)}"`;
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag, ...SEC_HEADERS }); return res.end(); }
    const isVid = /\.(mp4|webm)$/i.test(file), vt = MIME[path.extname(file).toLowerCase()];
    if (isVid) {
      const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      let a = 0, z = st.size - 1, code = 200;
      if (rg && (rg[1] || rg[2])) {
        a = rg[1] === '' ? Math.max(0, st.size - +rg[2]) : +rg[1]; z = rg[1] === '' || rg[2] === '' ? st.size - 1 : Math.min(+rg[2], st.size - 1); code = 206;
        if (a > z || a >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}`, ...SEC_HEADERS }); return res.end(); }
      }
      res.writeHead(code, { 'Content-Type': vt, 'Content-Length': z - a + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': cache, ETag: etag, ...(code === 206 ? { 'Content-Range': `bytes ${a}-${z}/${st.size}` } : {}), ...SEC_HEADERS });
      return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, { start: a, end: z }).pipe(res);
    }
    fs.readFile(file, (e, data) => e ? send(req, res, 500, 'Error') : send(req, res, 200, data, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': cache, ETag: etag }));
  });
}
function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, decodeURIComponent(rel)));
  return p.startsWith(base + path.sep) ? p : null;
}

/* ---------- items ---------- */
const rowToItem = r => ({ id: r.id, type: r.type, sort: r.sort, created_at: r.created_at, ...JSON.parse(r.data) });
const qItems = db.prepare('SELECT * FROM items WHERE type=? ORDER BY sort ASC, id DESC');
const qItem = db.prepare('SELECT * FROM items WHERE id=?');
const listItems = (type, publicOnly) => qItems.all(type).map(rowToItem).filter(i => !publicOnly || i.published !== false);

/* ---------- analytics ---------- */
const trackHits = new Map();
function trackAllowed(ip) {
  const now = Date.now(); const e = trackHits.get(ip);
  if (!e || e.reset < now) { trackHits.set(ip, { n: 1, reset: now + 60000 }); if (trackHits.size > 5000) trackHits.clear(); return true; }
  return ++e.n <= 120;
}
function weekKey(d) { const y0 = Date.UTC(d.getUTCFullYear(), 0, 1); const yday = Math.floor((d - y0) / 864e5); const wd = (d.getUTCDay() + 6) % 7; return `${d.getUTCFullYear()}-W${String(Math.floor((yday + 7 - wd) / 7)).padStart(2, '0')}`; }
function keyFor(d, g) { const iso = d.toISOString().slice(0, 10); return g === 'day' ? iso : g === 'month' ? iso.slice(0, 7) : g === 'year' ? iso.slice(0, 4) : weekKey(d); }
const SQL_GROUP = { day: "strftime('%Y-%m-%d',ts)", week: "strftime('%Y-W%W',ts)", month: "strftime('%Y-%m',ts)", year: "strftime('%Y',ts)" };

function stats(q) {
  const dre = /^\d{4}-\d{2}-\d{2}$/;
  const today = new Date().toISOString().slice(0, 10);
  let to = dre.test(q.to) ? q.to : today;
  let from = dre.test(q.from) ? q.from : new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  if (from > to) [from, to] = [to, from];
  if ((new Date(to) - new Date(from)) / 864e5 > 3660) from = new Date(new Date(to) - 3660 * 864e5).toISOString().slice(0, 10);
  const group = SQL_GROUP[q.group] ? q.group : 'day';
  const rows = db.prepare(`SELECT ${SQL_GROUP[group]} g, type, section, COUNT(*) c FROM events WHERE ts>=? AND ts<date(?,'+1 day') GROUP BY g,type,section`).all(from, to);
  const keys = []; const seen = new Set();
  for (let d = new Date(from + 'T00:00:00Z'); d <= new Date(to + 'T00:00:00Z'); d = new Date(d.getTime() + 864e5)) { const k = keyFor(d, group); if (!seen.has(k)) { seen.add(k); keys.push(k); } }
  const idx = Object.fromEntries(keys.map((k, i) => [k, i]));
  const zeros = () => keys.map(() => 0);
  const series = { keys, views: zeros(), wa: zeros(), bySection: {}, waBySection: {} };
  for (const s of SECTIONS) { series.bySection[s] = zeros(); series.waBySection[s] = zeros(); }
  for (const r of rows) {
    const i = idx[r.g]; if (i == null) continue;
    if (r.type === 'view') { series.views[i] += r.c; if (series.bySection[r.section]) series.bySection[r.section][i] += r.c; }
    else if (r.type === 'wa') { series.wa[i] += r.c; if (series.waBySection[r.section]) series.waBySection[r.section][i] += r.c; }
  }
  const sum = a => a.reduce((x, y) => x + y, 0);
  const totals = { views: sum(series.views), wa: sum(series.wa), detail: 0 };
  for (const s of SECTIONS) totals[s] = sum(series.bySection[s]);
  totals.detail = db.prepare("SELECT COUNT(*) c FROM events WHERE type='view' AND item_id IS NOT NULL AND ts>=? AND ts<date(?,'+1 day')").get(from, to).c;
  const top = {};
  for (const t of Object.keys(ITEM_TYPES)) {
    const r = db.prepare("SELECT item_id id, SUM(type='view') views, SUM(type='wa') wa FROM events WHERE item_type=? AND item_id IS NOT NULL AND ts>=? AND ts<date(?,'+1 day') GROUP BY item_id ORDER BY views DESC, wa DESC LIMIT 10").all(t, from, to);
    top[t] = r.map(x => { const it = qItem.get(x.id); const d = it ? JSON.parse(it.data) : null; const nm = d ? (d.name || d.title) : null; return { id: x.id, name: nm ? (nm.ar || nm.en || nm.fr) : `#${x.id} (محذوف)`, views: x.views, wa: x.wa }; });
  }
  const engagement = SECTIONS.map(s => ({ section: s, views: totals[s], wa: sum(series.waBySection[s]), total: totals[s] + sum(series.waBySection[s]) })).sort((a, b) => b.total - a.total);
  return { from, to, group, totals, series, top, engagement };
}

/* ---------- uploads ---------- */
function sniff(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 8 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.length > 12 && b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'webp';
  if (b.length > 6 && /^GIF8[79]a$/.test(b.slice(0, 6).toString())) return 'gif';
  if (b.length > 12 && b.slice(4, 8).toString() === 'ftyp') return 'mp4';
  if (b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  return null;
}

/* ---------- SEO shell ---------- */
const SHELL = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const SEC_TITLES = {
  cars: { ar: 'تأجير السيارات', en: 'Car Rental', fr: 'Location de voitures' },
  realestate: { ar: 'العقارات', en: 'Real Estate', fr: 'Immobilier' },
  grains: { ar: 'الحبوب والبقوليات', en: 'Grains & Pulses', fr: 'Céréales et légumineuses' },
  petroleum: { ar: 'نقل البترول ومشتقاته', en: 'Petroleum Transportation', fr: 'Transport de pétrole' }
};
const ROUTE_RE = /^\/(ar|en|fr)(?:\/(cars|real-estate|grains|petroleum)(?:\/(\d+))?)?\/?$/;
const SLUG = { cars: ['cars', 'car'], 'real-estate': ['realestate', 'property'], grains: ['grains', 'product'], petroleum: ['petroleum', 'petservice'] };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ml = (o, l) => (o && (o[l] || o.ar || o.en || o.fr)) || '';

function renderShell(req, m) {
  const [, lang, slug, id] = m;
  const s = getSettings(db);
  const company = ml(s.company_name, lang);
  let title = company, desc = ml(s.seo_description, lang), image = s.logo || s.hero_image || ''; // the logo is a light file, good for link previews
  let itemLd = null;
  if (slug) {
    const [sec, itype] = SLUG[slug];
    title = `${ml(SEC_TITLES[sec], lang)} | ${company}`;
    if (id) {
      const it = qItem.get(Number(id));
      if (it && it.type === itype) { const d = JSON.parse(it.data); title = `${ml(d.name || d.title, lang)} | ${company}`; desc = ml(d.description, lang).slice(0, 160) || desc; image = (d.images && d.images[0]) || image; itemLd = { name: ml(d.name || d.title, lang), d }; }
    }
  }
  const base = SITE_URL || `http://${req.headers.host}`;
  const tail = (slug ? '/' + slug : '') + (slug && id ? '/' + id : '');
  const alts = LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="${esc(base + '/' + l + tail)}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${esc(base + '/ar' + tail)}">`;
  const abs = u => (u && /^\//.test(u) ? base + u : u || undefined);
  const sameAs = Object.keys(s).filter(k => k.startsWith('social_') && s[k]).map(k => s[k]);
  const tel = [s.phone, s.phone2].filter(Boolean).map(p => String(p).replace(/[^\d+]/g, ''));
  const org = { '@type': 'Organization', '@id': base + '/#org', name: company, url: base + '/' + lang, logo: abs(s.logo), email: s.email || undefined, telephone: tel.length ? tel : undefined, address: ml(s.hq, lang) ? { '@type': 'PostalAddress', streetAddress: ml(s.hq, lang) } : undefined, sameAs: sameAs.length ? sameAs : undefined };
  const graph = [org, { '@type': 'WebSite', url: base + '/' + lang, name: company, inLanguage: lang, publisher: { '@id': base + '/#org' } }];
  if (slug) {
    const crumbs = [[ml({ ar: 'الرئيسية', en: 'Home', fr: 'Accueil' }, lang), base + '/' + lang], [ml(SEC_TITLES[SLUG[slug][0]], lang), base + '/' + lang + '/' + slug]];
    if (itemLd) crumbs.push([itemLd.name, base + '/' + lang + tail]);
    graph.push({ '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) });
    if (itemLd) { const d = itemLd.d; graph.push({ '@type': 'Product', name: itemLd.name, description: desc || undefined, image: (d.images || []).slice(0, 6).map(abs), brand: d.brand ? { '@type': 'Brand', name: String(d.brand) } : undefined, url: base + '/' + lang + tail, offers: d.price ? { '@type': 'Offer', price: String(d.price), priceCurrency: d.currency || undefined, availability: d.status === 'available' ? 'https://schema.org/InStock' : undefined } : undefined }); }
  }
  const ld = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
  const head = `<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(base + '/' + lang + tail)}">${alts}<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:site_name" content="${esc(company)}"><meta property="og:locale" content="${lang === 'ar' ? 'ar_AR' : lang === 'fr' ? 'fr_FR' : 'en_US'}"><meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${esc(title)}">${image ? `<meta property="og:image" content="${esc(base + image)}"><meta property="og:image:alt" content="${esc(company)}"><meta name="twitter:image" content="${esc(base + image)}">` : ''}${ld}`;
  return SHELL.replace('<!--HEAD-->', head).replace('<html lang="ar" dir="rtl">', `<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`);
}

/* ---------- routing ---------- */
const routes = [];
const route = (method, re, handler, opts = {}) => routes.push({ method, re, handler, ...opts });

// public API
route('GET', /^\/api\/public\/bootstrap$/, (req, res) => {
  const tr = {}; for (const r of db.prepare('SELECT lang,key,value FROM translations').all()) (tr[r.lang] ||= {})[r.key] = r.value;
  json(req, res, 200, { settings: getSettings(db), translations: tr });
});
route('GET', /^\/api\/public\/items$/, (req, res, { query }) => {
  if (!PUBLIC_TYPES.includes(query.get('type'))) return fail(req, res, 400, 'bad type');
  json(req, res, 200, listItems(query.get('type'), true));
});
route('GET', /^\/api\/public\/items\/(\d+)$/, (req, res, { params }) => {
  const r = qItem.get(Number(params[0]));
  if (!r || !PUBLIC_TYPES.includes(r.type)) return fail(req, res, 404, 'not found');
  const it = rowToItem(r); if (it.published === false) return fail(req, res, 404, 'not found');
  json(req, res, 200, it);
});
route('GET', /^\/api\/public\/cars\/(\d+)\/availability$/, (req, res, { params, query }) => {
  const r = qItem.get(Number(params[0]));
  if (!r || r.type !== 'car') return fail(req, res, 404, 'not found');
  const car = rowToItem(r);
  const from = String(query.get('from') || '').slice(0, 10), to = String(query.get('to') || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return fail(req, res, 400, 'bad dates');
  if (car.published === false || car.status !== 'available') return json(req, res, 200, { available: false, reason: 'status' });
  const clash = listItems('blocked').some(b => b.car_id === car.id && b.start && b.end && b.start <= to && b.end >= from);
  json(req, res, 200, { available: !clash, reason: clash ? 'booked' : null });
});
route('POST', /^\/api\/track$/, async (req, res) => {
  if (!trackAllowed(clientIp(req))) return fail(req, res, 429, 'rate');
  const b = await readJson(req, 4096);
  const type = b.type === 'wa' ? 'wa' : b.type === 'view' ? 'view' : null;
  if (!type || !SECTIONS.includes(b.section)) return fail(req, res, 400, 'bad event');
  let itemType = null, itemId = null;
  if (b.item_type) {
    if (ITEM_TYPES[b.item_type] !== b.section || !Number.isInteger(b.item_id)) return fail(req, res, 400, 'bad event');
    itemType = b.item_type; itemId = b.item_id;
  }
  db.prepare('INSERT INTO events(type,section,item_type,item_id,lang) VALUES(?,?,?,?,?)').run(type, b.section, itemType, itemId, LANGS.includes(b.lang) ? b.lang : null);
  json(req, res, 204 === 0 ? 204 : 200, { ok: true });
});

// auth
route('POST', /^\/api\/auth\/enter$/, async (req, res, ctx) => {
  if (process.env.SAWA_DISABLE_ADMIN === '1') return fail(req, res, 404, 'not found'); // public preview hosts: no admin entry
  if (auth.session(ctx.token)) return json(req, res, 200, { ok: true }); // this browser is already the active admin
  let code; try { const b = await readJson(req, 256); code = b && typeof b.code === 'string' ? b.code : undefined; } catch {} // body is optional (plain hold-logo has none)
  const r = auth.enter(code, clientIp(req));
  if (r.error) return fail(req, res, r.error === 'busy' ? 409 : r.error === 'locked' ? 429 : 401, r.error);
  json(req, res, 200, { ok: true }, { 'Set-Cookie': `sid=${r.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${r.maxAge}${SECURE ? '; Secure' : ''}` });
});
route('POST', /^\/api\/auth\/logout$/, (req, res, ctx) => {
  auth.logout(ctx.token);
  json(req, res, 200, { ok: true }, { 'Set-Cookie': `sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${SECURE ? '; Secure' : ''}` });
}, { admin: true });

// admin API
route('GET', /^\/api\/admin\/me$/, (req, res, ctx) => json(req, res, 200, { username: ctx.user.username, role: ctx.user.role, csrf: ctx.user.csrf, mustSetPassword: ctx.user.mustSetPassword }), { admin: true });
route('GET', /^\/api\/admin\/schema$/, (req, res) => json(req, res, 200, { entities: ENTITIES, settings: SETTINGS_FIELDS }), { admin: true });
route('GET', /^\/api\/admin\/items$/, (req, res, { query }) => {
  const t = query.get('type'); if (!ENTITIES[t]) return fail(req, res, 400, 'bad type');
  json(req, res, 200, listItems(t, false));
}, { admin: true });
route('POST', /^\/api\/admin\/items$/, async (req, res) => {
  const b = await readJson(req); const e = ENTITIES[b.type]; if (!e) return fail(req, res, 400, 'bad type');
  const { data, errors } = clean(e.fields, b.data); if (errors.length) return fail(req, res, 422, 'validation', { details: errors });
  const sort = Number.isInteger(data.sort) ? data.sort : 0;
  const r = db.prepare('INSERT INTO items(type,data,sort) VALUES(?,?,?)').run(b.type, JSON.stringify(data), sort);
  json(req, res, 201, { id: Number(r.lastInsertRowid) });
}, { admin: true });
route('PUT', /^\/api\/admin\/items\/(\d+)$/, async (req, res, { params }) => {
  const row = qItem.get(Number(params[0])); if (!row) return fail(req, res, 404, 'not found');
  const b = await readJson(req); const e = ENTITIES[row.type];
  const { data, errors } = clean(e.fields, b.data); if (errors.length) return fail(req, res, 422, 'validation', { details: errors });
  db.prepare("UPDATE items SET data=?,sort=?,updated_at=datetime('now') WHERE id=?").run(JSON.stringify(data), Number.isInteger(data.sort) ? data.sort : 0, row.id);
  json(req, res, 200, { ok: true });
}, { admin: true });
route('DELETE', /^\/api\/admin\/items\/(\d+)$/, (req, res, { params }) => {
  const id = Number(params[0]); const row = qItem.get(id); if (!row) return fail(req, res, 404, 'not found');
  db.prepare('DELETE FROM items WHERE id=?').run(id);
  if (row.type === 'car') for (const b of listItems('blocked')) if (b.car_id === id) db.prepare('DELETE FROM items WHERE id=?').run(b.id);
  json(req, res, 200, { ok: true });
}, { admin: true });
route('GET', /^\/api\/admin\/settings$/, (req, res) => json(req, res, 200, getSettings(db)), { admin: true });
route('PUT', /^\/api\/admin\/settings$/, async (req, res) => {
  const b = await readJson(req); const { data, errors } = clean(SETTINGS_FIELDS, b);
  if (errors.length) return fail(req, res, 422, 'validation', { details: errors });
  const up = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  for (const [k, v] of Object.entries(data)) up.run(k, JSON.stringify(v));
  json(req, res, 200, { ok: true });
}, { admin: true });
route('GET', /^\/api\/admin\/translations$/, (req, res) => {
  const tr = {}; for (const r of db.prepare('SELECT lang,key,value FROM translations').all()) (tr[r.lang] ||= {})[r.key] = r.value;
  json(req, res, 200, tr);
}, { admin: true });
route('PUT', /^\/api\/admin\/translations$/, async (req, res) => {
  const b = await readJson(req, 2 * 1024 * 1024);
  const up = db.prepare('INSERT INTO translations(lang,key,value) VALUES(?,?,?) ON CONFLICT(lang,key) DO UPDATE SET value=excluded.value');
  const del = db.prepare('DELETE FROM translations WHERE lang=? AND key=?');
  db.exec('BEGIN');
  try {
    for (const l of LANGS) for (const [k, v] of Object.entries(b[l] || {})) {
      if (!/^[\w.]{1,80}$/.test(k)) continue;
      const s = String(v == null ? '' : v).slice(0, 1000).trim();
      if (s) up.run(l, k, s); else del.run(l, k);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  json(req, res, 200, { ok: true });
}, { admin: true });
route('GET', /^\/api\/admin\/stats$/, (req, res, { query }) => json(req, res, 200, stats(Object.fromEntries(query))), { admin: true });
route('POST', /^\/api\/admin\/upload$/, async (req, res) => {
  const buf = await readBody(req, 50 * 1024 * 1024);
  const ext = sniff(buf); if (!ext) return fail(req, res, 415, 'unsupported');
  if (buf.length > 10 * 1024 * 1024 && ext !== 'mp4' && ext !== 'webm') return fail(req, res, 413, 'too large');
  const name = crypto.randomBytes(12).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  json(req, res, 201, { url: '/uploads/' + name });
}, { admin: true });
// bulk import (Excel / CSV)
route('GET', /^\/api\/admin\/import\/columns$/, (req, res, { query }) => {
  const t = query.get('type'); if (!importer.TYPES.includes(t)) return fail(req, res, 400, 'bad type');
  json(req, res, 200, importer.columns(t).map(c => ({ col: c.col, label: c.label, required: c.required || false, note: c.note })));
}, { admin: true });
route('GET', /^\/api\/admin\/import\/template$/, (req, res, { query }) => {
  const t = query.get('type'); if (!importer.TYPES.includes(t)) return fail(req, res, 400, 'bad type');
  send(req, res, 200, importer.template(t), { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="sawa-${t}-template.xlsx"`, 'Cache-Control': 'no-store' });
}, { admin: true });
route('POST', /^\/api\/admin\/import\/parse$/, async (req, res, { query }) => {
  const t = query.get('type'); if (!importer.TYPES.includes(t)) return fail(req, res, 400, 'bad type');
  const buf = await readBody(req, 10 * 1024 * 1024);
  try { json(req, res, 200, importer.parseFile(buf, t)); }
  catch (e) { fail(req, res, e.status || 422, e.status === 413 ? `الحد الأقصى ${importer.MAX_ROWS} صف في الملف الواحد` : 'تعذر قراءة الملف. استخدم قالب Excel (.xlsx) أو CSV بترميز UTF-8.'); }
}, { admin: true });
route('POST', /^\/api\/admin\/import\/commit$/, async (req, res) => {
  const b = await readJson(req, 12 * 1024 * 1024);
  if (!importer.TYPES.includes(b.type) || !Array.isArray(b.rows) || b.rows.length > importer.MAX_ROWS) return fail(req, res, 400, 'bad request');
  const imageMap = {}; for (const [k, v] of Object.entries(b.imageMap && typeof b.imageMap === 'object' ? b.imageMap : {})) if (typeof v === 'string') imageMap[String(k).toLowerCase()] = v;
  const dry = b.dryRun !== false;
  const cats = new Map(); for (const c of listItems('category')) for (const l of ['ar', 'en', 'fr']) if (c.name && c.name[l]) cats.set(c.name[l].toLowerCase(), c.id);
  const ins = db.prepare('INSERT INTO items(type,data,sort) VALUES(?,?,?)');
  const ctx = { imageMap, cats, createCat: dry ? null : name => { const nm = { ar: name, en: name, fr: name }; return Number(ins.run('category', JSON.stringify({ name: nm, images: [], published: true, sort: 0 }), 0).lastInsertRowid); } };
  const results = []; let created = 0;
  if (!dry) db.exec('BEGIN');
  try {
    for (const r of b.rows) {
      const { data, errors, warnings } = importer.convert(b.type, r && typeof r.cells === 'object' && r.cells ? r.cells : {}, ctx);
      const ok = !errors.length;
      if (ok && !dry) { ins.run(b.type, JSON.stringify(data), Number.isInteger(data.sort) ? data.sort : 0); created++; }
      results.push({ row: r.row, ok, errors, warnings });
    }
    if (!dry) db.exec('COMMIT');
  } catch (e) { if (!dry) db.exec('ROLLBACK'); throw e; }
  json(req, res, 200, { dryRun: dry, created, valid: results.filter(x => x.ok).length, invalid: results.filter(x => !x.ok).length, results });
}, { admin: true });
route('POST', /^\/api\/admin\/password$/, async (req, res, ctx) => {
  const b = await readJson(req, 4096);
  if (typeof b.next !== 'string' || b.next.length < 12) return fail(req, res, 422, 'weak');
  const err = auth.changePassword(ctx.user.userId, ctx.token, b.current, b.next);
  if (err) return fail(req, res, 403, err);
  json(req, res, 200, { ok: true });
}, { admin: true });
// First login only: no current password exists yet to confirm, so this sets one without it.
route('POST', /^\/api\/admin\/password\/initial$/, async (req, res, ctx) => {
  const b = await readJson(req, 4096);
  if (typeof b.next !== 'string' || b.next.length < 12) return fail(req, res, 422, 'weak');
  const err = auth.setInitialPassword(ctx.user.userId, b.next);
  if (err) return fail(req, res, 403, err);
  json(req, res, 200, { ok: true });
}, { admin: true });


// backups
route('GET', /^\/api\/admin\/backups$/, (req, res) => json(req, res, 200, { busy: backups.busy, list: backups.list() }), { admin: true });
route('POST', /^\/api\/admin\/backups$/, async (req, res) => json(req, res, 201, await backups.create('manual')), { admin: true });
route('POST', /^\/api\/admin\/backups\/upload$/, async (req, res) => json(req, res, 201, await backups.importUpload(req, 2 * 1024 * 1024 * 1024)), { admin: true });
route('DELETE', /^\/api\/admin\/backups\/([\w-]+)$/, async (req, res, { params }) => { await backups.remove(params[0]); json(req, res, 200, { ok: true }); }, { admin: true });
route('POST', /^\/api\/admin\/backups\/([\w-]+)\/restore$/, async (req, res, { params }) => json(req, res, 200, await backups.restore(params[0])), { admin: true });
route('GET', /^\/api\/admin\/backups\/([\w-]+)\/download$/, async (req, res, { params, query }) => {
  const id = params[0]; if (!backups.list().some(b => b.id === id)) return fail(req, res, 404, 'not found');
  const full = query.get('full') !== '0';
  res.writeHead(200, { ...SEC_HEADERS, 'Content-Type': 'application/gzip', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="sawa-backup-${id}${full ? '' : '-db'}.tar.gz"` });
  await backups.stream(id, res, { full });
}, { admin: true });

// two-factor authentication (TOTP)
route('GET', /^\/api\/admin\/2fa$/, (req, res, ctx) => json(req, res, 200, auth.twofa.status(ctx.user.userId)), { admin: true });
route('POST', /^\/api\/admin\/2fa\/setup$/, async (req, res, ctx) => {
  const b = await readJson(req, 2048); const r = auth.twofa.setup(ctx.user.userId, b.password);
  if (r.error) return fail(req, res, 403, r.error);
  json(req, res, 200, r);
}, { admin: true });
route('POST', /^\/api\/admin\/2fa\/enable$/, async (req, res, ctx) => {
  const b = await readJson(req, 2048); const r = auth.twofa.enable(ctx.user.userId, b.code);
  if (r.error) return fail(req, res, 422, r.error);
  json(req, res, 200, r);
}, { admin: true });
route('POST', /^\/api\/admin\/2fa\/disable$/, async (req, res, ctx) => {
  const b = await readJson(req, 2048); const r = auth.twofa.disable(ctx.user.userId, b.password, b.code);
  if (r.error) return fail(req, res, 403, r.error);
  json(req, res, 200, { ok: true });
}, { admin: true });

function sitemap(req) {
  const base = SITE_URL || `http://${req.headers.host}`;
  const urls = [];
  const add = p => LANGS.forEach(l => urls.push(`${base}/${l}${p}`));
  add(''); ['cars', 'real-estate', 'grains', 'petroleum'].forEach(s => add('/' + s));
  const map = { car: 'cars', property: 'real-estate', product: 'grains', petservice: 'petroleum' };
  for (const [t, s] of Object.entries(map)) for (const i of listItems(t, true)) add(`/${s}/${i.id}`);
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${esc(u)}</loc></url>`).join('')}</urlset>`;
}

/* ---------- server ---------- */
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'); const pathname = url.pathname;
    const cookies = parseCookies(req); const token = cookies.sid;
    const method = req.method === 'HEAD' ? 'GET' : req.method;

    if (pathname.startsWith('/api/')) {
      for (const r of routes) {
        const m = r.method === method && pathname.match(r.re); if (!m) continue;
        const ctx = { params: m.slice(1), query: url.searchParams, token };
        if (r.admin) {
          const user = auth.session(token);
          if (!user) return fail(req, res, 401, 'unauthorized');
          if (method !== 'GET' && req.headers['x-csrf-token'] !== user.csrf) return fail(req, res, 403, 'csrf');
          ctx.user = user;
        } else if (method === 'POST' && pathname === '/api/auth/enter' && req.headers['x-requested-with'] !== 'sawa') return fail(req, res, 403, 'csrf');
        return await r.handler(req, res, ctx);
      }
      return fail(req, res, 404, 'not found');
    }
    if (method !== 'GET') return send(req, res, 405, 'Method not allowed', { 'Content-Type': MIME['.txt'] });

    if (pathname === '/admin' || pathname.startsWith('/admin-assets/')) {
      if (!auth.session(token)) return send(req, res, 404, 'Not found', { 'Content-Type': MIME['.txt'] });
      const file = pathname === '/admin' ? path.join(ROOT, 'admin', 'admin.html') : safeJoin(path.join(ROOT, 'admin'), pathname.slice('/admin-assets/'.length));
      return file ? serveFile(req, res, file, 'no-store') : send(req, res, 404, 'Not found');
    }
    if (pathname.startsWith('/assets/')) { const f = safeJoin(path.join(ROOT, 'public', 'assets'), pathname.slice(8)); return f ? serveFile(req, res, f, /\.(js|css)$/.test(f) ? 'no-cache' : 'public, max-age=3600') : send(req, res, 404, 'Not found'); }
    if (pathname.startsWith('/uploads/')) {
      const card = pathname.startsWith('/uploads/w640/'); // /uploads/w640/NAME = card-size copy (in the path, because proxies may ignore query strings)
      const rel = pathname.slice(card ? 14 : 9);
      let f = safeJoin(UPLOAD_DIR, rel);
      if (f) f = lighterImage(f, card ? '640' : ''); // a lighter copy of a heavy photo, when one exists
      if (f && !fs.existsSync(f) && fs.existsSync(SEED_UPLOADS)) { const g = safeJoin(SEED_UPLOADS, rel); if (g) f = lighterImage(g, card ? '640' : ''); } // photos shipped with the code
      return f ? serveFile(req, res, f, 'public, max-age=2592000, immutable') : send(req, res, 404, 'Not found');
    }
    if (pathname === '/robots.txt') return send(req, res, 200, `User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${SITE_URL || 'http://' + req.headers.host}/sitemap.xml\n`, { 'Content-Type': MIME['.txt'] });
    if (pathname === '/sitemap.xml') return send(req, res, 200, sitemap(req), { 'Content-Type': MIME['.xml'] });
    if (pathname === '/favicon.ico') return serveFile(req, res, path.join(ROOT, 'public', 'assets', 'img', 'favicon.svg'), 'public, max-age=3600');
    if (pathname === '/') {
      const al = String(req.headers['accept-language'] || '').toLowerCase();
      const lang = LANGS.includes(cookies.lang) ? cookies.lang : (al.startsWith('fr') ? 'fr' : al.startsWith('en') ? 'en' : 'ar');
      return send(req, res, 302, '', { Location: '/' + lang + '/', 'Cache-Control': 'no-store' });
    }
    const m = pathname.match(ROUTE_RE);
    const status = m ? 200 : 404;
    const mm = m || [null, 'ar'];
    return send(req, res, status, renderShell(req, mm), { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache', 'Content-Security-Policy': PUBLIC_CSP });
  } catch (e) {
    if (!res.headersSent) fail(req, res, e.status || 500, e.status ? e.message : 'server error');
    if (!e.status) console.error(e);
  }
});

// Always listen (hosting wrappers load this file via require, so a require.main guard would never start it); tests set SAWA_NO_LISTEN.
if (!process.env.SAWA_NO_LISTEN) server.listen(PORT, () => console.log(`SAWA UNITED running on http://localhost:${PORT}`));
module.exports = { server, db };
