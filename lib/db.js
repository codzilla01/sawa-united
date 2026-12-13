'use strict';
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { DEFAULT_SETTINGS } = require('./schema');

function openDb(file) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  // 2FA columns (added later: migrate existing databases in place)
  const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  for (const [name, def] of [['totp_secret', 'TEXT'], ['totp_enabled', 'INTEGER NOT NULL DEFAULT 0'], ['totp_last', 'INTEGER NOT NULL DEFAULT 0'], ['recovery', 'TEXT'], ['must_set_password', 'INTEGER NOT NULL DEFAULT 1']]) {
    if (!cols.includes(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${def}`);
  }
  const has = db.prepare('SELECT 1 FROM settings WHERE key=?');
  const ins = db.prepare('INSERT INTO settings(key,value) VALUES(?,?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) if (!has.get(k)) ins.run(k, JSON.stringify(v));
  return db;
}

const getSettings = db => Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(r => [r.key, JSON.parse(r.value)]));

module.exports = { openDb, getSettings };
