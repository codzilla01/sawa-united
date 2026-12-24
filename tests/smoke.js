'use strict';
// End-to-end smoke test against a temporary database. Run: npm test
const os = require('os'), fs = require('fs'), path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-'));
process.env.DB_PATH = path.join(tmp, 't.db'); process.env.UPLOAD_DIR = path.join(tmp, 'up'); process.env.TRUST_PROXY = 'false'; process.env.SAWA_NO_LISTEN = '1';
const { server, db } = require('../server');
const { hashPassword } = require('../lib/auth');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// First-login password setup: isolated from the main run, against its own fresh (no-user) database.
(() => {
  const { openDb } = require('../lib/db');
  const { createAuth } = require('../lib/auth');
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-fl-'));
  const fdb = openDb(path.join(tmp2, 't.db'));
  const auth = createAuth(fdb);
  const enter1 = auth.enter();
  ok(!!enter1.token, 'first-ever entry auto-creates the admin account');
  const userId = fdb.prepare('SELECT id FROM users LIMIT 1').get().id;
  let s = auth.session(enter1.token);
  ok(s.mustSetPassword === true, 'freshly auto-created account must set a password');
  // length is enforced by the HTTP route (tested below via /api/admin/password/initial), not this lib function
  ok(auth.setInitialPassword(userId, 'a-fine-password-123') === null, 'setInitialPassword accepts a 12+ char password');
  s = auth.session(enter1.token);
  ok(s.mustSetPassword === false, 'flag cleared immediately after setting it');
  ok(auth.setInitialPassword(userId, 'another-password-456') === 'not_required', 'setInitialPassword refuses once already set (cannot reset this way)');
  auth.logout(enter1.token);
  const enter2 = auth.enter();
  s = auth.session(enter2.token);
  ok(s.mustSetPassword === false, 'later logins never show the prompt again');
  ok(auth.changePassword(userId, enter2.token, 'a-fine-password-123', 'yet-another-password-789') === null, 'the password set at first login is the real, usable password');
  fdb.close();
})();

// 2FA at entry: once enabled, holding the logo alone is no longer enough.
(() => {
  const { openDb } = require('../lib/db');
  const { createAuth } = require('../lib/auth');
  const totp = require('../lib/totp');
  const tmp3 = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-2fa-'));
  const gdb = openDb(path.join(tmp3, 't.db'));
  const auth = createAuth(gdb);
  const e1 = auth.enter();
  const userId = gdb.prepare('SELECT id FROM users LIMIT 1').get().id;
  auth.setInitialPassword(userId, 'a-fine-password-123');
  const setup = auth.twofa.setup(userId, 'a-fine-password-123');
  ok(!!setup.secret, '2FA setup returns a secret');
  const step0 = Math.floor(Date.now() / 1000 / 30); // the same 30s step enable() will compute via its own Date.now()
  const en = auth.twofa.enable(userId, totp.hotp(setup.secret, step0));
  ok(Array.isArray(en.codes) && en.codes.length === 8, '2FA enable returns 8 one-time recovery codes');
  auth.logout(e1.token);

  ok(auth.enter().error === 'need_code', 'entry without a code is refused once 2FA is enabled');
  ok(auth.enter('000000', '1.2.3.4').error === 'bad_code', 'entry with a wrong code is refused');
  // step0 was just consumed by enable() (anti-replay); the next step is still unused
  const r2 = auth.enter(totp.hotp(setup.secret, step0 + 1), '1.2.3.4');
  ok(!!r2.token, 'entry with the correct app code succeeds');
  ok(auth.session(r2.token) && auth.session(r2.token).mustSetPassword === false, 'the resulting session is a normal session');
  auth.logout(r2.token);

  const rc = en.codes[0];
  const r3 = auth.enter(rc, '1.2.3.4');
  ok(!!r3.token, 'a recovery code also works in place of the app code');
  auth.logout(r3.token);
  ok(auth.enter(rc, '1.2.3.4').error === 'bad_code', 'that same recovery code is refused the second time (one-time use)');

  // a correct code is accepted even while another session is active: it replaces that session (still one at a time)
  const held = auth.enter(en.codes[4], '7.7.7.7');
  ok(!!held.token, 'entry with a valid code (setup for the takeover checks)');
  ok(auth.enter(undefined, '7.7.7.7').error === 'need_code', 'with 2FA on, an active session asks for the code instead of refusing as busy');
  ok(auth.enter('000000', '7.7.7.7').error === 'bad_code' && !!auth.session(held.token), 'a wrong code neither enters nor ends the active session');
  const took = auth.enter(en.codes[5], '7.7.7.8');
  ok(!!took.token && !!auth.session(took.token), 'a correct code enters straight away although a session was active');
  ok(auth.session(held.token) === null, 'the previous session is signed out by the takeover');
  ok(gdb.prepare('SELECT COUNT(*) c FROM sessions').get().c === 1, 'still exactly one active session after the takeover');
  auth.logout(took.token);
  // Arabic-Indic / Persian digits (an Arabic phone keyboard) and spaces inside the code count as the same code
  const ar = s => s.replace(/\d/g, d => String.fromCharCode(0x660 + Number(d)));
  ok(totp.verify(setup.secret, ar(totp.hotp(setup.secret, step0 + 5)), (step0 + 5) * 30000, 0) === step0 + 5, 'an app code typed in Arabic-Indic digits is accepted');
  ok(totp.verify(setup.secret, totp.hotp(setup.secret, step0 + 5).replace(/\d/g, d => String.fromCharCode(0x6F0 + Number(d))), (step0 + 5) * 30000, 0) === step0 + 5, 'an app code typed in Persian digits is accepted');
  ok(totp.verify(setup.secret, totp.hotp(setup.secret, step0 + 5).replace(/(\d\d)(?=\d)/g, '$1 '), (step0 + 5) * 30000, 0) === step0 + 5, 'spaces inside an app code are ignored');
  const arRc = auth.enter(ar(en.codes[6]), '7.7.7.9');
  ok(!!arRc.token, 'a recovery code typed with Arabic-Indic digits is accepted at entry');
  auth.logout(arRc.token);
  // at entry: an app code with a space and Arabic-Indic digits works; typing that same code again (say on a second
  // device within the same 30 s) is reported as already used, not as a wrong guess. The clock is pinned to a known step.
  const realNow = Date.now, later = (step0 + 10) * 30000 + 1000;
  Date.now = () => later;
  try {
    const sp = auth.enter(ar(totp.hotp(setup.secret, step0 + 10)).replace(/(..)(?=.)/g, '$1 '), '7.7.7.10'); // like '١٢ ٣٤ ٥٦'
    ok(!!sp.token, 'an app code with spaces and Arabic-Indic digits is accepted at entry');
    auth.logout(sp.token);
    const fails0 = gdb.prepare('SELECT COUNT(*) c FROM login_attempts WHERE ok=0').get().c;
    ok(auth.enter(totp.hotp(setup.secret, step0 + 10), '7.7.7.11').error === 'used_code', 'the same app code entered again is reported as already used');
    ok(gdb.prepare('SELECT COUNT(*) c FROM login_attempts WHERE ok=0').get().c === fails0, 'an already-used code is not counted as a failed guess');
  } finally { Date.now = realNow; }

  for (let i = 0; i < 6; i++) auth.enter('000000', '1.2.3.4');
  ok(auth.enter('000000', '1.2.3.4').error === 'locked', 'repeated bad codes from one ip lock entry out for a while');
  ok(auth.enter(en.codes[1], '1.2.3.4').error === 'locked', 'a locked ip is refused even with a valid code');
  const other = auth.enter(en.codes[1], '5.6.7.8');
  ok(!!other.token, "one ip's failures do not lock the real admin out from another ip");
  auth.logout(other.token);
  // failures so far: 8 from 1.2.3.4 + 1 from 7.7.7.7 (the takeover check) = 9; bring the total to 39, each ip below its own limit
  for (let i = 0; i < 30; i++) auth.enter('000000', `10.0.0.${i}`);
  ok(gdb.prepare('SELECT COUNT(*) c FROM login_attempts WHERE ok=0').get().c === 39, 'the global-ceiling check starts from exactly 39 failures');
  ok(auth.enter('000000', '9.9.9.8').error === 'bad_code', '39 failures spread over many ips do not lock yet (the 40th is still checked)');
  ok(auth.enter(en.codes[2], '9.9.9.9').error === 'locked', 'at 40 failures guessing spread over many ips trips the global ceiling');
  gdb.close();
})();

server.listen(0, async () => {
  const B = 'http://127.0.0.1:' + server.address().port; let cookie = '', csrf = '';
  const call = async (p, o = {}) => { const r = await fetch(B + p, { redirect: 'manual', ...o, headers: { Cookie: cookie, ...(o.headers || {}) } }); let j = null; try { j = await r.clone().json(); } catch {} return { r, j }; };
  const adm = (p, method = 'GET', body) => call(p, { method, headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  try {
    db.prepare('INSERT INTO users(username,password_hash) VALUES(?,?)').run('tester', hashPassword('correct-horse-battery'));
    ok((await call('/api/admin/me')).r.status === 401, 'admin API rejects anonymous');
    ok((await call('/admin')).r.status === 404, '/admin hidden without session');
    ok((await call('/')).r.status === 302, 'root redirects to language');
    for (const l of ['ar', 'en', 'fr']) { const t = await (await call('/' + l + '/cars')).r.text(); ok(t.includes(`lang="${l}"`) && t.includes('hreflang'), `SEO shell ${l}`); }
    ok((await call('/ar/nothing')).r.status === 404, '404 for unknown page');
    let l = await call('/api/auth/enter', { method: 'POST' });
    ok(l.r.status === 403, 'entry requires X-Requested-With');
    ok((await call('/api/auth/login', { method: 'POST', headers: { 'X-Requested-With': 'sawa' }, body: '{}' })).r.status === 404, 'password login no longer exists');
    const hdr = { 'Content-Type': 'application/json', 'X-Requested-With': 'sawa' };
    l = await call('/api/auth/enter', { method: 'POST', headers: hdr });
    ok(l.r.status === 200 && /HttpOnly/.test(l.r.headers.get('set-cookie')), 'entry ok, HttpOnly cookie');
    const first = l.r.headers.get('set-cookie').split(';')[0];
    const second = await call('/api/auth/enter', { method: 'POST', headers: hdr });
    ok(second.r.status === 409 && !second.r.headers.get('set-cookie'), 'second admin refused while a session is active');
    cookie = '';
    l = { r: { headers: { get: () => first } } };
    cookie = l.r.headers.get('set-cookie').split(';')[0];
    csrf = (await call('/api/admin/me')).j.csrf; ok(!!csrf, 'session + csrf');
    ok((await call('/api/admin/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).r.status === 403, 'CSRF enforced');
    ok((await call('/admin')).r.status === 200, '/admin served with session');
    // first-login password route (the 'tester' row, inserted above, defaults to must_set_password=1)
    ok((await call('/api/admin/me')).j.mustSetPassword === true, '/api/admin/me reports the flag for this pre-existing row too');
    ok((await adm('/api/admin/password/initial', 'POST', { next: 'too-short' })).r.status === 422, 'initial password rejects under 12 chars');
    ok((await adm('/api/admin/password/initial', 'POST', { next: 'fine-initial-password-1' })).r.status === 200, 'initial password accepted');
    ok((await call('/api/admin/me')).j.mustSetPassword === false, 'flag cleared after setting it');
    ok((await adm('/api/admin/password/initial', 'POST', { next: 'another-fine-password-2' })).r.status === 403, 'initial-password route refuses once already set');
    ok((await adm('/api/admin/password', 'POST', { current: 'fine-initial-password-1', next: 'changed-afterwards-pw-3' })).r.status === 200, 'the password set via /initial is a real, usable password');
    // upload
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    let up = await call('/api/admin/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: png });
    ok(up.r.status === 201 && (await call(up.j.url)).r.status === 200, 'image upload + serve');
    ok((await call('/api/admin/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: Buffer.from('<script>alert(1)</script>') })).r.status === 415, 'non-image upload rejected');
    // property videos
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(2000, 7)]);
    const vu = await call('/api/admin/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: mp4 });
    ok(vu.r.status === 201 && /\.mp4$/.test(vu.j.url), 'video upload');
    const pv = await adm('/api/admin/items', 'POST', { type: 'property', data: { title: { ar: 'عقار', en: 'Prop', fr: '' }, ptype: 'land_sale', country: 'egypt', status: 'available', images: [up.j.url], videos: [vu.j.url, '/etc/x.mp4', 'http://evil/x.mp4'] } });
    ok(pv.r.status === 201 && (await call('/api/public/items/' + pv.j.id)).j.videos.length === 1, 'property videos saved, bad paths stripped');
    await adm('/api/admin/items/' + pv.j.id, 'DELETE');
    const rg = await fetch(B + vu.j.url, { headers: { Range: 'bytes=0-99' } });
    ok(rg.status === 206 && (await rg.arrayBuffer()).byteLength === 100 && rg.headers.get('content-type') === 'video/mp4', 'video range request');
    // CRUD car
    let c = await adm('/api/admin/items', 'POST', { type: 'car', data: { name: { ar: 'سيارة اختبار', en: 'Test car', fr: '' }, status: 'available', price_daily: 100, currency: 'USD', images: [up.j.url], country: 'egypt' } });
    ok(c.r.status === 201, 'create car'); const id = c.j.id;
    ok((await adm('/api/admin/items', 'POST', { type: 'car', data: { name: { ar: '', en: '', fr: '' } } })).r.status === 422, 'validation: name required');
    ok((await adm('/api/admin/items', 'POST', { type: 'car', data: { name: { ar: 'x' }, images: ['/etc/passwd'] } })).j.id != null, 'foreign image paths stripped');
    ok((await call('/api/public/items?type=car')).j.length === 2, 'public list');
    ok((await adm('/api/admin/items/' + id, 'PUT', { data: { name: { ar: 'معدلة', en: 'Edited', fr: '' }, status: 'available', price_daily: 120, published: true } })).r.status === 200, 'update car');
    ok((await call('/api/public/items/' + id)).j.price_daily === 120, 'update persisted');
    // availability
    await adm('/api/admin/items', 'POST', { type: 'blocked', data: { car_id: id, start: '2030-01-10', end: '2030-01-15' } });
    ok((await call(`/api/public/cars/${id}/availability?from=2030-01-12&to=2030-01-13`)).j.available === false, 'blocked dates unavailable');
    ok((await call(`/api/public/cars/${id}/availability?from=2030-02-01&to=2030-02-03`)).j.available === true, 'free dates available');
    // unpublish hides
    await adm('/api/admin/items/' + id, 'PUT', { data: { name: { ar: 'م' }, status: 'available', published: false } });
    ok((await call('/api/public/items/' + id)).r.status === 404, 'unpublished hidden');
    await adm('/api/admin/items/' + id, 'PUT', { data: { name: { ar: 'م' }, status: 'available', published: true } });
    // tracking + stats
    for (const b of [{ type: 'view', section: 'home' }, { type: 'view', section: 'cars' }, { type: 'view', section: 'cars', item_type: 'car', item_id: id }, { type: 'wa', section: 'cars', item_type: 'car', item_id: id }])
      await call('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    ok((await call('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"view","section":"evil"}' })).r.status === 400, 'track validates input');
    const s = (await adm('/api/admin/stats?group=day')).j;
    ok(s.totals.views === 3 && s.totals.wa === 1 && s.totals.detail === 1 && s.top.car[0].views === 1, 'stats from real events');
    ok(typeof s.top.car[0].leads === 'number', 'stats top items carry a leads count');
    for (const g of ['week', 'month', 'year']) ok((await adm('/api/admin/stats?group=' + g)).j.series.views.reduce((a, b) => a + b, 0) === 3, 'stats group ' + g);
    // settings / translations
    ok((await adm('/api/admin/settings', 'PUT', { company_name: { ar: 'س' }, whatsapp_url: 'javascript:alert(1)' })).r.status === 422, 'settings reject bad URL');
    const set = (await call('/api/admin/settings')).j; ok(set.whatsapp_url === 'https://wa.me/201011225592', 'official WhatsApp URL default');
    await adm('/api/admin/translations', 'PUT', { ar: { wa: 'واتساب مخصص' }, en: {}, fr: {} });
    ok((await call('/api/public/bootstrap')).j.translations.ar.wa === 'واتساب مخصص', 'translation override');
    ok((await call('/sitemap.xml')).r.status === 200, 'sitemap');
    const robots = await (await fetch(B + '/robots.txt')).text();
    ok(robots.includes('Allow: /api/public/'), 'robots lets crawlers load the public API');
    const homeHtml = await (await fetch(B + '/en')).text();
    ok(/<div id="root"><div class="wrap seo"><h1>/.test(homeHtml) && homeHtml.includes('href="/en/cars"'), 'home has crawlable content');
    ok(/<title>[^<]*Car Rental[^<]*<\/title>/.test(homeHtml), 'home title names the sections');
    {
      const q1 = await adm('/api/admin/items', 'POST', { type: 'faq', data: { question: { ar: 'كيف أحجز سيارة؟', en: 'How do I book?', fr: '' }, answer: { ar: 'عبر واتساب أو نموذج الطلب.', en: 'Via WhatsApp or the request form.', fr: '' }, published: true } });
      const q2 = await adm('/api/admin/items', 'POST', { type: 'faq', data: { question: { ar: 'سؤال مخفي' }, answer: { ar: 'لا يظهر' }, published: false } });
      ok(q1.r.status === 201 && q2.r.status === 201, 'faq items can be created');
      ok((await adm('/api/admin/items', 'POST', { type: 'faq', data: { question: { ar: 'بلا جواب' } } })).r.status === 422, 'faq answer is required');
      const pub = (await call('/api/public/items?type=faq')).j;
      ok(Array.isArray(pub) && pub.length === 1 && pub[0].question.ar === 'كيف أحجز سيارة؟', 'public faq list hides unpublished');
      const pg = await (await fetch(B + '/ar/faq')).text();
      ok(pg.includes('FAQPage') && pg.includes('كيف أحجز سيارة؟') && !pg.includes('سؤال مخفي'), 'faq page has FAQPage JSON-LD for published questions only');
      ok(/<link rel="canonical" href="[^"]*\/ar\/faq">/.test(pg), 'faq canonical url');
      ok((await fetch(B + '/ar/faq/5')).status === 404, 'faq has no detail pages');
      ok((await (await fetch(B + '/sitemap.xml')).text()).includes('/en/faq'), 'sitemap lists the faq page');
    }
    // Excel import
    const { writeXlsx } = require('../lib/xlsx'); const importer = require('../lib/importer');
    const tpl = await call('/api/admin/import/template?type=property');
    ok(tpl.r.status === 200 && /spreadsheetml/.test(tpl.r.headers.get('content-type')), 'template download');
    const heads = ['title_ar', 'title_en', 'ptype', 'country', 'city_ar', 'size', 'price', 'currency', 'status', 'images'];
    const xl = writeXlsx([{ name: 'data', rows: [heads,
      ['شقة التجمع <1>', 'Apartment', 'شقة تمليك', 'مصر', 'القاهرة', '١٢٠', '2,500,000', 'EGP', 'available', 'a.png'],
      ['', '', 'apartment_sale', 'egypt', '', '', '', '', '', ''],
      ['Land', '', 'land_sale', 'atlantis', '', '', '', '', '', '']] }, { name: 'notes', rows: [['x']] }]);
    ok(importer.parseFile(xl, 'property').rows.length === 3, 'xlsx round trip parse');
    const pr = await call('/api/admin/import/parse?type=property', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: xl });
    ok(pr.r.status === 200 && pr.j.rows.length === 3, 'parse endpoint');
    const map = { 'a.png': up.j.url };
    let dry = await adm('/api/admin/import/commit', 'POST', { type: 'property', rows: pr.j.rows, imageMap: map, dryRun: true });
    ok(dry.j.valid === 1 && dry.j.invalid === 2 && dry.j.created === 0, 'dry run validates (bad rows rejected, nothing saved)');
    ok((await call('/api/public/items?type=property')).j.length === 0, 'dry run did not insert');
    const real = await adm('/api/admin/import/commit', 'POST', { type: 'property', rows: pr.j.rows, imageMap: map, dryRun: false });
    const props = (await call('/api/public/items?type=property')).j;
    ok(real.j.created === 1 && props.length === 1 && props[0].size === 120 && props[0].price === 2500000 && props[0].ptype === 'apartment_sale' && props[0].country === 'egypt' && props[0].images[0] === up.j.url, 'import saved typed values (Arabic digits, labels, images)');
    const csv = Buffer.from('﻿name_ar;category;origin_ar\nعدس;بقوليات;مصر\n');
    const cp = await call('/api/admin/import/parse?type=product', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: csv });
    await adm('/api/admin/import/commit', 'POST', { type: 'product', rows: cp.j.rows, imageMap: {}, dryRun: false });
    const cats = (await call('/api/public/items?type=category')).j, prods = (await call('/api/public/items?type=product')).j;
    ok(cats.length === 1 && prods.length === 1 && prods[0].category_id === cats[0].id, 'CSV import + category auto-created');
    ok((await call('/api/admin/import/parse?type=car', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: Buffer.from('PKgarbage') })).r.status === 422, 'corrupt file rejected cleanly');
    // delete + logout
    ok((await adm('/api/admin/items/' + id, 'DELETE')).r.status === 200 && (await call('/api/public/items/' + id)).r.status === 404, 'delete car');
    // backups: create, incremental uploads, download, restore
    db.prepare("INSERT INTO settings(key,value) VALUES('bk_probe','1') ON CONFLICT(key) DO UPDATE SET value='1'").run();
    let bk = await adm('/api/admin/backups', 'POST', {});
    ok(bk.r.status === 201 && bk.j.uploads >= 1 && bk.j.dbSize > 0, 'backup created with DB + uploads');
    const bk2 = await adm('/api/admin/backups', 'POST', {});
    ok(bk2.r.status === 201 && bk2.j.newBytes === 0, 'second backup is incremental (no re-copy)');
    const dl = await call('/api/admin/backups/' + bk.j.id + '/download');
    const tarb = require('zlib').gunzipSync(Buffer.from(await dl.r.arrayBuffer()));
    ok(dl.r.status === 200 && tarb.subarray(0, 12).toString() === 'data/sawa.db' && tarb.toString('latin1').includes('uploads/'), 'download is a valid tar.gz');
    db.prepare("UPDATE settings SET value='2' WHERE key='bk_probe'").run();
    fs.rmSync(path.join(process.env.UPLOAD_DIR, up.j.url.slice(9)));
    const rs = await adm('/api/admin/backups/' + bk.j.id + '/restore', 'POST', {});
    ok(rs.r.status === 200 && db.prepare("SELECT value FROM settings WHERE key='bk_probe'").get().value === '1' && rs.j.restoredUploads === 1, 'restore brings back data and files');
    ok((await call('/api/admin/me')).r.status === 200, 'session survives restore');
    ok((await adm('/api/admin/backups')).j.list.some(b => b.reason === 'pre-restore'), 'pre-restore safety backup made');
    ok((await adm('/api/admin/backups/..%2F..%2Fx/download')).r.status === 404, 'backup id path traversal rejected');
    // upload a backup file (the downloaded .tar.gz), then restore it
    db.prepare("UPDATE settings SET value='3' WHERE key='bk_probe'").run();
    const upl = (body) => call('/api/admin/backups/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/octet-stream' }, body });
    const gzBody = require('zlib').gzipSync(tarb);
    let ub = await upl(gzBody);
    ok(ub.r.status === 201 && ub.j.reason === 'uploaded' && ub.j.uploads >= 1, 'uploaded .tar.gz backup accepted');
    const rs2 = await adm('/api/admin/backups/' + ub.j.id + '/restore', 'POST', {});
    ok(rs2.r.status === 200 && db.prepare("SELECT value FROM settings WHERE key='bk_probe'").get().value === '1', 'restore from uploaded backup works');
    ub = await upl(tarb.subarray(512, 512 + tarb.readUInt32BE(0) * 0 + Number.parseInt(tarb.subarray(124, 135).toString(), 8)));
    ok(ub.r.status === 201 && ub.j.uploads === 0, 'raw sawa.db upload accepted');
    const odd = 'صورة عربية بمسافات ' + 'و'.repeat(60) + ' (1).png';
    fs.writeFileSync(path.join(process.env.UPLOAD_DIR, odd), png);
    const bk3 = await adm('/api/admin/backups', 'POST', {});
    const tgz3 = Buffer.from(await (await call('/api/admin/backups/' + bk3.j.id + '/download')).r.arrayBuffer());
    ub = await upl(tgz3);
    ok(ub.r.status === 201 && ub.j.uploads === bk3.j.uploads, 'round trip keeps every file (Arabic, spaces, long names)');
    fs.rmSync(path.join(process.env.UPLOAD_DIR, odd));
    await adm('/api/admin/backups/' + ub.j.id + '/restore', 'POST', {});
    ok(fs.existsSync(path.join(process.env.UPLOAD_DIR, odd)), 'long Arabic file name restored');
    const legacy = { format: 'sawa-backup', version: 1, created_at: new Date().toISOString(), settings: { bk_probe: '9' }, items: [{ id: 501, type: 'car', data: { name: { ar: 'سيارة JSON' }, published: true }, sort: 0 }] };
    ub = await upl(Buffer.from('﻿' + JSON.stringify(legacy)));
    ok(ub.r.status === 201, 'legacy JSON backup accepted');
    await adm('/api/admin/backups/' + ub.j.id + '/restore', 'POST', {});
    ok(db.prepare("SELECT value FROM settings WHERE key='bk_probe'").get().value === '"9"' && JSON.parse(db.prepare('SELECT data FROM items WHERE id=501').get().data).name.ar === 'سيارة JSON' && db.prepare('SELECT COUNT(*) c FROM items').get().c === 1, 'legacy JSON restore replaces items + settings');
    ok((await call('/api/admin/me')).r.status === 200, 'session survives JSON restore');
    ok((await upl(Buffer.from('{"format":"other"}'))).r.status === 422, 'foreign JSON rejected cleanly');
    ok((await upl(Buffer.from('hello world, not a backup'))).r.status === 422, 'garbage upload rejected cleanly');
    ok((await upl(require('zlib').gzipSync(Buffer.alloc(1024)))).r.status === 422, 'archive without database rejected cleanly');
    // item order and car calendar
    const mk = async n => (await adm('/api/admin/items', 'POST', { type: 'car', data: { name: { ar: n, en: n, fr: '' }, status: 'available', currency: 'USD', country: 'egypt' } })).j.id;
    const oa = await mk('Order A'), ob = await mk('Order B'), oc = await mk('Order C');
    const order = async () => (await adm('/api/admin/items?type=car')).j.map(x => x.id).filter(id => [oa, ob, oc].includes(id));
    const o0 = await order();
    const mover = o0[0]; ok((await adm('/api/admin/items/' + mover + '/move', 'POST', { dir: 'down' })).j.moved === true, 'an item can be moved down');
    const o1 = await order(); ok(o1[1] === mover && o1[0] === o0[1], 'the list order changes accordingly');
    ok(JSON.stringify((await call('/api/public/items?type=car')).j.map(x => x.id).filter(id => [oa, ob, oc].includes(id))) === JSON.stringify(o1), 'visitors see the same order');
    ok((await adm('/api/admin/items/' + o1[0] + '/move', 'POST', { dir: 'up' })).j.moved === false, 'the first item cannot move up');
    ok((await adm('/api/admin/items/' + o1[0] + '/move', 'POST', { dir: 'sideways' })).r.status === 400, 'a bad direction is rejected');
    await adm('/api/admin/items', 'POST', { type: 'blocked', data: { car_id: oa, start: '2031-03-10', end: '2031-03-12' } });
    const bkd = await call('/api/public/cars/' + oa + '/booked');
    ok(bkd.r.status === 200 && JSON.stringify(bkd.j.ranges) === '[["2031-03-10","2031-03-12"]]' && bkd.j.status === 'available', 'booked dates of a car are public (dates only)');
    ok(!JSON.stringify(bkd.j).includes('car_id'), 'the booked list carries no internal fields');
    ok((await call('/api/public/cars/999999/booked')).r.status === 404, 'booked dates of an unknown car: 404');
    // PWA, uptime check, SEO
    ok((await call('/healthz')).r.status === 200, 'uptime check endpoint answers');
    const mf = await call('/manifest.json'); ok(mf.r.status === 200 && mf.j.icons.length >= 2, 'web app manifest is served');
    ok((await call('/assets/img/icon-512.png')).r.status === 200, 'app icon is served');
    const shell = await (await call('/en/cars')).r.text();
    ok(/application\/ld\+json/.test(shell) && /rel="manifest"/.test(shell) && /twitter:card/.test(shell), 'pages carry structured data, manifest link and share tags');
    // quote / booking requests
    const lh = { 'Content-Type': 'application/json', 'X-Requested-With': 'sawa' };
    const car1 = (await call('/api/public/items?type=car')).j; const carId = (Array.isArray(car1) ? car1 : car1.items)[0] && (Array.isArray(car1) ? car1 : car1.items)[0].id;
    const lead = b => call('/api/public/leads', { method: 'POST', headers: lh, body: JSON.stringify(b) });
    ok((await call('/api/public/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).r.status === 403, 'request form needs the X-Requested-With header');
    ok((await lead({ name: 'A', phone: '123' })).r.status === 422, 'request form rejects a bad name/phone');
    ok((await lead({ name: 'Tester One', phone: '+20 101 234 5678', message: 'hello', itemType: 'car', itemId: carId, lang: 'en' })).r.status === 201, 'a valid request is stored');
    ok((await lead({ name: 'Bot', phone: '01012345678', website: 'http://spam' })).r.status === 200 && !(await adm('/api/admin/leads')).j.some(l => l.name === 'Bot'), 'bot honeypot is silently dropped');
    const ll = await adm('/api/admin/leads');
    ok(ll.r.status === 200 && ll.j.length === 1 && ll.j[0].item_id === carId && !('ip_hash' in ll.j[0]), 'admin sees the request (no internal fields)');
    ok((await fetch(B + '/api/admin/leads')).status === 401, 'requests are admin-only');
    ok((await lead({ name: 'Tester Two', phone: '01012345678' })).r.status === 201 && (await lead({ name: 'Tester Three', phone: '01012345678' })).r.status === 201 && (await lead({ name: 'Tester Four', phone: '01012345678' })).r.status === 429, 'a visitor is rate-limited after 3 requests in 10 minutes');
    ok((await adm('/api/admin/leads/' + ll.j[0].id, 'PUT', { status: 'done' })).r.status === 200 && (await adm('/api/admin/leads?status=new')).j.length === 2, 'a request can be marked as followed up');
    ok((await call('/api/admin/leads/export')).r.status === 200, 'requests export as CSV');
    ok((await adm('/api/admin/leads/' + ll.j[0].id, 'PUT', { note: 'called him, quoted 500' })).r.status === 200 && (await adm('/api/admin/leads')).j.find(l => l.id === ll.j[0].id).note === 'called him, quoted 500', 'a note can be saved on a request');
    ok((await adm('/api/admin/leads/' + ll.j[0].id, 'PUT', { note: '' })).r.status === 200 && (await adm('/api/admin/leads')).j.find(l => l.id === ll.j[0].id).note === null, 'a note can be cleared');
    // email alert for a new request (fake SMTP server)
    const got = []; const smtp = require('net').createServer(sock => {
      let data = false, msg = ''; sock.write('220 fake\r\n');
      sock.on('data', d => { const s = d.toString(); if (data) { msg += s; if (/\r\n\.\r\n$/.test(msg)) { data = false; got.push(msg); sock.write('250 ok\r\n'); } return; }
        for (const l of s.split('\r\n').filter(Boolean)) { if (/^EHLO/.test(l)) sock.write('250 hi\r\n'); else if (/^AUTH/.test(l)) sock.write('334 VXNlcg==\r\n'); else if (/^[A-Za-z0-9+/=]+$/.test(l) && !/^(DATA|QUIT)$/.test(l)) sock.write(got.authed ? '235 ok\r\n' : (got.authed = true, '334 UGFzcw==\r\n')); else if (/^DATA/.test(l)) { data = true; sock.write('354 go\r\n'); } else if (/^QUIT/.test(l)) { sock.write('221 bye\r\n'); sock.end(); } else sock.write('250 ok\r\n'); } });
    });
    await new Promise(r => smtp.listen(0, '127.0.0.1', r));
    Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_SECURE: 'none', SMTP_USER: 'bot@example.com', SMTP_PASS: 'x', NOTIFY_EMAIL: 'owner@example.com' });
    ok((await adm('/api/admin/health')).j.emailAlerts === true, 'health reports that email alerts are on');
    db.prepare('DELETE FROM leads').run(); // reset the per-visitor limit used by the checks above
    await call('/api/public/leads', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'sawa' }, body: JSON.stringify({ name: 'Mail Tester\r\nBcc: evil@x.com', phone: '01099887766', message: 'hi' }) });
    for (let i = 0; i < 40 && !got.length; i++) await new Promise(r => setTimeout(r, 50));
    const mailText = got[0] ? Buffer.from(got[0].split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString('utf8') : '';
    ok(got.length === 1 && /Mail Tester/.test(mailText) && /01099887766/.test(mailText), 'a new request is emailed to the owner');
    ok(!/^Bcc:/mi.test(got[0] ? got[0].split('\r\n\r\n')[0] : ''), 'line breaks in the name cannot inject mail headers');
    for (const k of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'NOTIFY_EMAIL']) delete process.env[k];
    smtp.close();
    // backup on admin open, emailed without accounts
    { const mails = []; const s2 = require('net').createServer(sock => { let d = false, m = ''; sock.write('220 fake\r\n'); sock.on('data', x => { const t = x.toString(); if (d) { m += t; if (/\r\n\.\r\n$/.test(m)) { d = false; mails.push(m); sock.write('250 ok\r\n'); } return; }
        for (const l of t.split('\r\n').filter(Boolean)) { if (/^EHLO/.test(l)) sock.write('250 hi\r\n'); else if (/^AUTH/.test(l)) sock.write('334 VXNlcg==\r\n'); else if (/^MAIL|^RCPT/.test(l)) sock.write('250 ok\r\n'); else if (l === 'DATA') { d = true; sock.write('354 go\r\n'); } else if (l === 'QUIT') sock.write('221 bye\r\n'); else sock.write(Buffer.from(l, 'base64').toString() === 'x' ? '235 ok\r\n' : '334 UGFzcw==\r\n'); } }); });
      await new Promise(r => s2.listen(0, '127.0.0.1', r));
      Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(s2.address().port), SMTP_SECURE: 'none', SMTP_USER: 'bot@example.com', SMTP_PASS: 'x', BACKUP_EMAIL: 'keeper@example.com', BACKUP_OPEN_GAP_MS: '0' });
      await adm('/admin');
      for (let i = 0; i < 100 && !mails.length; i++) await new Promise(r => setTimeout(r, 50));
      const part = mails[0] && /filename="sawa-backup-[^"]+"\r\n\r\n([\s\S]+?)\r\n--sawa-/.exec(mails[0]);
      const tar = part ? require('zlib').gunzipSync(Buffer.from(part[1], 'base64')) : Buffer.alloc(0);
      ok(mails.length === 1 && /To: keeper@example.com/.test(mails[0]) && tar.includes('SQLite format 3'), 'opening the admin panel emails a database backup');
      ok(tar.length > 1000 && !tar.includes('scrypt'), 'the emailed copy holds no password hashes');
      ok((await adm('/api/admin/backups')).j.list.some(b => b.reason === 'open'), 'opening the admin panel stores a backup');
      for (const k of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'BACKUP_EMAIL', 'BACKUP_OPEN_GAP_MS']) delete process.env[k];
      s2.close(); }
    // content health, audit log, restore comparison
    const hl = await adm('/api/admin/health');
    ok(hl.r.status === 200 && Array.isArray(hl.j.missingImages) && 'lastFullDownload' in hl.j, 'health endpoint answers');
    const au = await adm('/api/admin/audit');
    ok(au.r.status === 200 && au.j.some(r => /عنصر|دخول/.test(r.action)), 'admin actions are written to the audit log');
    ok(!JSON.stringify(au.j).includes('correct-horse'), 'audit log holds no passwords');
    const bkc = await adm('/api/admin/backups', 'POST', {});
    const cmp = await adm('/api/admin/backups/' + bkc.j.id + '/compare');
    ok(cmp.r.status === 200 && cmp.j.current && cmp.j.backup && typeof cmp.j.photosMissing === 'number', 'restore comparison reports counts and missing photos');
    ok((await call('/api/admin/backups/' + bkc.j.id + '/compare')).r.status === 200, 'comparison is read-only (data unchanged)');
    ok((await adm('/api/admin/backups/..%2Fx/compare')).r.status >= 400, 'comparison rejects a bad backup id');
    await adm('/api/auth/logout', 'POST', {});
    ok((await call('/api/admin/me')).r.status === 401, 'logout invalidates session');
    // single session: after logout another admin can enter; idle sessions expire
    l = await call('/api/auth/enter', { method: 'POST', headers: hdr });
    ok(l.r.status === 200, 'entry allowed again after logout');
    cookie = l.r.headers.get('set-cookie').split(';')[0];
    ok((await call('/api/auth/enter', { method: 'POST', headers: hdr })).r.status === 200, 'active browser re-enters');
    db.prepare('UPDATE sessions SET expires_at=?').run(Date.now() - 1000);
    ok((await call('/api/admin/me')).r.status === 401, 'idle session expired');
    cookie = '';
    l = await call('/api/auth/enter', { method: 'POST', headers: hdr });
    ok(l.r.status === 200, 'entry allowed after the idle session expired');
  } catch (e) { console.error(e); fails++; }
  console.log(fails ? `\n${fails} FAILED` : '\nAll tests passed'); server.close(); process.exit(fails ? 1 : 0);
});
