-- SAWA UNITED database schema (SQLite). Applied automatically on start (idempotent).

-- All managed content (cars, properties, products, categories, routes, services, blocked rental dates).
-- `type` selects the entity; `data` holds validated JSON (multilingual fields are {ar,en,fr}).
CREATE TABLE IF NOT EXISTS items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  data TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_items_type ON items(type, sort);

-- Central site settings (company data, WhatsApp link, home content, social links...).
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Admin overrides of interface translations.
CREATE TABLE IF NOT EXISTS translations(
  lang TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY(lang, key)
);

CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Only the SHA-256 of the session token is stored.
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT, username TEXT, ts INTEGER NOT NULL, ok INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_ts ON login_attempts(ts);

-- Privacy-friendly analytics: no IP, no user agent, no cookies, no visitor id.
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL DEFAULT (datetime('now')),
  type TEXT NOT NULL,          -- 'view' | 'wa'
  section TEXT,                -- home | cars | realestate | grains | petroleum
  item_type TEXT,              -- car | property | product | petservice (detail pages / item inquiries)
  item_id INTEGER,
  lang TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
