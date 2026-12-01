// Vercel serverless entry: forwards every request to the app's http server.
// NOTE: Vercel's filesystem is read-only/ephemeral, so the SQLite DB lives in /tmp
// and is NOT persistent. Use Vercel only for preview; see deploy/VERCEL.md.
process.env.SAWA_NO_LISTEN = '1';
process.env.DB_PATH = process.env.DB_PATH || '/tmp/sawa.db';
process.env.UPLOAD_DIR = process.env.UPLOAD_DIR || '/tmp/uploads';
const { server } = require('../server');
module.exports = (req, res) => server.emit('request', req, res);
