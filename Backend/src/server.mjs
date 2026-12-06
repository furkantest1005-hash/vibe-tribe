// Vibe Tribe platform server: web pages, REST API, agent API (API key), MCP endpoint, OAuth, uploads, stream sessions.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openDb, DATA_DIR, BACKEND_ROOT, now } from './db.mjs';
import { createRouter, HttpError, json, send, readJson, readBody, bad, notFound, unauthorized, forbidden } from './http.mjs';
import { hashPassword, verifyPassword, createWebSession, destroyWebSession, userFromCookie, createApiKey, principalFromBearer, touchConnection, hasConnection, requireUser, requireAdmin } from './auth.mjs';
import { eligibility, assertCanBuild, createDraft, updateDraft, submitForReview, myRooms, roomStatusForOwner, getVersionForOwner, publicWorld, publicProfile, reviewQueue, decide, castVote, freeAttachCells, logActivity, getRoomBySlug, adminAllRooms, worldEdits } from './rooms.mjs';
import { roomTemplate, ART_GUIDELINES, PNG_SPEC } from './template.mjs';
import { validateRoomPng, templateOverlayPng } from './png.mjs';
import { buildRoomBrief } from './brief.mjs';
import { saveRoomPng } from './uploads.mjs';
import { registerOAuthRoutes } from './oauth.mjs';
import { registerMcpRoutes } from './mcp.mjs';
import { rateLimit } from './ratelimit.mjs';
import { seed } from './seed.mjs';
import { createStreamBroker } from './stream.mjs';

const REPO_ROOT = path.resolve(BACKEND_ROOT, '..');
const WEB_ROOT = path.join(REPO_ROOT, 'Web', 'frontend');
const UPLOAD_DIR = process.env.VT_UPLOAD_DIR || path.join(BACKEND_ROOT, 'uploads');
const PORT = Number(process.env.PORT || 8787);
const SECRET_FILE = path.join(DATA_DIR, 'server-secret');

function loadSecret() {
  if (process.env.VT_SECRET) return process.env.VT_SECRET;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(SECRET_FILE, 'utf8').trim();
}

export function createApp({ db = openDb(), quietSeed = false } = {}) {
  seed(db, { quiet: quietSeed });
  const cfg = {
    secret: loadSecret(),
    uploadDir: UPLOAD_DIR,
    base: (req) => {
      if (process.env.VT_PUBLIC_URL) return process.env.VT_PUBLIC_URL.replace(/\/$/, '');
      const host = req.headers.host || `localhost:${PORT}`;
      const xf = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0].trim() : '';
      const proto = xf && (process.env.VT_TRUST_PROXY || !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) ? xf : 'http';
      return `${proto}://${host}`;
    },
  };
  const r = createRouter();
  const broker = createStreamBroker(db);
  registerOAuthRoutes(r, db, cfg);
  registerMcpRoutes(r, db, cfg);

  // ---------------- accounts ----------------
  r.post('/api/auth/register', async (ctx) => {
    rateLimit(`reg:${ctx.ip}`, { capacity: 10, refillPerSec: 0.05 });
    const b = await readJson(ctx.req);
    const username = String(b.username || '').trim(), email = String(b.email || '').trim(), pw = String(b.password || '');
    if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) throw bad('Username: 3–24 letters, digits, dot, dash or underscore');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) throw bad('Enter a valid email address');
    if (pw.length < 8) throw bad('Password must be at least 8 characters');
    if (db.prepare('SELECT 1 FROM users WHERE username = ? OR email = ?').get(username, email)) throw new HttpError(409, 'taken', 'That username or email is already registered');
    const id = Number(db.prepare('INSERT INTO users (username, email, display_name, password_hash) VALUES (?, ?, ?, ?)').run(username, email, String(b.display_name || username).slice(0, 40), hashPassword(pw)).lastInsertRowid);
    logActivity(db, id, 'web', 'user.registered');
    const s = createWebSession(db, id);
    json(ctx.res, { ok: true }, 201, { 'set-cookie': s.cookie });
  });
  r.post('/api/auth/login', async (ctx) => {
    rateLimit(`login:${ctx.ip}`, { capacity: 10, refillPerSec: 0.2 });
    const b = await readJson(ctx.req);
    const u = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?').get(String(b.login || ''), String(b.login || ''));
    if (!u || !verifyPassword(String(b.password || ''), u.password_hash)) throw new HttpError(401, 'bad_credentials', 'Wrong username or password');
    const s = createWebSession(db, u.id);
    json(ctx.res, { ok: true, role: u.role }, 200, { 'set-cookie': s.cookie });
  });
  r.post('/api/auth/logout', (ctx) => json(ctx.res, { ok: true }, 200, { 'set-cookie': destroyWebSession(db, ctx.req) }));

  r.get('/api/me', (ctx) => {
    if (!ctx.user) return json(ctx.res, { user: null });
    const u = ctx.user;
    json(ctx.res, {
      user: u, eligibility: eligibility(db, u.id), rooms: myRooms(db, u.id),
      api_keys: db.prepare('SELECT id, label, prefix, created_at, last_used_at, revoked_at FROM api_keys WHERE user_id = ? ORDER BY id DESC').all(u.id),
      notifications: db.prepare('SELECT id, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(u.id),
      character: JSON.parse(db.prepare('SELECT o.outfit_json FROM characters c JOIN character_outfits o ON o.character_id = c.id WHERE c.user_id = ?').get(u.id)?.outfit_json || 'null'),
      mcp_url: `${cfg.base(ctx.req)}/mcp`,
    });
  });
  r.post('/api/membership/join', (ctx) => {
    const u = requireUser(ctx);
    db.prepare("INSERT INTO memberships (user_id) VALUES (?) ON CONFLICT(user_id) DO UPDATE SET status = 'active'").run(u.id);
    logActivity(db, u.id, 'web', 'membership.joined');
    json(ctx.res, eligibility(db, u.id));
  });
  r.post('/api/payments/listing', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readJson(ctx.req);
    if (b.confirm !== true) throw bad('Confirm the simulated payment');
    if (!db.prepare("SELECT 1 FROM memberships WHERE user_id = ? AND status = 'active'").get(u.id)) throw new HttpError(402, 'membership_required', 'Join first');
    const existing = db.prepare('SELECT reference FROM listing_payments WHERE user_id = ?').get(u.id);
    if (!existing) db.prepare("INSERT INTO listing_payments (user_id, amount_cents, reference, status) VALUES (?, 1000, ?, 'succeeded')").run(u.id, 'demo_' + crypto.randomBytes(8).toString('hex'));
    logActivity(db, u.id, 'web', 'listing.paid_simulated');
    json(ctx.res, eligibility(db, u.id));
  });

  // ---------------- API keys ----------------
  r.get('/api/keys', (ctx) => { const u = requireUser(ctx); json(ctx.res, db.prepare('SELECT id, label, prefix, created_at, last_used_at, revoked_at FROM api_keys WHERE user_id = ? ORDER BY id DESC').all(u.id)); });
  r.post('/api/keys', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readJson(ctx.req);
    if (db.prepare('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ? AND revoked_at IS NULL').get(u.id).n >= 5) throw bad('You can have at most 5 active keys. Revoke one first.');
    const k = createApiKey(db, u.id, b.label);
    logActivity(db, u.id, 'web', 'api_key.created', { id: k.id });
    json(ctx.res, { id: k.id, key: k.key, note: 'Copy this key now. It is shown only once.' }, 201);
  });
  r.delete('/api/keys/:id', (ctx) => {
    const u = requireUser(ctx);
    const info = db.prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL').run(now(), Number(ctx.params.id), u.id);
    if (!info.changes) throw notFound('Key not found or already revoked');
    logActivity(db, u.id, 'web', 'api_key.revoked', { id: Number(ctx.params.id) });
    json(ctx.res, { ok: true });
  });

  // ---------------- template / brief (public template, gated brief) ----------------
  r.get('/api/v1/template', (ctx) => json(ctx.res, roomTemplate(), 200, { 'access-control-allow-origin': '*' }));
  r.get('/api/v1/guidelines', (ctx) => json(ctx.res, { ...ART_GUIDELINES, png: PNG_SPEC }, 200, { 'access-control-allow-origin': '*' }));
  r.get('/api/v1/template/overlay.png', (ctx) => send(ctx.res, 200, templateOverlayPng(ctx.url.searchParams.get('fill') === '1'), { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600' }));
  r.get('/api/v1/brief.pdf', (ctx) => {
    const p = ctx.principal;
    const user = p?.user || ctx.user;
    if (!user) throw unauthorized('Sign in or send your API key');
    assertCanBuild(db, user, { needConnection: !p });
    const slug = myRooms(db, user.id)[0]?.slug ?? null;
    const pdf = buildRoomBrief({ member: `${user.display_name} (@${user.username})`, roomSlug: slug, baseUrl: cfg.base(ctx.req) });
    logActivity(db, user.id, p ? p.actor : 'web', 'brief.downloaded');
    send(ctx.res, 200, pdf, { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="vibe-tribe-room-brief.pdf"' });
  });

  // ---------------- agent REST API (Bearer API key or OAuth token) ----------------
  const agent = (ctx) => {
    if (!ctx.principal) throw unauthorized('Send "Authorization: Bearer <your API key>"');
    return ctx.principal;
  };
  r.get('/api/v1/me', (ctx) => { const p = agent(ctx); json(ctx.res, { account: { username: p.user.username, display_name: p.user.display_name }, via: p.method, ...eligibility(db, p.user.id) }); });
  r.get('/api/v1/rooms', (ctx) => { const p = agent(ctx); json(ctx.res, myRooms(db, p.user.id)); });
  r.post('/api/v1/rooms', async (ctx) => { const p = agent(ctx); assertCanBuild(db, p.user); const b = await readJson(ctx.req, 500_000); json(ctx.res, createDraft(db, p.user, b.content ?? b, p.method, p.actor), 201); });
  r.get('/api/v1/rooms/:ref', (ctx) => { const p = agent(ctx); json(ctx.res, roomStatusForOwner(db, p.user, ctx.params.ref)); });
  r.get('/api/v1/rooms/:ref/draft', (ctx) => { const p = agent(ctx); json(ctx.res, getVersionForOwner(db, p.user, ctx.params.ref, Number(ctx.url.searchParams.get('version')) || undefined)); });
  r.patch('/api/v1/rooms/:ref', async (ctx) => { const p = agent(ctx); assertCanBuild(db, p.user); const b = await readJson(ctx.req, 500_000); json(ctx.res, updateDraft(db, p.user, ctx.params.ref, b.content ?? b, p.method, p.actor)); });
  r.put('/api/v1/rooms/:ref', async (ctx) => { const p = agent(ctx); assertCanBuild(db, p.user); const b = await readJson(ctx.req, 500_000); json(ctx.res, updateDraft(db, p.user, ctx.params.ref, b.content ?? b, p.method, p.actor, { replace: true })); });
  r.post('/api/v1/rooms/:ref/submit', (ctx) => { const p = agent(ctx); assertCanBuild(db, p.user); json(ctx.res, submitForReview(db, p.user, ctx.params.ref, p.actor)); });
  r.post('/api/v1/rooms/:ref/image', async (ctx) => { const p = agent(ctx); assertCanBuild(db, p.user); const buf = await readBody(ctx.req, PNG_SPEC.max_bytes + 1024); json(ctx.res, saveRoomPng(db, cfg, p.user, ctx.params.ref, buf, p.method, p.actor), 201); });

  // ---------------- member web routes (cookie) ----------------
  r.get('/api/rooms/mine', (ctx) => { const u = requireUser(ctx); json(ctx.res, myRooms(db, u.id)); });
  r.get('/api/rooms/:ref/version', (ctx) => { const u = requireUser(ctx); json(ctx.res, getVersionForOwner(db, u, ctx.params.ref, Number(ctx.url.searchParams.get('n')) || undefined)); });
  r.post('/api/rooms', async (ctx) => { const u = requireUser(ctx); assertCanBuild(db, u); const b = await readJson(ctx.req, 500_000); json(ctx.res, createDraft(db, u, b.content, 'web_editor', 'web'), 201); });
  r.put('/api/rooms/:ref', async (ctx) => { const u = requireUser(ctx); assertCanBuild(db, u); const b = await readJson(ctx.req, 500_000); json(ctx.res, updateDraft(db, u, ctx.params.ref, b.content, 'web_editor', 'web', { replace: !!b.replace })); });
  r.post('/api/rooms/:ref/submit', (ctx) => { const u = requireUser(ctx); assertCanBuild(db, u); json(ctx.res, submitForReview(db, u, ctx.params.ref, 'web')); });
  r.post('/api/png/check', async (ctx) => { requireUser(ctx); const buf = await readBody(ctx.req, PNG_SPEC.max_bytes + 1024); json(ctx.res, validateRoomPng(buf)); });
  r.post('/api/png/upload', async (ctx) => {
    const u = requireUser(ctx);
    assertCanBuild(db, u, { needConnection: true });
    const buf = await readBody(ctx.req, PNG_SPEC.max_bytes + 1024);
    let ref = ctx.url.searchParams.get('room') || myRooms(db, u.id)[0]?.room_id;
    if (!ref) {
      // First upload creates the room: profile basics come from query params.
      const q = ctx.url.searchParams;
      const check = validateRoomPng(buf);
      if (!check.ok) throw bad('PNG rejected', { errors: check.errors, warnings: check.warnings, report: check.report });
      const created = createDraft(db, u, { profile: { name: q.get('name') || '', tagline: q.get('tagline') || undefined, primary_link: q.get('link') ? { label: 'Visit', url: q.get('link') } : undefined } }, 'png_upload', 'web');
      ref = created.room_id;
    }
    json(ctx.res, saveRoomPng(db, cfg, u, ref, buf, 'png_upload', 'web'), 201);
  });
  r.get('/api/me/character', (ctx) => { const u = requireUser(ctx); json(ctx.res, JSON.parse(db.prepare('SELECT o.outfit_json FROM characters c JOIN character_outfits o ON o.character_id = c.id WHERE c.user_id = ?').get(u.id)?.outfit_json || 'null')); });
  r.put('/api/me/character', async (ctx) => {
    const u = requireUser(ctx);
    const b = await readJson(ctx.req, 10_000);
    const allowed = { hat: ['none', 'beanie', 'cap', 'bucket'], hair: ['cap', 'bob', 'spiky', 'bun'], top: ['hoodie', 'sweater', 'jacket', 'tee'], bottom: ['jeans', 'trousers', 'shorts'], shoes: ['sneakers', 'boots'], bag: ['shoulder', 'backpack', 'none'] };
    const out = {};
    for (const [k, opts] of Object.entries(allowed)) { if (b[k] !== undefined) { if (!opts.includes(b[k])) throw bad(`${k} must be one of ${opts.join(', ')}`); out[k] = b[k]; } }
    for (const k of ['skin', 'hair_color', 'hat_color', 'top_color', 'bottom_color', 'shoes_color', 'bag_color']) if (b[k] !== undefined) { if (!/^#[0-9a-fA-F]{6}$/.test(b[k])) throw bad(`${k} must be #RRGGBB`); out[k] = b[k]; }
    let c = db.prepare('SELECT id FROM characters WHERE user_id = ?').get(u.id);
    if (!c) c = { id: Number(db.prepare('INSERT INTO characters (user_id) VALUES (?)').run(u.id).lastInsertRowid) };
    db.prepare('INSERT INTO character_outfits (character_id, outfit_json) VALUES (?, ?) ON CONFLICT(character_id) DO UPDATE SET outfit_json = excluded.outfit_json').run(c.id, JSON.stringify(out));
    db.prepare('UPDATE characters SET updated_at = ? WHERE id = ?').run(now(), c.id);
    json(ctx.res, out);
  });

  // ---------------- public world ----------------
  r.get('/api/world', (ctx) => json(ctx.res, { ...publicWorld(db, ctx.user?.id), free_cells: freeAttachCells(db), online: broker.onlineCount() }));
  r.get('/api/public/rooms/:slug', (ctx) => json(ctx.res, publicProfile(db, ctx.params.slug, ctx.user?.id)));
  r.post('/api/public/rooms/:slug/vote', async (ctx) => { const u = requireUser(ctx); rateLimit(`vote:${u.id}`, { capacity: 20, refillPerSec: 0.5 }); const b = await readJson(ctx.req); json(ctx.res, castVote(db, u, ctx.params.slug, Number(b.value))); });
  r.get('/api/public/rooms/:slug/guestbook', (ctx) => {
    const room = getRoomBySlug(db, ctx.params.slug); if (!room?.approved_version_id) throw notFound();
    json(ctx.res, db.prepare("SELECT m.body, m.created_at, u.display_name FROM messages m JOIN users u ON u.id = m.user_id WHERE m.room_id = ? AND m.kind = 'guestbook' ORDER BY m.id DESC LIMIT 50").all(room.room_id));
  });
  r.post('/api/public/rooms/:slug/guestbook', async (ctx) => {
    const u = requireUser(ctx); rateLimit(`gb:${u.id}`, { capacity: 5, refillPerSec: 0.05 });
    const room = getRoomBySlug(db, ctx.params.slug); if (!room?.approved_version_id) throw notFound();
    const body = String((await readJson(ctx.req)).body || '').trim().slice(0, 280);
    if (!body) throw bad('Write something first');
    db.prepare("INSERT INTO messages (room_id, user_id, kind, body) VALUES (?, ?, 'guestbook', ?)").run(room.room_id, u.id, body);
    json(ctx.res, { ok: true }, 201);
  });

  // ---------------- admin ----------------
  r.get('/api/admin/queue', (ctx) => { requireAdmin(ctx); json(ctx.res, { queue: reviewQueue(db), free_cells: freeAttachCells(db) }); });
  r.get('/api/admin/rooms', (ctx) => { requireAdmin(ctx); json(ctx.res, { rooms: adminAllRooms(db), free_cells: freeAttachCells(db), world_edits: worldEdits(db) }); });
  r.post('/api/admin/world', async (ctx) => {
    const a = requireAdmin(ctx); const b = await readJson(ctx.req);
    if (b.environment) {
      db.prepare(`INSERT INTO world_settings (key, value_json, updated_by, updated_at) VALUES ('environment', ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_by=excluded.updated_by, updated_at=excluded.updated_at`).run(JSON.stringify(b.environment), a.id, now());
    }
    if (b.announcement !== undefined) {
      const ann = b.announcement ? { message: String(b.announcement).slice(0, 160), accent: '#5CE1E6', at: now() } : null;
      if (ann) db.prepare(`INSERT INTO world_settings (key, value_json, updated_by, updated_at) VALUES ('announcement', ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_by=excluded.updated_by, updated_at=excluded.updated_at`).run(JSON.stringify(ann), a.id, now());
      else db.prepare(`DELETE FROM world_settings WHERE key = 'announcement'`).run();
    }
    if (b.spawn_prop) {
      const p = b.spawn_prop, id = `adm_${crypto.randomBytes(4).toString('hex')}`;
      db.prepare('INSERT INTO world_props (id, kind, label, district, x, z, rotation, scale, color, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, p.kind || 'lamp', p.label ? String(p.label).slice(0, 48) : null, p.district || 'main', Number(p.x) || 0, Number(p.z) || 0, 0, Number(p.scale) || 1, p.color || '#5CE1E6', a.id);
    }
    if (b.remove_prop_id) db.prepare('DELETE FROM world_props WHERE id = ?').run(String(b.remove_prop_id));
    if (b.spawn_npc) {
      const n = b.spawn_npc, id = `admn_${crypto.randomBytes(4).toString('hex')}`;
      db.prepare('INSERT INTO world_npcs (id, name, role, district, x, z, line, accent, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, String(n.name || 'AGENT').toUpperCase().slice(0, 24), String(n.role || 'admin').slice(0, 24), n.district || 'main', Number(n.x) || 0, Number(n.z) || 0, String(n.line || 'System operational.').slice(0, 240), n.accent || '#5CE1E6', a.id);
    }
    logActivity(db, a.id, 'web', 'admin.world_control', b);
    json(ctx.res, { ok: true, world_edits: worldEdits(db) });
  });
  r.post('/api/admin/versions/:id/decision', async (ctx) => {
    const a = requireAdmin(ctx); const b = await readJson(ctx.req);
    json(ctx.res, decide(db, a, Number(ctx.params.id), b.decision, b.feedback, Number.isInteger(b.gx) && Number.isInteger(b.gy) ? { gx: b.gx, gy: b.gy } : null));
  });
  r.post('/api/admin/rooms/:slug/baseline', async (ctx) => {
    const a = requireAdmin(ctx); const b = await readJson(ctx.req);
    const room = getRoomBySlug(db, ctx.params.slug); if (!room) throw notFound();
    const net = Math.max(-1000, Math.min(1000, Math.trunc(Number(b.net) || 0)));
    db.prepare('INSERT INTO vote_baselines (room_id, net) VALUES (?, ?) ON CONFLICT(room_id) DO UPDATE SET net = excluded.net').run(room.room_id, net);
    logActivity(db, a.id, 'web', 'admin.vote_baseline', { slug: room.slug, net });
    json(ctx.res, { ok: true, net });
  });
  r.get('/api/admin/activity', (ctx) => { requireAdmin(ctx); json(ctx.res, db.prepare('SELECT a.created_at, a.actor, a.action, a.detail, u.username FROM activity_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 100').all()); });

  // ---------------- stream sessions (Pixel Streaming allocation) ----------------
  broker.register(r, cfg);

  // ---------------- static ----------------
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.webp': 'image/webp', '.ico': 'image/x-icon' };
  function serveFile(res, root, rel, cache = 'no-cache') {
    const file = path.resolve(root, '.' + path.posix.normalize('/' + rel));
    if (!file.startsWith(root)) throw forbidden();
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw notFound();
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': cache, 'x-content-type-options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  }
  const page = name => (ctx) => serveFile(ctx.res, WEB_ROOT, name);
  r.get('/', page('index.html'));
  r.get('/vibe/p/:slug', page('index.html'));
  r.get('/account', page('account.html'));
  r.get('/admin', page('admin.html'));
  r.get('/builder', page('builder.html'));
  r.get('/assets/*', (ctx) => serveFile(ctx.res, path.join(WEB_ROOT, 'assets'), ctx.url.pathname.slice('/assets/'.length)));
  // The browser builder runs the exact same template + validator modules as the server (allowlist, no other src files).
  const SHARED = new Set(['template.mjs', 'validate.mjs']);
  r.get('/shared/:file', (ctx) => { if (!SHARED.has(ctx.params.file)) throw notFound(); serveFile(ctx.res, path.join(BACKEND_ROOT, 'src'), ctx.params.file); });
  r.get('/vendor/*', (ctx) => serveFile(ctx.res, path.join(REPO_ROOT, 'Web', 'node_modules'), ctx.url.pathname.slice('/vendor/'.length), 'public, max-age=86400'));
  r.get('/uploads/*', (ctx) => {
    // Uploaded PNGs are only visible to their owner and admins until approved.
    const rel = ctx.url.pathname.slice('/uploads/'.length);
    const roomId = Number(rel.split('/')[0]);
    const room = db.prepare('SELECT r.id, b.owner_id FROM rooms r JOIN businesses b ON b.id = r.business_id WHERE r.id = ?').get(roomId);
    if (!room) throw notFound();
    const approvedAsset = db.prepare("SELECT 1 FROM room_assets a JOIN rooms r ON r.approved_version_id = a.version_id WHERE a.path = ?").get(rel);
    if (!approvedAsset && !(ctx.user && (ctx.user.id === room.owner_id || ctx.user.role === 'admin'))) throw notFound();
    serveFile(ctx.res, UPLOAD_DIR, rel);
  });
  r.get('/healthz', (ctx) => json(ctx.res, { ok: true, time: now() }));

  // ---------------- dispatcher ----------------
  const SIMPLE_CT = /^(application\/x-www-form-urlencoded|multipart\/form-data|text\/plain)/i;
  async function handle(req, res) {
    const url = new URL(req.url, 'http://local');
    const ip = req.socket.remoteAddress || 'unknown';
    const ctx = { req, res, url, ip, params: {}, user: null, principal: null };
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'access-control-allow-headers': 'authorization, content-type, mcp-session-id, mcp-protocol-version, x-api-key', 'access-control-expose-headers': 'mcp-session-id, www-authenticate', 'access-control-max-age': '600' }); return res.end(); }
      const m = r.match(req.method, url.pathname);
      if (!m) throw notFound();
      ctx.params = m.params;
      if (url.pathname.startsWith('/api/')) {
        const p = principalFromBearer(db, req);
        if (p?.invalid) throw unauthorized('API key or token is invalid or revoked');
        if (p) { ctx.principal = p; rateLimit(p.rateKey, { capacity: 60, refillPerSec: 1 }); touchConnection(db, p); }
        else {
          ctx.user = userFromCookie(db, req);
          // CSRF: a cross-site page can only send "simple" POSTs without a CORS preflight; PUT/PATCH/DELETE always preflight.
          if (ctx.user && req.method === 'POST' && SIMPLE_CT.test(req.headers['content-type'] || 'text/plain')) throw forbidden('Cross-site request blocked');
        }
      } else if (!url.pathname.startsWith('/oauth/') && url.pathname !== '/mcp') ctx.user = userFromCookie(db, req);
      await m.handler(ctx);
    } catch (e) {
      if (e instanceof HttpError) {
        const headers = e.status === 429 && e.extra?.retry_after ? { 'retry-after': String(e.extra.retry_after) } : {};
        if (url.pathname.startsWith('/api/') || url.pathname === '/mcp' || url.pathname.startsWith('/oauth/')) return json(res, { error: e.code, message: e.message, ...(e.extra || {}) }, e.status, headers);
        return send(res, e.status, e.status === 404 ? 'Not found' : e.message, headers);
      }
      console.error(e);
      json(res, { error: 'internal', message: 'Something went wrong' }, 500);
    }
  }
  return { handle, db, cfg, broker };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('server.mjs')) {
  const app = createApp();
  const server = http.createServer(app.handle);
  app.broker.attach(server);
  server.listen(PORT, () => console.log(`[vibe-tribe] http://localhost:${PORT}  (MCP: /mcp)`));
}
