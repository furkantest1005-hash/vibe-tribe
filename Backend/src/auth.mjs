// Passwords (scrypt), web sessions (cookie), API keys and OAuth bearer tokens.
import crypto from 'node:crypto';
import { now } from './db.mjs';
import { unauthorized, forbidden, parseCookies } from './http.mjs';

export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
export function verifyPassword(pw, stored) {
  const [alg, salt, key] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const k = crypto.scryptSync(pw, Buffer.from(salt, 'base64'), 32, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(k, Buffer.from(key, 'base64'));
}

const SESSION_COOKIE = 'vt_session';
const SESSION_DAYS = 14;

export function createWebSession(db, userId) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  db.prepare('INSERT INTO web_sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), userId, expires);
  return { token, cookie: `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}` };
}
export function destroyWebSession(db, req) {
  const t = parseCookies(req)[SESSION_COOKIE];
  if (t) db.prepare('DELETE FROM web_sessions WHERE id = ?').run(sha256(t));
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

const USER_COLS = 'u.id, u.username, u.email, u.display_name, u.role, u.created_at';

export function userFromCookie(db, req) {
  const t = parseCookies(req)[SESSION_COOKIE];
  if (!t) return null;
  return db.prepare(`SELECT ${USER_COLS} FROM web_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?`).get(sha256(t), now()) || null;
}

// --- API keys -------------------------------------------------------------
export const API_KEY_PREFIX = 'vt_key_';

export function createApiKey(db, userId, label) {
  const raw = API_KEY_PREFIX + randomToken(24);
  const info = db.prepare('INSERT INTO api_keys (user_id, label, prefix, key_hash) VALUES (?, ?, ?, ?)')
    .run(userId, String(label || 'Agent key').slice(0, 60), raw.slice(0, API_KEY_PREFIX.length + 6), sha256(raw));
  return { id: Number(info.lastInsertRowid), key: raw };
}

/** Resolve "Authorization: Bearer <x>" as either an API key or an OAuth access token. */
export function principalFromBearer(db, req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  const raw = m ? m[1] : (req.headers['x-api-key'] || null);
  if (!raw) return null;
  const hash = sha256(raw);
  if (raw.startsWith(API_KEY_PREFIX)) {
    const k = db.prepare(`SELECT k.id AS key_id, k.prefix, k.revoked_at, ${USER_COLS} FROM api_keys k JOIN users u ON u.id = k.user_id WHERE k.key_hash = ?`).get(hash);
    if (!k || k.revoked_at) return { invalid: true };
    db.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?').run(now(), k.key_id);
    return { method: 'api_key', ref: String(k.key_id), actor: `api_key:${k.prefix}`, rateKey: `key:${k.key_id}`, user: pickUser(k) };
  }
  const t = db.prepare(`SELECT t.client_id, t.expires_at, t.revoked_at, c.client_name, ${USER_COLS} FROM oauth_tokens t JOIN users u ON u.id = t.user_id JOIN oauth_clients c ON c.client_id = t.client_id WHERE t.token_hash = ? AND t.kind = 'access'`).get(hash);
  if (!t || t.revoked_at || t.expires_at <= now()) return { invalid: true };
  return { method: 'mcp', ref: t.client_id, agentName: t.client_name, actor: `mcp:${t.client_name || t.client_id.slice(0, 8)}`, rateKey: `oauth:${t.client_id}:${t.id}`, user: pickUser(t) };
}

function pickUser(r) { return { id: r.id, username: r.username, email: r.email, display_name: r.display_name, role: r.role, created_at: r.created_at }; }

/** Record that an agent made a real authenticated call (this is what "connection" means for unlocking routes). */
export function touchConnection(db, principal) {
  if (!principal?.user) return;
  db.prepare(`INSERT INTO agent_connections (user_id, method, ref, agent_name) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, method, ref) DO UPDATE SET last_seen_at = excluded.last_seen_at`)
    .run(principal.user.id, principal.method, principal.ref, principal.agentName || null);
}

export function hasConnection(db, userId) {
  return !!db.prepare('SELECT 1 FROM agent_connections WHERE user_id = ? LIMIT 1').get(userId);
}

export function requireUser(ctx) { if (!ctx.user) throw unauthorized(); return ctx.user; }
export function requireAdmin(ctx) { const u = requireUser(ctx); if (u.role !== 'admin') throw forbidden('Admin only'); return u; }
