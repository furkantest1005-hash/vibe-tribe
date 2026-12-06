// OAuth 2.1 authorization server for MCP account linking:
// RFC 8414 metadata, RFC 9728 protected-resource metadata, RFC 7591 dynamic client registration,
// authorization code + PKCE (S256 only), refresh tokens.
import crypto from 'node:crypto';
import { sha256, randomToken, verifyPassword, createWebSession, userFromCookie } from './auth.mjs';
import { json, html, redirect, readForm, readJson, escapeHtml, bad } from './http.mjs';
import { now } from './db.mjs';
import { logActivity } from './rooms.mjs';

const ACCESS_TTL = 3600, REFRESH_TTL = 30 * 86400, CODE_TTL = 300;

export function oauthMetadata(base) {
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    revocation_endpoint: `${base}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['rooms'],
    service_documentation: `${base}/account`,
  };
}
export function resourceMetadata(base) {
  return { resource: `${base}/mcp`, authorization_servers: [base], scopes_supported: ['rooms'], bearer_methods_supported: ['header'], resource_name: 'Vibe Tribe room builder' };
}

const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)} · Vibe Tribe</title><link rel="stylesheet" href="/assets/site.css"></head><body class="oauth"><main class="card narrow"><p class="kicker">VIBE TRIBE · LINK AN AGENT</p>${body}</main></body></html>`;

function validRedirect(uri) {
  try { const u = new URL(uri); return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) || /^[a-z][a-z0-9+.-]*:$/.test(u.protocol) && !['javascript:', 'data:', 'file:', 'http:'].includes(u.protocol); } catch { return false; }
}

function issueTokens(db, clientId, userId) {
  const access = 'vt_at_' + randomToken(32), refresh = 'vt_rt_' + randomToken(32);
  const ins = db.prepare('INSERT INTO oauth_tokens (token_hash, kind, client_id, user_id, expires_at) VALUES (?, ?, ?, ?, ?)');
  ins.run(sha256(access), 'access', clientId, userId, new Date(Date.now() + ACCESS_TTL * 1000).toISOString());
  ins.run(sha256(refresh), 'refresh', clientId, userId, new Date(Date.now() + REFRESH_TTL * 1000).toISOString());
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL, refresh_token: refresh, scope: 'rooms' };
}

const oauthError = (res, status, error, description) => json(res, { error, error_description: description }, status);

export function registerOAuthRoutes(router, db, cfg) {
  router.get('/.well-known/oauth-authorization-server', (ctx) => json(ctx.res, oauthMetadata(cfg.base(ctx.req)), 200, { 'access-control-allow-origin': '*' }));
  router.get('/.well-known/oauth-authorization-server/*', (ctx) => json(ctx.res, oauthMetadata(cfg.base(ctx.req)), 200, { 'access-control-allow-origin': '*' }));
  router.get('/.well-known/openid-configuration', (ctx) => json(ctx.res, oauthMetadata(cfg.base(ctx.req)), 200, { 'access-control-allow-origin': '*' }));
  router.get('/.well-known/oauth-protected-resource', (ctx) => json(ctx.res, resourceMetadata(cfg.base(ctx.req)), 200, { 'access-control-allow-origin': '*' }));
  router.get('/.well-known/oauth-protected-resource/*', (ctx) => json(ctx.res, resourceMetadata(cfg.base(ctx.req)), 200, { 'access-control-allow-origin': '*' }));

  // RFC 7591 dynamic client registration (public clients, PKCE required)
  router.post('/oauth/register', async (ctx) => {
    const b = await readJson(ctx.req, 20_000);
    const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(String) : [];
    if (!uris.length || uris.length > 10 || !uris.every(validRedirect)) return oauthError(ctx.res, 400, 'invalid_redirect_uri', 'redirect_uris must be https URLs, loopback http URLs or private-use schemes');
    const clientId = 'vtc_' + randomToken(16);
    const name = String(b.client_name || 'MCP client').slice(0, 80);
    db.prepare('INSERT INTO oauth_clients (client_id, client_name, redirect_uris) VALUES (?, ?, ?)').run(clientId, name, JSON.stringify(uris));
    json(ctx.res, { client_id: clientId, client_name: name, redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', client_id_issued_at: Math.floor(Date.now() / 1000) }, 201, { 'access-control-allow-origin': '*' });
  });

  const readAuthParams = (q) => ({
    response_type: q.response_type, client_id: q.client_id, redirect_uri: q.redirect_uri, state: q.state ?? '',
    code_challenge: q.code_challenge, code_challenge_method: q.code_challenge_method, scope: q.scope ?? 'rooms', resource: q.resource ?? '',
  });
  function checkAuthParams(p) {
    const client = p.client_id && db.prepare('SELECT * FROM oauth_clients WHERE client_id = ?').get(p.client_id);
    if (!client) return { fatal: 'Unknown client_id. Your agent must register first.' };
    const uris = JSON.parse(client.redirect_uris);
    if (!uris.includes(p.redirect_uri)) return { fatal: 'redirect_uri does not match the registered client.' };
    if (p.response_type !== 'code') return { client, error: 'unsupported_response_type' };
    if (!p.code_challenge || p.code_challenge_method !== 'S256') return { client, error: 'invalid_request', desc: 'PKCE with S256 is required' };
    return { client };
  }
  const hidden = p => Object.entries(p).map(([k, v]) => `<input type="hidden" name="${k}" value="${escapeHtml(v)}">`).join('');

  function renderAuthorize(ctx, p, client, msg) {
    const user = userFromCookie(db, ctx.req);
    if (!user) {
      return html(ctx.res, page('Sign in', `<h1>Sign in to link <b>${escapeHtml(client.client_name)}</b></h1>
        ${msg ? `<p class="error">${escapeHtml(msg)}</p>` : ''}
        <form method="post" action="/oauth/login" class="stack">${hidden(p)}
          <label>Username or email<input name="login" autocomplete="username" required></label>
          <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
          <button class="btn primary">Sign in</button></form>
        <p class="muted">No account? <a href="/account" target="_blank">Create one</a>, then come back to this tab and refresh.</p>`));
    }
    const csrf = crypto.createHmac('sha256', cfg.secret).update(`${user.id}:${p.client_id}:${p.code_challenge}`).digest('base64url');
    html(ctx.res, page('Link agent', `<h1>Link <b>${escapeHtml(client.client_name)}</b> to your account?</h1>
      <p>Signed in as <b>${escapeHtml(user.display_name)}</b> (@${escapeHtml(user.username)}).</p>
      <p>The agent will be able to read the room template and art guidelines, and to <b>create, update and submit your room as private drafts</b>. It cannot publish anything: an admin reviews every version first.</p>
      <form method="post" action="/oauth/authorize" class="row">${hidden(p)}<input type="hidden" name="csrf" value="${csrf}">
        <button class="btn primary" name="decision" value="approve">Link agent</button>
        <button class="btn" name="decision" value="deny">Cancel</button></form>`));
  }

  router.get('/oauth/authorize', (ctx) => {
    const p = readAuthParams(Object.fromEntries(ctx.url.searchParams));
    const c = checkAuthParams(p);
    if (c.fatal) return html(ctx.res, page('Error', `<h1>Can't link this agent</h1><p class="error">${escapeHtml(c.fatal)}</p>`), 400);
    if (c.error) { const u = new URL(p.redirect_uri); u.searchParams.set('error', c.error); if (c.desc) u.searchParams.set('error_description', c.desc); if (p.state) u.searchParams.set('state', p.state); return redirect(ctx.res, u.toString()); }
    renderAuthorize(ctx, p, c.client);
  });

  router.post('/oauth/login', async (ctx) => {
    const f = await readForm(ctx.req);
    const p = readAuthParams(f);
    const c = checkAuthParams(p);
    if (c.fatal) return html(ctx.res, page('Error', `<p class="error">${escapeHtml(c.fatal)}</p>`), 400);
    const u = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?').get(f.login || '', f.login || '');
    if (!u || !verifyPassword(f.password || '', u.password_hash)) { ctx.req.headers.cookie = ''; return renderAuthorize(ctx, p, c.client, 'Wrong username or password.'); }
    const s = createWebSession(db, u.id);
    const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined));
    ctx.res.writeHead(303, { 'set-cookie': s.cookie, location: `/oauth/authorize?${q}` }); ctx.res.end();
  });

  router.post('/oauth/authorize', async (ctx) => {
    const f = await readForm(ctx.req);
    const p = readAuthParams(f);
    const c = checkAuthParams(p);
    if (c.fatal || c.error) return html(ctx.res, page('Error', `<p class="error">${escapeHtml(c.fatal || c.error)}</p>`), 400);
    const user = userFromCookie(db, ctx.req);
    if (!user) return renderAuthorize(ctx, p, c.client);
    const csrf = crypto.createHmac('sha256', cfg.secret).update(`${user.id}:${p.client_id}:${p.code_challenge}`).digest('base64url');
    if (f.csrf !== csrf) return html(ctx.res, page('Error', '<p class="error">This form expired. Start linking again from your agent.</p>'), 400);
    const back = new URL(p.redirect_uri);
    if (p.state) back.searchParams.set('state', p.state);
    if (f.decision !== 'approve') { back.searchParams.set('error', 'access_denied'); return redirect(ctx.res, back.toString(), 303); }
    const code = randomToken(24);
    db.prepare('INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(sha256(code), p.client_id, user.id, p.redirect_uri, p.code_challenge, p.resource || null, new Date(Date.now() + CODE_TTL * 1000).toISOString());
    logActivity(db, user.id, 'web', 'mcp.authorized', { client: c.client.client_name });
    back.searchParams.set('code', code);
    redirect(ctx.res, back.toString(), 303);
  });

  router.post('/oauth/token', async (ctx) => {
    const ct = ctx.req.headers['content-type'] || '';
    const f = ct.includes('application/json') ? await readJson(ctx.req, 20_000) : await readForm(ctx.req);
    const cors = { 'access-control-allow-origin': '*' };
    if (f.grant_type === 'authorization_code') {
      const row = db.prepare('SELECT * FROM oauth_codes WHERE code_hash = ?').get(sha256(f.code || ''));
      if (!row || row.used_at || row.expires_at < now()) return json(ctx.res, { error: 'invalid_grant', error_description: 'Code is invalid, expired or already used' }, 400, cors);
      if (row.client_id !== f.client_id || row.redirect_uri !== f.redirect_uri) return json(ctx.res, { error: 'invalid_grant', error_description: 'client_id or redirect_uri mismatch' }, 400, cors);
      const challenge = crypto.createHash('sha256').update(String(f.code_verifier || '')).digest('base64url');
      if (challenge !== row.code_challenge) return json(ctx.res, { error: 'invalid_grant', error_description: 'PKCE verification failed' }, 400, cors);
      db.prepare('UPDATE oauth_codes SET used_at = ? WHERE code_hash = ?').run(now(), row.code_hash);
      return json(ctx.res, issueTokens(db, row.client_id, row.user_id), 200, cors);
    }
    if (f.grant_type === 'refresh_token') {
      const row = db.prepare("SELECT * FROM oauth_tokens WHERE token_hash = ? AND kind = 'refresh'").get(sha256(f.refresh_token || ''));
      if (!row || row.revoked_at || row.expires_at < now() || (f.client_id && f.client_id !== row.client_id)) return json(ctx.res, { error: 'invalid_grant' }, 400, cors);
      db.prepare('UPDATE oauth_tokens SET revoked_at = ? WHERE token_hash = ?').run(now(), row.token_hash); // rotate
      return json(ctx.res, issueTokens(db, row.client_id, row.user_id), 200, cors);
    }
    json(ctx.res, { error: 'unsupported_grant_type' }, 400, cors);
  });

  router.post('/oauth/revoke', async (ctx) => {
    const f = await readForm(ctx.req);
    db.prepare('UPDATE oauth_tokens SET revoked_at = ? WHERE token_hash = ?').run(now(), sha256(f.token || ''));
    json(ctx.res, {}, 200);
  });
  void bad;
}
