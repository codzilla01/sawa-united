'use strict';
// Fast backups with no dependencies.
// - Database: online, consistent snapshot with SQLite `VACUUM INTO` (does not stop the site).
// - Uploads: incremental. Uploaded files never change (random names), so each file is stored once in
//   backups/store/ (hard link when possible: no copy at all) and every backup only lists the names it needs.
// - Download: streamed .tar.gz (fast gzip level; media is already compressed), never built in memory.
// - Restore: content tables only (users/sessions untouched, so you cannot lock yourself out).
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const zlib = require('zlib');
const { DatabaseSync } = require('node:sqlite');

const CONTENT_TABLES = ['items', 'settings', 'translations', 'events'];
const ID_RE = /^\d{8}-\d{6}(-\d+)?$/;

function createBackups(db, { dir, uploadDir, keep = 14, intervalHours = 24 }) {
  const storeDir = path.join(dir, 'store');
  fs.mkdirSync(storeDir, { recursive: true });
  let busy = null;

  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  const bdir = id => { if (!ID_RE.test(String(id))) throw Object.assign(new Error('bad id'), { status: 400 }); return path.join(dir, id); };
  const readManifest = id => { try { return JSON.parse(fs.readFileSync(path.join(bdir(id), 'manifest.json'), 'utf8')); } catch { return null; } };

  async function storeFile(name) {
    const src = path.join(uploadDir, name), dst = path.join(storeDir, name);
    const st = await fsp.stat(src);
    try { const d = await fsp.stat(dst); if (d.size === st.size) return { size: st.size, added: 0 }; } catch {}
    try { await fsp.link(src, dst); } catch { await fsp.copyFile(src, dst); }
    return { size: st.size, added: st.size };
  }

  async function create(reason = 'manual') {
    if (busy) return busy;
    busy = (async () => {
      const t0 = Date.now();
      let id = stamp(), n = 1; while (fs.existsSync(path.join(dir, id))) id = `${stamp()}-${n++}`;
      const tmp = path.join(dir, '.tmp-' + id); await fsp.rm(tmp, { recursive: true, force: true }); await fsp.mkdir(tmp);
      try {
        db.exec(`VACUUM INTO '${path.join(tmp, 'sawa.db').replace(/'/g, "''")}'`);
        const names = (await fsp.readdir(uploadDir, { withFileTypes: true })).filter(e => e.isFile() && !e.name.startsWith('.')).map(e => e.name);
        const files = []; let total = 0, added = 0;
        for (let i = 0; i < names.length; i += 16) { // parallel, bounded
          const res = await Promise.all(names.slice(i, i + 16).map(async name => { try { return { name, ...(await storeFile(name)) }; } catch { return null; } }));
          for (const r of res) if (r) { files.push([r.name, r.size]); total += r.size; added += r.added; }
        }
        const dbSize = (await fsp.stat(path.join(tmp, 'sawa.db'))).size;
        const manifest = { id, reason, created: new Date().toISOString(), dbSize, uploads: files.length, uploadsSize: total, newBytes: added, ms: 0, files };
        manifest.ms = Date.now() - t0;
        await fsp.writeFile(path.join(tmp, 'manifest.json'), JSON.stringify(manifest));
        await fsp.rename(tmp, path.join(dir, id));
        await prune();
        const { files: _, ...info } = manifest; return info;
      } catch (e) { await fsp.rm(tmp, { recursive: true, force: true }); throw e; }
    })().finally(() => { busy = null; });
    return busy;
  }

  function list() {
    return fs.readdirSync(dir).filter(n => ID_RE.test(n)).sort().reverse().map(id => { const m = readManifest(id); if (!m) return null; const { files, ...info } = m; return info; }).filter(Boolean);
  }

  // What a restore would change: counts per type now vs in the backup, photos the backup points to that no longer
  // exist, and whether the address/phone/logo settings differ. Read-only; used to show a confirmation screen.
  function compare(id) {
    const m = readManifest(id); if (!m) throw Object.assign(new Error('not found'), { status: 404 });
    const snap = new DatabaseSync(path.join(bdir(id), 'sawa.db'), { readOnly: true });
    try {
      const counts = d => Object.fromEntries(d.prepare('SELECT type,COUNT(*) n FROM items GROUP BY type').all().map(r => [r.type, r.n]));
      const have = new Set(m.files.map(f => f[0]));
      const exists = n => have.has(n) || fs.existsSync(path.join(uploadDir, n));
      let refs = 0, missing = 0; const missingFiles = new Set();
      const scan = s => { for (const f of String(s).match(/\/uploads\/(?:w640\/)?[a-zA-Z0-9]+\.[a-z0-9]+/g) || []) { const n = f.replace(/^\/uploads\/(w640\/)?/, ''); refs++; if (!exists(n)) { missing++; missingFiles.add(n); } } };
      for (const r of snap.prepare('SELECT data FROM items').all()) scan(r.data);
      for (const r of snap.prepare('SELECT value FROM settings').all()) scan(r.value);
      const sget = (d, k) => { const r = d.prepare('SELECT value FROM settings WHERE key=?').get(k); return r ? r.value : null; };
      const changed = ['logo', 'phone', 'phone2', 'email', 'hq', 'whatsapp_url'].filter(k => sget(db, k) !== sget(snap, k));
      return { created: m.created, reason: m.reason, current: counts(db), backup: counts(snap), photoRefs: refs, photosMissing: missing, missingSample: [...missingFiles].slice(0, 5), settingsChanged: changed };
    } finally { snap.close(); }
  }

  async function remove(id) { await fsp.rm(bdir(id), { recursive: true, force: true }); await gcStore(); }

  async function prune() {
    const ids = fs.readdirSync(dir).filter(n => ID_RE.test(n)).sort();
    const auto = ids.filter(id => (readManifest(id) || {}).reason === 'auto');
    const opened = ids.filter(id => (readManifest(id) || {}).reason === 'open'); // taken on each admin visit: own limit, never pushes out the daily ones
    for (const id of [...auto.slice(0, Math.max(0, auto.length - keep)), ...opened.slice(0, Math.max(0, opened.length - 10))]) await fsp.rm(path.join(dir, id), { recursive: true, force: true });
    await gcStore();
  }
  async function gcStore() { // drop stored uploads no backup references
    const used = new Set();
    for (const id of fs.readdirSync(dir).filter(n => ID_RE.test(n))) for (const [n] of (readManifest(id) || {}).files || []) used.add(n);
    for (const n of await fsp.readdir(storeDir)) if (!used.has(n)) await fsp.rm(path.join(storeDir, n), { force: true });
  }

  // Streams a tar.gz of the backup to `out` (an http response or file stream).
  async function stream(id, out, { full = true, dbFile } = {}) {
    const m = readManifest(id); if (!m) throw Object.assign(new Error('not found'), { status: 404 });
    const gz = zlib.createGzip({ level: 1 }); gz.pipe(out);
    const write = buf => new Promise(r => gz.write(buf) ? r() : gz.once('drain', r));
    const header = (name, size, type = '0') => {
      const b = Buffer.alloc(512);
      Buffer.from(name).copy(b, 0, 0, 99); b.write('0000644\0', 100); b.write('0000000\0', 108); b.write('0000000\0', 116);
      b.write(size.toString(8).padStart(11, '0') + '\0', 124); b.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0', 136);
      b.write('        ', 148); b.write(type, 156); b.write('ustar\0' + '00', 257);
      let sum = 0; for (const x of b) sum += x; b.write(sum.toString(8).padStart(6, '0') + '\0 ', 148); return b;
    };
    const addFile = async (name, file) => {
      const st = await fsp.stat(file);
      const nb = Buffer.from(name);
      if (nb.length > 99) { await write(header('././@LongLink', nb.length + 1, 'L')); const d = Buffer.alloc(Math.ceil((nb.length + 1) / 512) * 512); nb.copy(d); await write(d); }
      await write(header(name, st.size));
      for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) await write(chunk);
      const pad = (512 - (st.size % 512)) % 512; if (pad) await write(Buffer.alloc(pad));
    };
    await addFile('data/sawa.db', dbFile || path.join(bdir(id), 'sawa.db'));
    if (full) for (const [n] of m.files) { const f = path.join(storeDir, n); if (fs.existsSync(f)) await addFile('uploads/' + n, f); }
    await write(Buffer.alloc(1024)); gz.end();
  }

  // Database-only .tar.gz for email: without accounts, password hashes or sessions.
  async function emailCopy(id) {
    const tmp = path.join(dir, '.tmp-mail-' + id); await fsp.rm(tmp, { recursive: true, force: true }); await fsp.mkdir(tmp);
    try {
      const dbFile = path.join(tmp, 'sawa.db'); await fsp.copyFile(path.join(bdir(id), 'sawa.db'), dbFile);
      const t = new DatabaseSync(dbFile);
      try { for (const name of ['users', 'sessions', 'login_attempts']) if (t.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)) t.exec('DELETE FROM ' + name); t.exec('VACUUM'); } finally { t.close(); }
      const chunks = []; const sink = new (require('stream').Writable)({ write(c, _, cb) { chunks.push(c); cb(); } });
      const done = new Promise((res, rej) => sink.on('finish', res).on('error', rej));
      await stream(id, sink, { full: false, dbFile }); await done;
      return Buffer.concat(chunks);
    } finally { await fsp.rm(tmp, { recursive: true, force: true }); }
  }

  async function restore(id) {
    const m = readManifest(id); if (!m) throw Object.assign(new Error('not found'), { status: 404 });
    await create('pre-restore'); // safety net: can always undo a restore
    const snap = new DatabaseSync(path.join(bdir(id), 'sawa.db'), { readOnly: true });
    try {
      db.exec('BEGIN');
      try {
        for (const t of CONTENT_TABLES) {
          const has = snap.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t); if (!has) continue;
          const cols = db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
          const scols = new Set(snap.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name));
          const use = cols.filter(c => scols.has(c));
          db.exec(`DELETE FROM ${t}`);
          const ins = db.prepare(`INSERT INTO ${t}(${use.join(',')}) VALUES(${use.map(() => '?').join(',')})`);
          for (const row of snap.prepare(`SELECT ${use.join(',')} FROM ${t}`).iterate()) ins.run(...use.map(c => row[c]));
        }
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    } finally { snap.close(); }
    let restored = 0;
    for (const [n] of m.files) {
      const dst = path.join(uploadDir, n); if (fs.existsSync(dst)) continue;
      const src = path.join(storeDir, n); if (!fs.existsSync(src)) continue;
      try { await fsp.link(src, dst); } catch { await fsp.copyFile(src, dst); } restored++;
    }
    return { ok: true, restoredUploads: restored };
  }

  // Imports an uploaded backup (our .tar.gz, or a raw sawa.db) as a new stored backup; streams to disk.
  async function importUpload(req, limit) {
    let id = stamp(), n = 1; while (fs.existsSync(path.join(dir, id))) id = `${stamp()}-${n++}`;
    const tmp = path.join(dir, '.tmp-' + id); await fsp.rm(tmp, { recursive: true, force: true }); await fsp.mkdir(tmp);
    const bad = msg => Object.assign(new Error(msg), { status: 422 });
    try {
      const raw = path.join(tmp, 'upload.bin'); let size = 0;
      await new Promise((resolve, reject) => {
        const ws = fs.createWriteStream(raw);
        req.on('data', c => { size += c.length; if (size > limit) { req.destroy(); ws.destroy(); reject(Object.assign(new Error('too large'), { status: 413 })); } });
        req.on('error', reject); ws.on('error', reject); ws.on('finish', resolve); req.pipe(ws);
      });
      const fd = await fsp.open(raw); const head = Buffer.alloc(16); await fd.read(head, 0, 16, 0); await fd.close();
      const files = []; let total = 0;
      const lead = head.toString('utf8').replace(/^﻿/, '').trimStart();
      if (lead.startsWith('{')) {
        // JSON backup from the older site version: { format: 'sawa-backup', settings: {...}, items: [{id,type,data,sort}] }
        let j; try { j = JSON.parse((await fsp.readFile(raw, 'utf8')).replace(/^﻿/, '')); } catch { throw bad('invalid json'); }
        if (!j || j.format !== 'sawa-backup' || !Array.isArray(j.items) || (j.settings != null && typeof j.settings !== 'object')) throw bad('invalid json');
        const dbFile = path.join(tmp, 'sawa.db');
        db.exec(`VACUUM INTO '${dbFile.replace(/'/g, "''")}'`); // start from current DB (keeps translations, stats, accounts)
        const t = new DatabaseSync(dbFile);
        try {
          t.exec('BEGIN');
          t.exec('DELETE FROM items');
          const ins = t.prepare('INSERT INTO items(id,type,data,sort) VALUES(?,?,?,?)');
          for (const it of j.items) {
            if (!it || typeof it.type !== 'string' || it.data == null) continue;
            ins.run(Number.isInteger(it.id) ? it.id : null, it.type, typeof it.data === 'string' ? it.data : JSON.stringify(it.data), Number.isInteger(it.sort) ? it.sort : 0);
          }
          if (j.settings) { const up = t.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'); for (const [k, v] of Object.entries(j.settings)) up.run(k, JSON.stringify(v)); }
          t.exec('COMMIT');
        } catch (e) { try { t.exec('ROLLBACK'); } catch {} throw e; } finally { t.close(); }
        await fsp.rm(raw, { force: true });
      } else if (head.subarray(0, 16).toString('latin1') === 'SQLite format 3\0') {
        await fsp.rename(raw, path.join(tmp, 'sawa.db'));
      } else if (head[0] === 0x1f && head[1] === 0x8b) {
        // stream-parse tar inside gzip
        let buf = Buffer.alloc(0), cur = null, gotDb = false, longName = null;
        const gz = fs.createReadStream(raw, { highWaterMark: 1 << 20 }).pipe(zlib.createGunzip());
        for await (const chunk of gz) {
          buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
          while (true) {
            if (cur) {
              const take = Math.min(cur.left, buf.length);
              if (take) { if (cur.long) cur.long.push(Buffer.from(buf.subarray(0, take))); if (cur.ws) await new Promise((r, j) => cur.ws.write(buf.subarray(0, take), e => e ? j(e) : r())); cur.left -= take; buf = buf.subarray(take); }
              if (cur.left > 0) break;
              if (buf.length < cur.pad) break;
              buf = buf.subarray(cur.pad);
              if (cur.ws) await new Promise(r => cur.ws.end(r));
              if (cur.long) longName = Buffer.concat(cur.long).toString('utf8').replace(/\0.*$/s, '');
              if (cur.upload) { files.push([cur.upload, cur.size]); total += cur.size; }
              cur = null; continue;
            }
            if (buf.length < 512) break;
            const h = buf.subarray(0, 512); buf = buf.subarray(512);
            if (h.every(b => b === 0)) continue;
            let name = h.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '');
            if (longName != null) { name = longName; longName = null; }
            const fsize = parseInt(h.subarray(124, 136).toString('latin1').replace(/\0.*$/s, '').trim() || '0', 8);
            const type = String.fromCharCode(h[156] || 48);
            const base = path.basename(name);
            let ws = null, upload = null;
            if (type === 'L') { cur = { left: fsize, pad: (512 - (fsize % 512)) % 512, long: [], size: 0 }; continue; }
            if (type === '0' || type === '\0') {
              if (/(^|\/)sawa\.db$/.test(name)) { ws = fs.createWriteStream(path.join(tmp, 'sawa.db')); gotDb = true; }
              else if (/(^|\/)uploads\/[^/]+$/.test(name) && base && !base.startsWith('.') && !/[\\/\0-\x1f]/.test(base)) {
                upload = base; ws = fs.existsSync(path.join(storeDir, base)) ? null : fs.createWriteStream(path.join(storeDir, base));
              }
            }
            cur = { left: fsize, pad: (512 - (fsize % 512)) % 512, ws, upload, size: fsize };
          }
        }
        if (!gotDb) throw bad('no database in archive');
        await fsp.rm(raw, { force: true });
      } else throw bad('unsupported file');
      // validate the database
      const dbFile = path.join(tmp, 'sawa.db');
      try { const t = new DatabaseSync(dbFile, { readOnly: true }); const ok = t.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='items'").get(); t.close(); if (!ok) throw 0; }
      catch { throw bad('invalid database'); }
      const dbSize = (await fsp.stat(dbFile)).size;
      const manifest = { id, reason: 'uploaded', created: new Date().toISOString(), dbSize, uploads: files.length, uploadsSize: total, newBytes: total, ms: 0, files };
      await fsp.writeFile(path.join(tmp, 'manifest.json'), JSON.stringify(manifest));
      await fsp.rename(tmp, path.join(dir, id));
      const { files: _, ...info } = manifest; return info;
    } catch (e) { await fsp.rm(tmp, { recursive: true, force: true }); throw e; }
  }

  let timer = null;
  function schedule() {
    if (!(intervalHours > 0)) return;
    const ms = intervalHours * 3600 * 1000;
    const last = list().find(b => b.reason === 'auto');
    const due = last ? Math.max(60000, ms - (Date.now() - Date.parse(last.created))) : 60000;
    timer = setTimeout(async function tick() {
      try { await create('auto'); } catch (e) { console.error('auto backup failed:', e.message); }
      timer = setTimeout(tick, ms); timer.unref();
    }, due);
    timer.unref();
  }

  return { create, list, compare, remove, stream, emailCopy, restore, schedule, importUpload, get busy() { return !!busy; } };
}

module.exports = { createBackups };
