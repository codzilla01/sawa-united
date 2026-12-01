'use strict';
// End-to-end smoke test against a temporary database. Run: npm test
const os = require('os'), fs = require('fs'), path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-'));
process.env.DB_PATH = path.join(tmp, 't.db'); process.env.UPLOAD_DIR = path.join(tmp, 'up'); process.env.TRUST_PROXY = 'false'; process.env.SAWA_NO_LISTEN = '1';
const { server, db } = require('../server');
const { hashPassword } = require('../lib/auth');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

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
    let l = await call('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'tester', password: 'x' }) });
    ok(l.r.status === 403, 'login requires X-Requested-With');
    const hdr = { 'Content-Type': 'application/json', 'X-Requested-With': 'sawa' };
    l = await call('/api/auth/login', { method: 'POST', headers: hdr, body: JSON.stringify({ username: 'tester', password: 'wrong' }) });
    ok(l.r.status === 401, 'wrong password rejected');
    l = await call('/api/auth/login', { method: 'POST', headers: hdr, body: JSON.stringify({ username: 'tester', password: 'correct-horse-battery' }) });
    ok(l.r.status === 200 && /HttpOnly/.test(l.r.headers.get('set-cookie')), 'login ok, HttpOnly cookie');
    cookie = l.r.headers.get('set-cookie').split(';')[0];
    csrf = (await call('/api/admin/me')).j.csrf; ok(!!csrf, 'session + csrf');
    ok((await call('/api/admin/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).r.status === 403, 'CSRF enforced');
    ok((await call('/admin')).r.status === 200, '/admin served with session');
    // upload
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    let up = await call('/api/admin/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: png });
    ok(up.r.status === 201 && (await call(up.j.url)).r.status === 200, 'image upload + serve');
    ok((await call('/api/admin/upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: Buffer.from('<script>alert(1)</script>') })).r.status === 415, 'non-image upload rejected');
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
    for (const g of ['week', 'month', 'year']) ok((await adm('/api/admin/stats?group=' + g)).j.series.views.reduce((a, b) => a + b, 0) === 3, 'stats group ' + g);
    // settings / translations
    ok((await adm('/api/admin/settings', 'PUT', { company_name: { ar: 'س' }, whatsapp_url: 'javascript:alert(1)' })).r.status === 422, 'settings reject bad URL');
    const set = (await call('/api/admin/settings')).j; ok(set.whatsapp_url === 'https://wa.me/201011225592', 'official WhatsApp URL default');
    await adm('/api/admin/translations', 'PUT', { ar: { wa: 'واتساب مخصص' }, en: {}, fr: {} });
    ok((await call('/api/public/bootstrap')).j.translations.ar.wa === 'واتساب مخصص', 'translation override');
    ok((await call('/sitemap.xml')).r.status === 200, 'sitemap');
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
    await adm('/api/auth/logout', 'POST', {});
    ok((await call('/api/admin/me')).r.status === 401, 'logout invalidates session');
    // two-factor authentication (TOTP)
    {
      const totp = require('../lib/totp');
      ok(totp.hotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1) === '287082', 'TOTP matches RFC 6238 test vector (counter 1)');
      l = await call('/api/auth/login', { method: 'POST', headers: hdr, body: JSON.stringify({ username: 'tester', password: 'correct-horse-battery' }) });
      cookie = l.r.headers.get('set-cookie').split(';')[0]; csrf = (await call('/api/admin/me')).j.csrf;
      ok((await adm('/api/admin/2fa/setup', 'POST', { password: 'wrong' })).r.status === 403, '2FA setup needs the password');
      const su = (await adm('/api/admin/2fa/setup', 'POST', { password: 'correct-horse-battery' })).j;
      ok(!!su.secret && su.uri.startsWith('otpauth://totp/'), '2FA setup returns secret + otpauth uri');
      ok((await adm('/api/admin/2fa/enable', 'POST', { code: '000000' })).r.status === 422, '2FA enable rejects a wrong code');
      const en = await adm('/api/admin/2fa/enable', 'POST', { code: totp.hotp(su.secret, Math.floor(Date.now() / 30000)) });
      ok(en.r.status === 200 && en.j.codes.length === 8, '2FA enabled, recovery codes issued');
      await adm('/api/auth/logout', 'POST', {}); cookie = '';
      const lg = body => call('/api/auth/login', { method: 'POST', headers: hdr, body: JSON.stringify({ username: 'tester', password: 'correct-horse-battery', ...body }) });
      l = await lg({}); ok(l.r.status === 200 && l.j.need2fa === true && !l.r.headers.get('set-cookie'), 'password alone does not log in when 2FA is on');
      ok((await lg({ code: '123456' })).r.status === 401, 'wrong 2FA code rejected');
      // the code used to enable is a replay: must be refused; use the next step's code instead
      ok((await lg({ code: totp.hotp(su.secret, Math.floor(Date.now() / 30000)) })).r.status === 401, 'used TOTP code cannot be replayed');
      l = await lg({ code: totp.hotp(su.secret, Math.floor(Date.now() / 30000) + 1) });
      ok(l.r.status === 200 && /HttpOnly/.test(l.r.headers.get('set-cookie')), 'login with valid TOTP code');
      await call('/api/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': (await call('/api/admin/me', { headers: { Cookie: l.r.headers.get('set-cookie').split(';')[0] } })).j.csrf, Cookie: l.r.headers.get('set-cookie').split(';')[0] } });
      l = await lg({ code: en.j.codes[0] }); ok(l.r.status === 200, 'login with a recovery code');
      ok((await lg({ code: en.j.codes[0] })).r.status === 401, 'recovery code is single-use');
      cookie = l.r.headers.get('set-cookie').split(';')[0]; csrf = (await call('/api/admin/me')).j.csrf;
      ok((await adm('/api/admin/2fa/disable', 'POST', { password: 'correct-horse-battery', code: '111111' })).r.status === 403, '2FA disable needs a valid code');
      ok((await adm('/api/admin/2fa/disable', 'POST', { password: 'correct-horse-battery', code: en.j.codes[1] })).r.status === 200, '2FA disabled with password + recovery code');
      await adm('/api/auth/logout', 'POST', {}); cookie = '';
      l = await lg({}); ok(l.r.status === 200 && l.j.need2fa == null, 'login without 2FA works again');
      cookie = l.r.headers.get('set-cookie').split(';')[0]; csrf = (await call('/api/admin/me')).j.csrf; await adm('/api/auth/logout', 'POST', {}); cookie = '';
    }
    // brute-force lock
    let last; for (let i = 0; i < 9; i++) last = await call('/api/auth/login', { method: 'POST', headers: hdr, body: JSON.stringify({ username: 'tester', password: 'bad' + i }) });
    ok(last.r.status === 429, 'login rate limiting');
  } catch (e) { console.error(e); fails++; }
  console.log(fails ? `\n${fails} FAILED` : '\nAll tests passed'); server.close(); process.exit(fails ? 1 : 0);
});
