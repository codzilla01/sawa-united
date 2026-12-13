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

  async function remove(id) { await fsp.rm(bdir(id), { recursive: true, force: true }); await gcStore(); }

  async function prune() {
    const ids = fs.readdirSync(dir).filter(n => ID_RE.test(n)).sort();
    const auto = ids.filter(id => (readManifest(id) || {}).reason === 'auto');
    for (const id of auto.slice(0, Math.max(0, auto.length - keep))) await fsp.rm(path.join(dir, id), { recursive: true, force: true });
    await gcStore();
  }
  async function gcStore() { // drop stored uploads no backup references
    const used = new Set();
    for (const id of fs.readdirSync(dir).filter(n => ID_RE.test(n))) for (const [n] of (readManifest(id) || {}).files || []) used.add(n);
    for (const n of await fsp.readdir(storeDir)) if (!used.has(n)) await fsp.rm(path.join(storeDir, n), { force: true });
  }

  // Streams a tar.gz of the backup to `out` (an http response or file stream).
  async function stream(id, out, { full = true } = {}) {
    const m = readManifest(id); if (!m) throw Object.assign(new Error('not found'), { status: 404 });
    const gz = zlib.createGzip({ level: 1 }); gz.pipe(out);
    const write = buf => new Promise(r => gz.write(buf) ? r() : gz.once('drain', r));
    const header = (name, size) => {
      const b = Buffer.alloc(512);
      b.write(name.slice(0, 99), 0); b.write('0000644\0', 100); b.write('0000000\0', 108); b.write('0000000\0', 116);
      b.write(size.toString(8).padStart(11, '0') + '\0', 124); b.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0', 136);
      b.write('        ', 148); b.write('0', 156); b.write('ustar\0' + '00', 257);
      let sum = 0; for (const x of b) sum += x; b.write(sum.toString(8).padStart(6, '0') + '\0 ', 148); return b;
    };
    const addFile = async (name, file) => {
      const st = await fsp.stat(file); await write(header(name, st.size));
      for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) await write(chunk);
      const pad = (512 - (st.size % 512)) % 512; if (pad) await write(Buffer.alloc(pad));
    };
    await addFile('data/sawa.db', path.join(bdir(id), 'sawa.db'));
    if (full) for (const [n] of m.files) { const f = path.join(storeDir, n); if (fs.existsSync(f)) await addFile('uploads/' + n, f); }
    await write(Buffer.alloc(1024)); gz.end();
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

  return { create, list, remove, stream, restore, schedule, get busy() { return !!busy; } };
}

module.exports = { createBackups };
