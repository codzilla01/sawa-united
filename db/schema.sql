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

-- Who changed what and when (admin write actions only; no request bodies, no secrets).
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL DEFAULT (datetime('now')),
  actor TEXT, ip TEXT, action TEXT NOT NULL, detail TEXT, ok INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit(ts);

-- Quote / booking requests sent from the public site (the visitor's name and phone are personal data: admin only).
CREATE TABLE IF NOT EXISTS leads(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL DEFAULT (datetime('now')),
  kind TEXT NOT NULL DEFAULT 'quote',
  item_type TEXT, item_id INTEGER, item_title TEXT,
  name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT, message TEXT,
  date_from TEXT, date_to TEXT, lang TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  ip_hash TEXT,
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_leads_ts ON leads(ts);

-- Small private runtime notes (never sent to the public site), e.g. when a full backup was last downloaded.
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);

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
