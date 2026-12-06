// MCP server, Streamable HTTP transport (JSON responses), protocol 2025-03-26 / 2025-06-18 / 2025-11-25.
// Every call is authenticated: an OAuth access token from account linking, or a Vibe Tribe API key as a Bearer token.
import { randomToken, principalFromBearer, touchConnection } from './auth.mjs';
import { json, readJson, send, HttpError } from './http.mjs';
import { roomTemplate, ART_GUIDELINES, PNG_SPEC, CATALOG } from './template.mjs';
import { eligibility, assertCanBuild, createDraft, updateDraft, submitForReview, myRooms, roomStatusForOwner, getVersionForOwner, logActivity } from './rooms.mjs';
import { saveRoomPng } from './uploads.mjs';
import { rateLimit } from './ratelimit.mjs';

const SUPPORTED = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const sessions = new Map(); // Mcp-Session-Id -> { userId, created, protocol }

const roomContentSchema = {
  type: 'object',
  description: 'Room content following the vibetribe.room/1 template (call get_room_template for the full catalog and an example).',
  properties: {
    profile: { type: 'object', description: 'Public profile: name, tagline, headline, story, category, location, audience, problem, price, metric{label,value,as_of}, primary_link{label,url}, contact{label,url}, featured[], updates[]' },
    room: { type: 'object', description: 'theme{floor,walls,accent,sign,screen}, sign_text, objects[] (catalog type, x, y, rotation, wall, color, label, interaction, url, text)' },
  },
};
const roomRef = { type: 'string', description: 'Room slug or numeric id. Optional: defaults to your only room.' };

const TOOLS = [
  { name: 'whoami', title: 'Who am I linked as', description: 'Shows the linked Vibe Tribe account, membership, listing payment status and whether room building is unlocked.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'get_room_template', title: 'Get room template', description: 'Returns the shared room footprint (12×12 cells), camera, lighting, object catalog, placement rules and a complete example room JSON.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'get_art_guidelines', title: 'Get art guidelines', description: 'Returns the art direction, palette, do/don\'t list and the transparent PNG specification.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'create_room_draft', title: 'Create room draft', description: 'Creates your room as a PRIVATE draft (version 1). Nothing is public until an admin approves it.', inputSchema: { type: 'object', properties: { content: roomContentSchema }, required: ['content'] } },
  { name: 'update_room_draft', title: 'Update room draft', description: 'Deep-merges changes into your newest draft. If the newest version is already approved or submitted, a new private draft version opens and the public version stays unchanged. Arrays (objects, featured, updates) are replaced as a whole. Set replace=true to send the full content.', inputSchema: { type: 'object', properties: { room: roomRef, content: roomContentSchema, replace: { type: 'boolean' } }, required: ['content'] } },
  { name: 'get_room_status', title: 'Get room status', description: 'Lists your room versions, their review status, admin feedback, map location and public link.', inputSchema: { type: 'object', properties: { room: roomRef } }, annotations: { readOnlyHint: true } },
  { name: 'get_room_draft', title: 'Get room draft', description: 'Returns the full JSON of your newest version (or a given version number).', inputSchema: { type: 'object', properties: { room: roomRef, version: { type: 'integer' } } }, annotations: { readOnlyHint: true } },
  { name: 'submit_for_review', title: 'Submit for review', description: 'Sends your newest draft to the admin review queue. The profile must be complete and the room must have a mainframe (or an uploaded PNG).', inputSchema: { type: 'object', properties: { room: roomRef } } },
  { name: 'upload_room_png', title: 'Upload room PNG', description: 'Attaches a transparent 1024×1024 PNG (base64) to your newest draft after validating it (alpha, size, margins, floor alignment).', inputSchema: { type: 'object', properties: { room: roomRef, png_base64: { type: 'string' } }, required: ['png_base64'] } },
  { name: 'get_room_brief_pdf', title: 'Get room brief PDF link', description: 'Returns the download URL of the room brief PDF (footprint, camera, lighting, branding, example JSON, PNG spec).', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
];

function ownRoomRef(db, user, ref) {
  if (ref) return ref;
  const mine = myRooms(db, user.id);
  if (!mine.length) throw new HttpError(404, 'no_room', 'You have no room yet. Call create_room_draft first.');
  return mine[0].room_id;
}

async function callTool(db, cfg, principal, name, args = {}, base) {
  const user = principal.user, actor = principal.actor, source = principal.method === 'mcp' ? 'mcp' : 'api_key';
  switch (name) {
    case 'whoami': {
      const e = eligibility(db, user.id);
      return { account: { username: user.username, display_name: user.display_name }, linked_via: principal.method, member: e.member, listing_paid: e.paid, can_build: e.can_build, rooms: myRooms(db, user.id).map(r => ({ room_id: r.room_id, slug: r.slug, public: r.public })), next_step: !e.member ? `Join at ${base}/account` : !e.paid ? `Complete the simulated $10 listing payment at ${base}/account` : 'Ready: call get_room_template, then create_room_draft.' };
    }
    case 'get_room_template': return roomTemplate();
    case 'get_art_guidelines': return { ...ART_GUIDELINES, png: PNG_SPEC, brief_pdf: `${base}/api/v1/brief.pdf` };
    case 'get_room_brief_pdf': return { url: `${base}/api/v1/brief.pdf`, note: 'Download with the same Bearer token (or signed in on the web). 6 pages: footprint, camera and lighting, branding and catalog, example JSON, PNG spec.' };
    case 'create_room_draft': assertCanBuild(db, user); return createDraft(db, user, args.content, source, actor);
    case 'update_room_draft': assertCanBuild(db, user); return updateDraft(db, user, ownRoomRef(db, user, args.room), args.content, source, actor, { replace: !!args.replace });
    case 'get_room_status': return roomStatusForOwner(db, user, ownRoomRef(db, user, args.room));
    case 'get_room_draft': return getVersionForOwner(db, user, ownRoomRef(db, user, args.room), args.version);
    case 'submit_for_review': assertCanBuild(db, user); return submitForReview(db, user, ownRoomRef(db, user, args.room), actor);
    case 'upload_room_png': {
      assertCanBuild(db, user);
      const b64 = String(args.png_base64 || '').replace(/^data:image\/png;base64,/, '');
      if (b64.length > PNG_SPEC.max_bytes * 1.4) throw new HttpError(413, 'too_large', 'PNG is larger than 4 MB');
      return saveRoomPng(db, cfg, user, ownRoomRef(db, user, args.room), Buffer.from(b64, 'base64'), source, actor);
    }
    default: throw new HttpError(404, 'unknown_tool', `Unknown tool ${name}`);
  }
}

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });

export function registerMcpRoutes(router, db, cfg) {
  const unauthorizedRes = (ctx, msg) => send(ctx.res, 401, rpcError(null, -32001, msg), {
    'content-type': 'application/json',
    'www-authenticate': `Bearer resource_metadata="${cfg.base(ctx.req)}/.well-known/oauth-protected-resource/mcp", scope="rooms"`,
  });

  router.post('/mcp', async (ctx) => {
    const principal = principalFromBearer(db, ctx.req);
    if (!principal) return unauthorizedRes(ctx, 'Link your Vibe Tribe account (OAuth) or send your API key as "Authorization: Bearer vt_key_..."');
    if (principal.invalid) return unauthorizedRes(ctx, 'Token is invalid, expired or revoked');
    rateLimit(principal.rateKey, { capacity: 120, refillPerSec: 2 });
    const msg = await readJson(ctx.req, 8_000_000);
    if (Array.isArray(msg)) return json(ctx.res, rpcError(null, -32600, 'Batching is not supported'), 400);
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      if (msg && msg.jsonrpc === '2.0' && ('result' in msg || 'error' in msg)) { ctx.res.writeHead(202); return ctx.res.end(); }
      return json(ctx.res, rpcError(msg?.id, -32600, 'Invalid JSON-RPC request'), 400);
    }
    const base = cfg.base(ctx.req);
    const isNotification = msg.id === undefined || msg.id === null;
    touchConnection(db, principal);

    if (msg.method === 'initialize') {
      const requested = msg.params?.protocolVersion;
      const protocolVersion = SUPPORTED.includes(requested) ? requested : SUPPORTED[0];
      const sid = randomToken(18);
      sessions.set(sid, { userId: principal.user.id, created: Date.now(), protocol: protocolVersion, client: msg.params?.clientInfo?.name });
      logActivity(db, principal.user.id, principal.actor, 'mcp.initialize', { client: msg.params?.clientInfo });
      return json(ctx.res, rpcResult(msg.id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'vibe-tribe', title: 'Vibe Tribe room builder', version: '0.1.0' },
        instructions: 'Vibe Tribe lets a business open a room in a shared world. Start with whoami to see whether building is unlocked. Then get_room_template, create_room_draft (or update_room_draft) and submit_for_review. Everything stays a private draft until an admin approves it.',
      }), 200, { 'mcp-session-id': sid });
    }
    const sid = ctx.req.headers['mcp-session-id'];
    if (sid && !sessions.has(sid)) return json(ctx.res, rpcError(msg.id, -32001, 'Session expired. Re-initialize.'), 404);
    if (sid && sessions.get(sid).userId !== principal.user.id) return json(ctx.res, rpcError(msg.id, -32001, 'Session belongs to another account'), 403);
    if (isNotification) { ctx.res.writeHead(202); return ctx.res.end(); }

    try {
      switch (msg.method) {
        case 'ping': return json(ctx.res, rpcResult(msg.id, {}));
        case 'tools/list': return json(ctx.res, rpcResult(msg.id, { tools: TOOLS }));
        case 'resources/list': return json(ctx.res, rpcResult(msg.id, { resources: [] }));
        case 'prompts/list': return json(ctx.res, rpcResult(msg.id, { prompts: [] }));
        case 'tools/call': {
          const { name, arguments: args } = msg.params || {};
          if (!TOOLS.some(t => t.name === name)) return json(ctx.res, rpcError(msg.id, -32602, `Unknown tool: ${name}`));
          try {
            const out = await callTool(db, cfg, principal, name, args || {}, base);
            return json(ctx.res, rpcResult(msg.id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out, isError: false }));
          } catch (e) {
            if (!(e instanceof HttpError)) throw e;
            const detail = { error: e.code, message: e.message, ...(e.extra || {}) };
            return json(ctx.res, rpcResult(msg.id, { content: [{ type: 'text', text: JSON.stringify(detail, null, 2) }], structuredContent: detail, isError: true }));
          }
        }
        default: return json(ctx.res, rpcError(msg.id, -32601, `Method not found: ${msg.method}`));
      }
    } catch (e) {
      console.error('[mcp]', e);
      return json(ctx.res, rpcError(msg.id, -32603, 'Internal error'));
    }
  });
  router.get('/mcp', (ctx) => send(ctx.res, 405, 'This server does not offer a server-to-client SSE stream.', { allow: 'POST, DELETE' }));
  router.delete('/mcp', (ctx) => { const sid = ctx.req.headers['mcp-session-id']; if (sid) sessions.delete(sid); ctx.res.writeHead(204); ctx.res.end(); });
}

export { TOOLS, callTool, CATALOG };
