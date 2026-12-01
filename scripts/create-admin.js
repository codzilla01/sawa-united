'use strict';
// Usage:  node scripts/create-admin.js <username>
// The password is read from the ADMIN_PASSWORD env var or typed at a hidden prompt (min 12 chars).
// Running it again for an existing user resets that user's password.
const readline = require('readline');
const { loadEnv } = require('../lib/env');
loadEnv();
const { openDb } = require('../lib/db');
const { hashPassword } = require('../lib/auth');

function ask(prompt) {
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(prompt)) process.stdout.write(s); };
    rl.question(prompt, a => { rl.close(); process.stdout.write('\n'); res(a); });
  });
}

(async () => {
  const username = (process.argv[2] || '').trim();
  if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username)) { console.error('Usage: node scripts/create-admin.js <username>  (3-40 chars: letters, digits, _ . -)'); process.exit(1); }
  const pw = process.env.ADMIN_PASSWORD || await ask('Password (min 12 chars): ');
  if (pw.length < 12) { console.error('Password must be at least 12 characters.'); process.exit(1); }
  const db = openDb(process.env.DB_PATH || './data/sawa.db');
  const h = hashPassword(pw);
  if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) {
    db.prepare('UPDATE users SET password_hash=? WHERE username=?').run(h, username);
    db.prepare('DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE username=?)').run(username);
    console.log(`Password updated for "${username}".`);
  } else {
    db.prepare('INSERT INTO users(username,password_hash) VALUES(?,?)').run(username, h);
    console.log(`Admin "${username}" created.`);
  }
})();
