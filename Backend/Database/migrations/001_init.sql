-- Vibe Tribe core schema. SQLite (node:sqlite). All timestamps are ISO-8601 UTC strings.
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE web_sessions (
  id          TEXT PRIMARY KEY,               -- sha256 of cookie token
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at  TEXT NOT NULL
);

CREATE TABLE memberships (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  plan       TEXT NOT NULL DEFAULT 'member',
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Simulated one-time $10 listing fee. No card data is ever collected or stored.
CREATE TABLE listing_payments (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents = 1000),
  currency     TEXT NOT NULL DEFAULT 'USD',
  provider     TEXT NOT NULL DEFAULT 'demo-simulation',
  reference    TEXT NOT NULL UNIQUE,
  status       TEXT NOT NULL CHECK (status IN ('succeeded','refunded')),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE api_keys (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label        TEXT NOT NULL,
  prefix       TEXT NOT NULL,                  -- first chars, shown in UI
  key_hash     TEXT NOT NULL UNIQUE,           -- sha256(full key); the key itself is never stored
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_used_at TEXT,
  revoked_at   TEXT
);

-- OAuth 2.1 (MCP authorization) ------------------------------------------
CREATE TABLE oauth_clients (
  client_id     TEXT PRIMARY KEY,
  client_name   TEXT,
  redirect_uris TEXT NOT NULL,                 -- JSON array
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE oauth_codes (
  code_hash      TEXT PRIMARY KEY,
  client_id      TEXT NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  redirect_uri   TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  resource       TEXT,
  expires_at     TEXT NOT NULL,
  used_at        TEXT
);
CREATE TABLE oauth_tokens (
  token_hash   TEXT PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('access','refresh')),
  client_id    TEXT NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at   TEXT NOT NULL,
  revoked_at   TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- One row per linked agent (OAuth client or API key) once it has made a real authenticated call.
CREATE TABLE agent_connections (
  id            INTEGER PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method        TEXT NOT NULL CHECK (method IN ('mcp','api_key')),
  ref           TEXT NOT NULL,                 -- oauth client_id or api key id
  agent_name    TEXT,
  first_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, method, ref)
);

-- World -------------------------------------------------------------------
CREATE TABLE world_locations (
  id      INTEGER PRIMARY KEY,
  kind    TEXT NOT NULL CHECK (kind IN ('plaza','room')),
  gx      INTEGER NOT NULL,
  gy      INTEGER NOT NULL,
  UNIQUE (gx, gy)
);

CREATE TABLE businesses (
  id          INTEGER PRIMARY KEY,
  owner_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  website     TEXT,
  is_seed     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE rooms (
  id                   INTEGER PRIMARY KEY,
  business_id          INTEGER NOT NULL UNIQUE REFERENCES businesses(id) ON DELETE CASCADE,
  location_id          INTEGER UNIQUE REFERENCES world_locations(id),  -- NULL until first approval
  approved_version_id  INTEGER,               -- what the public sees
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE room_versions (
  id            INTEGER PRIMARY KEY,
  room_id       INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  number        INTEGER NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('draft','submitted','approved','rejected','superseded')),
  source        TEXT NOT NULL CHECK (source IN ('mcp','api_key','png_upload','web_editor','seed')),
  content_json  TEXT NOT NULL,
  created_by    INTEGER REFERENCES users(id),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  submitted_at  TEXT,
  UNIQUE (room_id, number)
);

CREATE TABLE room_assets (
  id          INTEGER PRIMARY KEY,
  version_id  INTEGER NOT NULL REFERENCES room_versions(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('room_png')),
  path        TEXT NOT NULL,
  width       INTEGER NOT NULL,
  height      INTEGER NOT NULL,
  bytes       INTEGER NOT NULL,
  sha256      TEXT NOT NULL,
  report_json TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE room_reviews (
  id          INTEGER PRIMARY KEY,
  version_id  INTEGER NOT NULL REFERENCES room_versions(id) ON DELETE CASCADE,
  admin_id    INTEGER NOT NULL REFERENCES users(id),
  decision    TEXT NOT NULL CHECK (decision IN ('approved','rejected')),
  feedback    TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE votes (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id    INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  value      INTEGER NOT NULL CHECK (value IN (-1, 1)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, room_id)
);
-- Seed rooms start with a baseline score; member votes add on top of it.
CREATE TABLE vote_baselines (
  room_id INTEGER PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
  net     INTEGER NOT NULL DEFAULT 0
);

-- Avatars -----------------------------------------------------------------
CREATE TABLE characters (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE character_outfits (
  character_id INTEGER PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
  outfit_json  TEXT NOT NULL
);

-- Social / ops --------------------------------------------------------------
CREATE TABLE messages (
  id         INTEGER PRIMARY KEY,
  room_id    INTEGER REFERENCES rooms(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('guestbook','chat')),
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE notifications (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  link       TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE activity_logs (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor      TEXT NOT NULL,                    -- 'web' | 'mcp:<client>' | 'api_key:<prefix>' | 'system'
  action     TEXT NOT NULL,
  detail     TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
-- Browser <-> Unreal stream sessions (Pixel Streaming allocation).
CREATE TABLE player_sessions (
  id            TEXT PRIMARY KEY,
  user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  streamer_id   TEXT,
  state         TEXT NOT NULL CHECK (state IN ('queued','assigned','connected','closed')),
  last_pose     TEXT,                          -- JSON: world position/rotation/mode to restore on reconnect
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  heartbeat_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_versions_room ON room_versions(room_id, status);
CREATE INDEX idx_votes_room ON votes(room_id);
CREATE INDEX idx_messages_room ON messages(room_id, created_at);
CREATE INDEX idx_activity_user ON activity_logs(user_id, created_at);
