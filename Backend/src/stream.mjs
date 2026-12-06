// Pixel Streaming session broker.
//
// One Unreal render instance = one streamer id = one player. The Wilbur signalling server can host many streamers;
// each browser gets its own streamer so visitors never share input. The broker:
//   * keeps a pool of streamer slots (static list, or Unreal processes it launches itself),
//   * assigns a free slot per browser session (FIFO queue when the pool is full),
//   * expects a heartbeat every 10 s and reclaims a slot 45 s after the last one,
//   * remembers the last pose (position, map/walk mode, selected room) so a reconnect restores the player.
//
// Configuration (env):
//   VT_SIGNALLING_URL   ws URL of the signalling server players connect to (default ws://localhost:8080)
//   VT_STREAMERS        comma list of streamer ids already running (e.g. "vt-1,vt-2")
//   VT_UE_EXECUTABLE    path to the packaged VibeTribe.exe. If set, the broker launches one instance per slot.
//   VT_UE_SLOTS         max instances to launch (default 2 on one RTX-class GPU)
//   VT_STREAMER_URL     ws URL Unreal instances use to reach signalling (default ws://localhost:8888)
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { json, readJson, bad, notFound, HttpError } from './http.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { now, BACKEND_ROOT } from './db.mjs';

const HEARTBEAT_MS = 10_000, RECLAIM_MS = 45_000;

/** URL of Epic's Pixel Streaming frontend library if it is installed in Web/node_modules (its ESM entry from package.json), else null. */
const PS_LIB_NAMES = ['@epicgames-ps/lib-pixelstreamingfrontend-ue5.6', '@epicgames-ps/lib-pixelstreamingfrontend-ue5.5'];
function frontendLib() {
  // Preferred: a self-contained browser bundle (see Documentation/deployment.md, "Pixel Streaming frontend").
  const bundle = path.resolve(BACKEND_ROOT, '..', 'Web', 'frontend', 'assets', 'vendor', 'pixelstreaming.bundle.js');
  if (fs.existsSync(bundle)) return { name: 'bundle', version: null, url: '/assets/vendor/pixelstreaming.bundle.js' };
  const root = path.resolve(BACKEND_ROOT, '..', 'Web', 'node_modules');
  for (const name of PS_LIB_NAMES) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(root, name, 'package.json'), 'utf8'));
      const entry = pkg.module || (typeof pkg.exports?.['.'] === 'object' ? pkg.exports['.'].import || pkg.exports['.'].default : null);
      if (entry) return { name, version: pkg.version, url: `/vendor/${name}/${entry.replace(/^\.\//, '')}` };
    } catch { /* not installed */ }
  }
  return null;
}

export function createStreamBroker(db) {
  const signallingUrl = process.env.VT_SIGNALLING_URL || 'ws://localhost:8080';
  const exe = process.env.VT_UE_EXECUTABLE || '';
  const maxSlots = Number(process.env.VT_UE_SLOTS || 2);
  const slots = new Map(); // streamerId -> { id, sessionId|null, proc|null, launchedAt }
  for (const id of (process.env.VT_STREAMERS || '').split(',').map(s => s.trim()).filter(Boolean)) slots.set(id, { id, sessionId: null, proc: null });
  const queue = [];

  function launch(id) {
    const args = [`-PixelStreamingURL=${process.env.VT_STREAMER_URL || 'ws://localhost:8888'}`, `-PixelStreamingID=${id}`, '-RenderOffScreen', '-ForceRes', '-ResX=1600', '-ResY=900', '-AudioMixer', '-Unattended', '-AllowPixelStreamingCommands'];
    const proc = spawn(exe, args, { stdio: 'ignore', windowsHide: true });
    proc.on('exit', () => { const s = slots.get(id); if (s) { s.proc = null; if (s.sessionId) markClosed(s.sessionId); slots.delete(id); } });
    return proc;
  }
  function markClosed(sessionId) { db.prepare("UPDATE player_sessions SET state = 'closed' WHERE id = ?").run(sessionId); }

  function freeSlot() {
    for (const s of slots.values()) if (!s.sessionId) return s;
    if (exe && slots.size < maxSlots) {
      const id = `vt-${crypto.randomBytes(3).toString('hex')}`;
      const s = { id, sessionId: null, proc: null, launchedAt: Date.now() };
      slots.set(id, s); s.proc = launch(id);
      return s;
    }
    return null;
  }

  function assign(sessionId) {
    const s = freeSlot();
    if (!s) return null;
    s.sessionId = sessionId;
    db.prepare("UPDATE player_sessions SET streamer_id = ?, state = 'assigned', heartbeat_at = ? WHERE id = ?").run(s.id, now(), sessionId);
    return s;
  }
  function release(sessionId) {
    for (const s of slots.values()) if (s.sessionId === sessionId) {
      s.sessionId = null;
      if (s.proc) { s.proc.kill(); slots.delete(s.id); }
    }
    markClosed(sessionId);
    while (queue.length) { const next = queue.shift(); if (!assign(next)) { queue.unshift(next); break; } }
  }

  setInterval(() => {
    const cutoff = new Date(Date.now() - RECLAIM_MS).toISOString();
    for (const row of db.prepare("SELECT id FROM player_sessions WHERE state != 'closed' AND heartbeat_at < ?").all(cutoff)) {
      const qi = queue.indexOf(row.id); if (qi >= 0) queue.splice(qi, 1);
      release(row.id);
    }
  }, 5_000).unref();

  const view = (row) => {
    const pos = row.state === 'queued' ? queue.indexOf(row.id) + 1 : 0;
    return { session_id: row.id, state: row.state, streamer_id: row.streamer_id, signalling_url: signallingUrl, queue_position: pos || null, heartbeat_ms: HEARTBEAT_MS, last_pose: row.last_pose ? JSON.parse(row.last_pose) : null, pool: { slots: slots.size, launchable: exe ? maxSlots : 0, configured: slots.size > 0 || !!exe } };
  };
  const own = (ctx, id) => {
    const row = db.prepare('SELECT * FROM player_sessions WHERE id = ?').get(id);
    if (!row) throw notFound('Session not found');
    // Ownership: the session id itself is a 128-bit secret held by the browser tab. Logged-in sessions also bind to the user.
    if (row.user_id && ctx.user?.id !== row.user_id) throw new HttpError(403, 'forbidden', 'This stream session belongs to someone else');
    return row;
  };

  return {
    onlineCount: () => db.prepare("SELECT COUNT(*) AS n FROM player_sessions WHERE state IN ('assigned','connected') AND heartbeat_at > ?").get(new Date(Date.now() - RECLAIM_MS).toISOString()).n,
    attach() {},
    register(r) {
      r.get('/api/stream/config', (ctx) => json(ctx.res, { signalling_url: signallingUrl, pool: { static_streamers: [...slots.keys()].length, launcher: !!exe, max_slots: exe ? maxSlots : slots.size }, ready: slots.size > 0 || !!exe, frontend_lib: frontendLib() }));
      // Create or resume (pass resume_id to reconnect to the same slot and pose).
      r.post('/api/stream/session', async (ctx) => {
        const b = await readJson(ctx.req);
        if (b.resume_id) {
          const row = db.prepare('SELECT * FROM player_sessions WHERE id = ?').get(String(b.resume_id));
          if (row && row.state !== 'closed' && (!row.user_id || row.user_id === ctx.user?.id)) {
            db.prepare('UPDATE player_sessions SET heartbeat_at = ? WHERE id = ?').run(now(), row.id);
            return json(ctx.res, view(db.prepare('SELECT * FROM player_sessions WHERE id = ?').get(row.id)));
          }
        }
        const id = crypto.randomBytes(16).toString('hex');
        db.prepare("INSERT INTO player_sessions (id, user_id, state, last_pose) VALUES (?, ?, 'queued', ?)").run(id, ctx.user?.id ?? null, b.last_pose ? JSON.stringify(b.last_pose) : null);
        if (!assign(id)) queue.push(id);
        json(ctx.res, view(db.prepare('SELECT * FROM player_sessions WHERE id = ?').get(id)), 201);
      });
      r.post('/api/stream/session/:id/heartbeat', async (ctx) => {
        const row = own(ctx, ctx.params.id);
        if (row.state === 'closed') throw new HttpError(410, 'closed', 'Session closed. Start a new one.');
        const b = await readJson(ctx.req, 20_000);
        const state = b.connected && row.state === 'assigned' ? 'connected' : row.state;
        if (b.pose && typeof b.pose !== 'object') throw bad('pose must be an object');
        db.prepare('UPDATE player_sessions SET heartbeat_at = ?, state = ?, last_pose = COALESCE(?, last_pose) WHERE id = ?').run(now(), state, b.pose ? JSON.stringify(b.pose).slice(0, 4000) : null, row.id);
        json(ctx.res, view(db.prepare('SELECT * FROM player_sessions WHERE id = ?').get(row.id)));
      });
      r.delete('/api/stream/session/:id', (ctx) => { own(ctx, ctx.params.id); const qi = queue.indexOf(ctx.params.id); if (qi >= 0) queue.splice(qi, 1); release(ctx.params.id); json(ctx.res, { ok: true }); });
    },
  };
}
