-- Persistent AI & MCP world/city editing tables (safe alongside existing migrations).
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS world_settings (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS world_districts (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  tagline    TEXT,
  accent     TEXT,
  theme_json TEXT NOT NULL DEFAULT '{}',
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS world_props (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  label      TEXT,
  district   TEXT,
  x          REAL NOT NULL,
  z          REAL NOT NULL,
  y          REAL NOT NULL DEFAULT 0,
  rotation   REAL NOT NULL DEFAULT 0,
  scale      REAL NOT NULL DEFAULT 1,
  color      TEXT,
  meta_json  TEXT NOT NULL DEFAULT '{}',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS world_npcs (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL,
  district    TEXT,
  x           REAL NOT NULL,
  z           REAL NOT NULL,
  line        TEXT,
  accent      TEXT,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS world_events (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  description  TEXT,
  district     TEXT,
  x            REAL NOT NULL DEFAULT 0,
  z            REAL NOT NULL DEFAULT 0,
  reward_coins INTEGER NOT NULL DEFAULT 25,
  active       INTEGER NOT NULL DEFAULT 1,
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
