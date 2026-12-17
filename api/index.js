// Vercel serverless entry: forwards every request to the app's http server.
// Vercel's disk is ephemeral, so this is a PREVIEW build: the site starts from the data and photos shipped in
// vercel-seed/ (a copy of the live site), and anything changed afterwards is lost on a cold start.
// For the real site keep using a host with a persistent disk (see deploy/VERCEL.md).
process.env.SAWA_NO_LISTEN = '1';
process.env.SAWA_SEED = '1';
process.env.DB_PATH = process.env.DB_PATH || '/tmp/sawa-data/sawa.db';
process.env.UPLOAD_DIR = process.env.UPLOAD_DIR || '/tmp/sawa-data/uploads';
process.env.BACKUP_DIR = process.env.BACKUP_DIR || '/tmp/sawa-data/backups';
// The admin panel is switched off by default on this public preview (it would have no password and edits are lost anyway).
// Set SAWA_DISABLE_ADMIN=0 in Vercel only if you really want it.
if (process.env.SAWA_DISABLE_ADMIN === undefined) process.env.SAWA_DISABLE_ADMIN = '1';
process.env.COOKIE_SECURE = process.env.COOKIE_SECURE || 'true';
process.env.TRUST_PROXY = process.env.TRUST_PROXY || 'true';
const { server } = require('../server');
module.exports = (req, res) => server.emit('request', req, res);
