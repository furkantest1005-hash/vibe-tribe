// End-to-end tests over real HTTP against an in-process server with a fresh database.
// Covers the four judged routes (MCP, API key, PDF, transparent PNG), admin approval, public profiles and votes.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-test-'));
process.env.VT_DATA_DIR = tmp;
process.env.VT_UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.VT_PW_ADMIN = 'admin-pass-123';
process.env.VT_PW_JUDGE1 = 'judge1-pass-123';

const { createApp } = await import('../src/server.mjs');
const { openDb } = await import('../src/db.mjs');
const { goodRoomPng, opaquePng, edgeTouchingPng } = await import('./fixtures.mjs');
const { _resetRateLimits } = await import('../src/ratelimit.mjs');

const app = createApp({ db: openDb(path.join(tmp, 'test.sqlite')), quietSeed: true });
const server = http.createServer(app.handle);
await new Promise(r => server.listen(0, r));
const BASE = `http://localhost:${server.address().port}`;
test.after(() => server.close());

class Client {
  constructor() { this.cookie = ''; }
  async req(method, url, { body, headers = {}, raw = false } = {}) {
    const h = { ...headers };
    if (this.cookie) h.cookie = this.cookie;
    let payload = body;
    if (body !== undefined && !Buffer.isBuffer(body) && typeof body !== 'string') { payload = JSON.stringify(body); h['content-type'] ??= 'application/json'; }
    const res = await fetch(BASE + url, { method, headers: h, body: payload, redirect: 'manual' });
    const sc = res.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    if (raw) return res;
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, headers: res.headers, body: ct.includes('json') ? await res.json() : await res.text() };
  }
}

const member = new Client();
const admin = new Client();
let apiKey, roomId;

test('register, join, simulated $10 listing payment', async () => {
  let r = await member.req('POST', '/api/auth/register', { body: { username: 'studio_owner', email: 'owner@example.test', password: 'correct-horse-1', display_name: 'Studio Owner' } });
  assert.equal(r.status, 201);
  r = await member.req('GET', '/api/me');
  assert.equal(r.body.user.username, 'studio_owner');
  assert.equal(r.body.eligibility.can_build, false);
  // building is locked before payment
  r = await member.req('POST', '/api/rooms', { body: { content: { profile: { name: 'Too Early' } } } });
  assert.equal(r.status, 402);
  r = await member.req('POST', '/api/membership/join', { body: {} });
  assert.equal(r.body.member, true);
  r = await member.req('POST', '/api/payments/listing', { body: { confirm: true } });
  assert.equal(r.body.paid, true);
  assert.equal(r.body.payment.amount_cents, 1000);
  assert.equal(r.body.payment.provider, 'demo-simulation');
});

test('CSRF: cookie writes with a form content type are blocked', async () => {
  const r = await member.req('POST', '/api/keys', { body: 'label=x', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(r.status, 403);
});

test('PDF and PNG routes stay locked until an agent connects', async () => {
  let r = await member.req('GET', '/api/v1/brief.pdf');
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'agent_connection_required');
  r = await member.req('POST', '/api/png/upload?name=Locked', { body: goodRoomPng(), headers: { 'content-type': 'image/png' } });
  assert.equal(r.status, 403);
});

test('API key: create, authenticate, create private draft, validation errors, rate limit headers', async () => {
  let r = await member.req('POST', '/api/keys', { body: { label: 'My agent' } });
  assert.equal(r.status, 201);
  apiKey = r.body.key;
  assert.match(apiKey, /^vt_key_/);
  r = await member.req('GET', '/api/keys');
  assert.ok(!JSON.stringify(r.body).includes(apiKey), 'full key is never listed again');
  const agent = new Client();
  r = await agent.req('GET', '/api/v1/me', { headers: { authorization: `Bearer ${apiKey}` } });
  assert.equal(r.status, 200);
  assert.equal(r.body.connected, true);
  // invalid content -> path-specific errors
  r = await agent.req('POST', '/api/v1/rooms', { headers: { authorization: `Bearer ${apiKey}` }, body: { profile: { name: 'Bad' }, room: { objects: [{ type: 'desk', x: 11, y: 0 }, { type: 'spaceship', x: 0, y: 0 }] } } });
  assert.equal(r.status, 400);
  assert.ok(r.body.errors.some(e => e.includes('outside the 12×12')));
  assert.ok(r.body.errors.some(e => e.includes('not in the catalog')));
  r = await agent.req('POST', '/api/v1/rooms', { headers: { authorization: `Bearer ${apiKey}` }, body: { profile: { name: 'Pixel Studio', tagline: 'We stream builds.', story: 'A small studio.', primary_link: { label: 'Visit', url: 'https://example.com' } }, room: { objects: [{ type: 'mainframe', x: 9, y: 1 }, { type: 'desk', x: 1, y: 1 }] } } });
  assert.equal(r.status, 201);
  assert.equal(r.body.status, 'draft');
  assert.equal(r.body.public, false);
  roomId = r.body.room_id;
  // still private
  r = await agent.req('GET', `/api/public/rooms/${r.body.slug}`);
  assert.equal(r.status, 404);
  // wrong key
  r = await agent.req('GET', '/api/v1/me', { headers: { authorization: 'Bearer vt_key_nope' } });
  assert.equal(r.status, 401);
});

test('PDF room brief downloads after the connection and is a real multi-page PDF', async () => {
  const res = await member.req('GET', '/api/v1/brief.pdf', { raw: true });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/pdf');
  const buf = Buffer.from(await res.arrayBuffer());
  assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(buf.subarray(-6).toString().includes('%%EOF'));
  assert.equal((buf.toString('latin1').match(/\/Type \/Page\b/g) || []).length, 6);
  fs.writeFileSync(path.join(tmp, 'brief.pdf'), buf);
});

test('PNG: validator rejects opaque / wrong-size / edge-touching images and accepts a template room', async () => {
  let r = await member.req('POST', '/api/png/check', { body: opaquePng(), headers: { 'content-type': 'image/png' } });
  assert.equal(r.body.ok, false);
  assert.ok(r.body.errors.some(e => e.includes('corners')));
  r = await member.req('POST', '/api/png/check', { body: opaquePng(800, 600), headers: { 'content-type': 'image/png' } });
  assert.ok(r.body.errors[0].includes('800×600'));
  r = await member.req('POST', '/api/png/check', { body: edgeTouchingPng(), headers: { 'content-type': 'image/png' } });
  assert.ok(r.body.errors.some(e => e.includes('margin')));
  r = await member.req('POST', '/api/png/check', { body: Buffer.from('GIF89a not a png'), headers: { 'content-type': 'image/png' } });
  assert.ok(r.body.errors[0].includes('signature'));
  r = await member.req('POST', '/api/png/check', { body: goodRoomPng(), headers: { 'content-type': 'image/png' } });
  assert.deepEqual(r.body.errors, []);
  assert.equal(r.body.ok, true);
  r = await member.req('POST', '/api/png/upload', { body: goodRoomPng(), headers: { 'content-type': 'image/png' } });
  assert.equal(r.status, 201);
  assert.equal(r.body.status, 'draft');
  // owner can see the private image, an anonymous visitor cannot
  assert.equal((await member.req('GET', r.body.image_url, { raw: true })).status, 200);
  assert.equal((await new Client().req('GET', r.body.image_url, { raw: true })).status, 404);
});

test('MCP over API key: initialize, tools/list, update draft, status', async () => {
  const H = { authorization: `Bearer ${apiKey}`, accept: 'application/json, text/event-stream' };
  const c = new Client();
  let r = await c.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test-agent', version: '1' } } } });
  assert.equal(r.status, 200);
  assert.equal(r.body.result.protocolVersion, '2025-06-18');
  const sid = r.headers.get('mcp-session-id');
  assert.ok(sid);
  const H2 = { ...H, 'mcp-session-id': sid, 'mcp-protocol-version': '2025-06-18' };
  r = await c.req('POST', '/mcp', { headers: H2, body: { jsonrpc: '2.0', method: 'notifications/initialized' } });
  assert.equal(r.status, 202);
  r = await c.req('POST', '/mcp', { headers: H2, body: { jsonrpc: '2.0', id: 2, method: 'tools/list' } });
  const names = r.body.result.tools.map(t => t.name);
  for (const n of ['get_room_template', 'get_art_guidelines', 'create_room_draft', 'update_room_draft', 'get_room_status', 'submit_for_review', 'upload_room_png']) assert.ok(names.includes(n), n);
  r = await c.req('POST', '/mcp', { headers: H2, body: { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'update_room_draft', arguments: { content: { room: { sign_text: 'LIVE', theme: { accent: '#7A5AE0' } } } } } } });
  assert.equal(r.body.result.isError, false);
  assert.equal(r.body.result.structuredContent.status, 'draft');
  r = await c.req('POST', '/mcp', { headers: H2, body: { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'create_room_draft', arguments: { content: { profile: { name: 'Second' } } } } } });
  assert.equal(r.body.result.isError, true, 'one room per member');
  r = await c.req('POST', '/mcp', { headers: H2, body: { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_room_template', arguments: {} } } });
  assert.equal(r.body.result.structuredContent.footprint.cells.x, 12);
  // no auth -> 401 with resource metadata pointer
  r = await new Client().req('POST', '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} } });
  assert.equal(r.status, 401);
  assert.match(r.headers.get('www-authenticate'), /resource_metadata=/);
});

test('MCP account linking via OAuth 2.1 (DCR + PKCE) then a tool call with the access token', async () => {
  const c = new Client();
  let r = await c.req('GET', '/.well-known/oauth-protected-resource/mcp');
  assert.equal(r.body.resource, `${BASE}/mcp`);
  r = await c.req('GET', '/.well-known/oauth-authorization-server');
  assert.deepEqual(r.body.code_challenge_methods_supported, ['S256']);
  r = await c.req('POST', '/oauth/register', { body: { client_name: 'Claude Code (test)', redirect_uris: ['http://localhost:33418/callback'] } });
  assert.equal(r.status, 201);
  const clientId = r.body.client_id;
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const params = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: 'http://localhost:33418/callback', code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz', resource: `${BASE}/mcp` });
  // the browser (member is already signed in) sees the consent page
  r = await member.req('GET', `/oauth/authorize?${params}`);
  assert.equal(r.status, 200);
  assert.match(r.body, /Link <b>Claude Code \(test\)<\/b>/);
  const csrf = /name="csrf" value="([^"]+)"/.exec(r.body)[1];
  const form = new URLSearchParams({ ...Object.fromEntries(params), csrf, decision: 'approve' });
  r = await member.req('POST', '/oauth/authorize', { body: form.toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' }, raw: true });
  assert.equal(r.status, 303);
  const loc = new URL(r.headers.get('location'));
  assert.equal(loc.searchParams.get('state'), 'xyz');
  const code = loc.searchParams.get('code');
  // wrong verifier fails
  r = await c.req('POST', '/oauth/token', { body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, redirect_uri: 'http://localhost:33418/callback', code_verifier: 'wrong' }).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(r.status, 400);
  // code is still unused because PKCE failed before it was consumed; exchange properly
  r = await c.req('POST', '/oauth/token', { body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, redirect_uri: 'http://localhost:33418/callback', code_verifier: verifier }).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(r.status, 200);
  const { access_token, refresh_token } = r.body;
  r = await c.req('POST', '/mcp', { headers: { authorization: `Bearer ${access_token}` }, body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'whoami', arguments: {} } } });
  assert.equal(r.body.result.structuredContent.account.username, 'studio_owner');
  assert.equal(r.body.result.structuredContent.linked_via, 'mcp');
  // refresh rotates
  r = await c.req('POST', '/oauth/token', { body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token, client_id: clientId }).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(r.status, 200);
  r = await c.req('POST', '/oauth/token', { body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token, client_id: clientId }).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(r.status, 400, 'old refresh token is revoked');
  r = await member.req('GET', '/api/me');
  assert.ok(r.body.eligibility.connections.some(x => x.method === 'mcp' && x.agent_name === 'Claude Code (test)'));
});

test('submit → admin queue → reject with note → resubmit → approve → placed on the map', async () => {
  let r = await member.req('POST', `/api/rooms/${roomId}/submit`, { body: {} });
  assert.equal(r.body.status, 'submitted');
  r = await admin.req('POST', '/api/auth/login', { body: { login: 'admin', password: 'admin-pass-123' } });
  assert.equal(r.status, 200);
  r = await member.req('GET', '/api/admin/queue');
  assert.equal(r.status, 403, 'members cannot open the queue');
  r = await admin.req('GET', '/api/admin/queue');
  const item = r.body.queue.find(q => q.room_id === roomId);
  assert.ok(item && item.image, 'queue shows the draft with its PNG');
  r = await admin.req('POST', `/api/admin/versions/${item.version_id}/decision`, { body: { decision: 'rejected' } });
  assert.equal(r.status, 400, 'rejection needs a note');
  r = await admin.req('POST', `/api/admin/versions/${item.version_id}/decision`, { body: { decision: 'rejected', feedback: 'Add a contact link' } });
  assert.equal(r.body.decision, 'rejected');
  r = await member.req('GET', `/api/rooms/${roomId}/version`);
  assert.equal(r.body.version.status, 'rejected');
  r = await member.req('PUT', `/api/rooms/${roomId}`, { body: { content: { profile: { contact: { label: 'Email', url: 'mailto:hi@example.com' } } } } });
  assert.equal(r.body.version, 2);
  r = await member.req('POST', `/api/rooms/${roomId}/submit`, { body: {} });
  r = await admin.req('GET', '/api/admin/queue');
  const item2 = r.body.queue.find(q => q.room_id === roomId);
  assert.equal(item2.number, 2);
  assert.ok(item2.history.some(h => h.feedback === 'Add a contact link'));
  r = await admin.req('POST', `/api/admin/versions/${item2.version_id}/decision`, { body: { decision: 'approved' } });
  assert.equal(r.body.decision, 'approved');
  assert.ok(r.body.location, 'placed on a free cell');
  r = await new Client().req('GET', '/api/world');
  const placed = r.body.rooms.find(x => x.slug === 'pixel-studio');
  assert.ok(placed);
  const occupied = new Set([...r.body.plaza, ...r.body.rooms].map(c => `${c.gx},${c.gy}`));
  const n4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const others = new Set([...r.body.plaza, ...r.body.rooms.filter(x => x.slug !== 'pixel-studio')].map(c => `${c.gx},${c.gy}`));
  assert.ok(n4.some(([dx, dy]) => others.has(`${placed.gx + dx},${placed.gy + dy}`)), 'shares an edge with the plaza or an approved room');
  assert.equal(occupied.size, r.body.plaza.length + r.body.rooms.length, 'no two rooms on one cell');
});

test('later edits stay private: public keeps the last approved version until the next approval', async () => {
  let r = await member.req('PUT', `/api/rooms/${roomId}`, { body: { content: { profile: { tagline: 'A brand new tagline' } } } });
  assert.equal(r.body.version, 3);
  r = await new Client().req('GET', '/api/public/rooms/pixel-studio');
  assert.equal(r.body.version, 2);
  assert.equal(r.body.content.profile.tagline, 'We stream builds.');
});

test('seeded map matches the brief: 8 rooms touch the plaza, YipLabs below, Vestige above', async () => {
  const r = await new Client().req('GET', '/api/world');
  const by = Object.fromEntries(r.body.rooms.map(x => [x.slug, x]));
  const plaza = new Set(r.body.plaza.map(c => `${c.gx},${c.gy}`));
  const touches = s => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => plaza.has(`${by[s].gx + dx},${by[s].gy + dy}`));
  const eight = ['colateral', 'breezedeploy', 'tommyyipxyz', 'vital', 'dollarvibeclub', 'b2g-pomodoro', 'novafront', 'hey-quad'];
  for (const s of eight) assert.ok(touches(s), `${s} touches the plaza`);
  assert.ok(!touches('yiplabs-be') && !touches('vestige'));
  const adj = (a, b) => Math.abs(by[a].gx - by[b].gx) + Math.abs(by[a].gy - by[b].gy) === 1;
  assert.ok(adj('vestige', 'breezedeploy') && adj('vestige', 'vital'));
  assert.ok(adj('yiplabs-be', 'tommyyipxyz') && adj('yiplabs-be', 'b2g-pomodoro'));
});

test('votes: one per member, changeable, every 10 net adds a tile', async () => {
  _resetRateLimits();
  let r = await member.req('POST', '/api/public/rooms/tommyyipxyz/vote', { body: { value: 1 } });
  assert.equal(r.body.net, 1);
  r = await member.req('POST', '/api/public/rooms/tommyyipxyz/vote', { body: { value: 1 } });
  assert.equal(r.body.net, 1, 'voting twice does not double count');
  r = await member.req('POST', '/api/public/rooms/tommyyipxyz/vote', { body: { value: -1 } });
  assert.equal(r.body.net, -1);
  assert.equal(r.body.my_vote, -1);
  r = await admin.req('POST', '/api/admin/rooms/tommyyipxyz/baseline', { body: { net: 10 } });
  r = await member.req('POST', '/api/public/rooms/tommyyipxyz/vote', { body: { value: 1 } });
  assert.equal(r.body.net, 11);
  assert.equal(r.body.tiles, 2);
  r = await member.req('POST', '/api/public/rooms/tommyyipxyz/vote', { body: { value: -1 } });
  assert.equal(r.body.net, 9);
  assert.equal(r.body.tiles, 1);
  assert.equal(r.body.tiles_changed, -1);
  r = await new Client().req('POST', '/api/public/rooms/tommyyipxyz/vote', { body: { value: 1 } });
  assert.equal(r.status, 401, 'anonymous visitors cannot vote');
});

test('API key revocation stops the agent immediately', async () => {
  const keys = (await member.req('GET', '/api/keys')).body;
  const r = await member.req('DELETE', `/api/keys/${keys[0].id}`);
  assert.equal(r.body.ok, true);
  const res = await new Client().req('GET', '/api/v1/me', { headers: { authorization: `Bearer ${apiKey}` } });
  assert.equal(res.status, 401);
});

test('stream session broker: allocate, heartbeat with pose, resume, close', async () => {
  const c = new Client();
  let r = await c.req('POST', '/api/stream/session', { body: {} });
  assert.equal(r.status, 201);
  const id = r.body.session_id;
  r = await c.req('POST', `/api/stream/session/${id}/heartbeat`, { body: { pose: { x: 1, y: 2, mode: 'walk' } } });
  assert.equal(r.body.last_pose.mode, 'walk');
  r = await c.req('POST', '/api/stream/session', { body: { resume_id: id } });
  assert.equal(r.body.session_id, id);
  r = await c.req('DELETE', `/api/stream/session/${id}`);
  assert.equal(r.body.ok, true);
});

test('MCP 40 tools, world/city/exterior editing, and owner_preview visibility on submit', async () => {
  const c2 = new Client();
  let r = await c2.req('POST', '/api/auth/register', { body: { username: 'builder2', email: 'b2@example.test', password: 'Password123!', display_name: 'Builder Two' } });
  assert.equal(r.status, 201);
  await c2.req('POST', '/api/membership/join', { body: {} });
  await c2.req('POST', '/api/payments/listing', { body: { confirm: true } });
  const k2 = (await c2.req('POST', '/api/keys', { body: { label: 'mcp40' } })).body.key;
  const H = { authorization: `Bearer ${k2}` };

  // tools/list returns all 40 tools
  r = await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.result.tools.length, 40, 'exposes exactly 40 MCP tools');

  // /api/mcp/tools matches
  const tMeta = await c2.req('GET', '/api/mcp/tools');
  assert.equal(tMeta.body.count, 40);

  // apply_room_preset -> customize_building_exterior -> submit_for_review -> owner sees building on /api/world.my_preview
  r = await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'apply_room_preset', arguments: { preset: 'cyber_hq' } } } });
  assert.equal(r.body.result.isError, false);
  r = await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'customize_building_exterior', arguments: { style: 'tower', roof: 'garden', features: ['neon_sign', 'rooftop_garden', 'solar_panels'], glow_color: '#FF5A8A' } } } });
  assert.equal(r.body.result.isError, false);
  assert.equal(r.body.result.structuredContent.exterior.style, 'tower');

  r = await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'submit_for_review', arguments: {} } } });
  assert.equal(r.body.result.structuredContent.status, 'submitted');

  // Owner sees their submitted building in /api/world.my_preview immediately!
  const ownerWorld = (await c2.req('GET', '/api/world')).body;
  assert.ok(ownerWorld.my_preview?.length === 1, 'owner sees submitted room preview immediately');
  assert.equal(ownerWorld.my_preview[0].content.room.exterior.style, 'tower');

  // Edit city, environment, prop, NPC and event via MCP tools
  await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'update_city_district', arguments: { district_id: 'festival', name: 'Neon Festival Isle', accent: '#FF5A8A' } } } });
  await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'place_world_prop', arguments: { kind: 'palm', x: 12, z: 14, label: 'AI Palm' } } } });
  await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'spawn_world_npc', arguments: { name: 'NOVA', role: 'guide', x: 5, z: 15, line: 'Hello from MCP!' } } } });
  await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'manage_city_event', arguments: { action: 'create', title: 'HACKATHON DEMO', district: 'main' } } } });
  await c2.req('POST', '/mcp', { headers: H, body: { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'set_world_environment', arguments: { time_mode: 'sunset', weather: 'clear' } } } });

  const wAfter = (await new Client().req('GET', '/api/world')).body;
  assert.equal(wAfter.world_edits.districts.find(d => d.id === 'festival')?.name, 'Neon Festival Isle');
  assert.ok(wAfter.world_edits.props.some(p => p.label === 'AI Palm'));
  assert.ok(wAfter.world_edits.npcs.some(n => n.name === 'NOVA'));
  assert.ok(wAfter.world_edits.events.some(e => e.title === 'HACKATHON DEMO'));
  assert.equal(wAfter.world_edits.settings.environment.time_mode, 'sunset');
});
