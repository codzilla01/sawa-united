'use strict';
// Emergency: turn off two-factor authentication for a user (needs access to the server).
// Usage: node scripts/reset-2fa.js <username>
const path = require('path');
const { loadEnv } = require('../lib/env');
loadEnv();
const { openDb } = require('../lib/db');
const user = process.argv[2];
if (!user) { console.error('Usage: node scripts/reset-2fa.js <username>'); process.exit(1); }
const db = openDb(process.env.DB_PATH || path.join(__dirname, '..', 'data', 'sawa.db'));
const r = db.prepare('UPDATE users SET totp_secret=NULL, totp_enabled=0, totp_last=0, recovery=NULL WHERE username=?').run(user);
console.log(r.changes ? `Two-factor authentication disabled for "${user}". Enable it again from the Account page.` : `No such user: ${user}`);
