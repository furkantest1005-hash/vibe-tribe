// Pixel Streaming client. The game runs on a remote machine with a GPU (Unreal Engine 5, Pixel Streaming 2 plugin);
// this page only receives its video over WebRTC and sends input back. Nothing Unreal runs in the browser.
//
// Flow: /api/stream/config → POST /api/stream/session (one Unreal instance per visitor, FIFO queue when busy)
//       → load Epic's frontend library → connect to the signalling server → heartbeat every 10 s with the last pose.
// Status values: checking | offline | queued | connecting | live | lost | lib-missing | error
import { post, get, del } from './api.js';

const RESUME_KEY = 'vt.stream.session';

export function createStreamPlayer(container, { onStatus = () => {}, onMessage = () => {} } = {}) {
  const video = document.createElement('div'); video.className = 'stream-video'; container.append(video);
  let session = null, ps = null, hbTimer = 0, connected = false, pose = null, stopped = false, retries = 0, lib = null;
  const status = (s, extra = {}) => onStatus({ state: s, ...extra });

  async function start() {
    stopped = false; status('checking');
    let cfg;
    try { cfg = await get('/api/stream/config'); } catch (e) { return status('error', { message: `Stream config unavailable: ${e.message}` }); }
    if (!cfg.ready) return status('offline', { message: 'No Unreal instance is running for this server yet.', detail: 'An operator sets VT_STREAMERS (already-running streamers) or VT_UE_EXECUTABLE (the packaged game, launched on demand).' });
    if (!cfg.frontend_lib) return status('lib-missing', { message: 'Pixel Streaming frontend library not installed on this server.', detail: 'Install and bundle Epic’s @epicgames-ps/lib-pixelstreamingfrontend package (see Documentation/deployment.md).' });
    try {
      session = await post('/api/stream/session', { resume_id: sessionStorage.getItem(RESUME_KEY) || undefined });
      sessionStorage.setItem(RESUME_KEY, session.session_id);
    } catch (e) { return status('error', { message: e.message }); }
    heartbeat();
    if (session.state === 'queued') status('queued', { position: session.queue_position });
    else await connect(cfg);
  }

  async function heartbeat() {
    clearTimeout(hbTimer);
    if (!session || stopped) return;
    try {
      const prev = session.state;
      session = await post(`/api/stream/session/${session.session_id}/heartbeat`, { connected, pose });
      if (prev === 'queued' && session.state === 'assigned') { const cfg = await get('/api/stream/config'); await connect(cfg); }
      else if (session.state === 'queued') status('queued', { position: session.queue_position });
    } catch (e) {
      if (e.status === 410 || e.status === 404) { sessionStorage.removeItem(RESUME_KEY); session = null; status('lost', { message: 'Your stream slot was released. Reconnect to get a new one.' }); return; }
    }
    hbTimer = setTimeout(heartbeat, session?.heartbeat_ms || 10_000);
  }

  async function connect(cfg) {
    status('connecting', { streamer: session.streamer_id });
    try { lib ||= await import(cfg.frontend_lib.url); }
    catch (e) { return status('lib-missing', { message: 'Could not load the Pixel Streaming frontend library.', detail: e.message }); }
    try {
      const { Config, PixelStreaming } = lib;
      const config = new Config({ useUrlParams: false, initialSettings: {
        ss: session.signalling_url, AutoConnect: true, AutoPlayVideo: true, StartVideoMuted: true, HoveringMouse: true,
        MatchViewportRes: true, SuppressBrowserKeys: true, WaitForStreamer: true, StreamerId: session.streamer_id } });
      ps = new PixelStreaming(config, { videoElementParent: video });
      ps.addEventListener('webRtcConnected', () => { connected = true; retries = 0; status('live', { streamer: session.streamer_id }); heartbeat(); });
      ps.addEventListener('webRtcDisconnected', () => { connected = false; if (!stopped) lost(); });
      ps.addEventListener('webRtcFailed', () => { connected = false; if (!stopped) lost(); });
      ps.addResponseEventListener?.('vt', (raw) => { try { const msg = JSON.parse(raw); if (msg.pose) pose = msg.pose; onMessage(msg); } catch { /* ignore non-JSON */ } });
      // Restore where the player was (map/walk mode, position, open room) once the stream is up.
      if (session.last_pose) ps.addEventListener('webRtcConnected', () => send({ type: 'restore_pose', pose: session.last_pose }), { once: true });
    } catch (e) { status('error', { message: `Pixel Streaming failed to start: ${e.message}` }); }
  }

  function lost() {
    status('lost', { message: 'Connection to the Unreal stream dropped.' });
    if (retries < 3) { retries++; setTimeout(() => { if (!stopped && !connected) reconnect(); }, 1500 * retries); }
  }
  async function reconnect() { try { ps?.disconnect?.(); } catch {} ps = null; video.replaceChildren(); await start(); }

  /** Send a UI interaction to Unreal (handled by the game's Pixel Streaming input component). */
  function send(obj) { if (!ps || !connected) return false; ps.emitUIInteraction(obj); return true; }

  async function stop() {
    stopped = true; clearTimeout(hbTimer);
    try { ps?.disconnect?.(); } catch {} ps = null; connected = false;
    if (session) { try { await del(`/api/stream/session/${session.session_id}`); } catch {} sessionStorage.removeItem(RESUME_KEY); session = null; }
  }
  addEventListener('pagehide', () => { if (session) navigator.sendBeacon?.(`/api/stream/session/${session.session_id}/heartbeat`, new Blob([JSON.stringify({ connected: false, pose })], { type: 'application/json' })); });

  return { start, stop, reconnect, send, get connected() { return connected; }, setMuted(m) { try { ps?.config?.setFlagEnabled?.('StartVideoMuted', m); const v = video.querySelector('video'); if (v) v.muted = m; } catch {} } };
}

/** Touch controls for phones: left thumb stick + action buttons. Sends input to Unreal only while the stream is live. */
export function createTouchControls(root, player) {
  const wrap = document.createElement('div'); wrap.className = 'touch-controls';
  wrap.innerHTML = `<div class="stick" aria-label="Move"><div class="knob"></div></div>
    <div class="actions">
      <button type="button" data-a="interact" aria-label="Interact">E</button>
      <button type="button" data-a="jump" aria-label="Jump">⤒</button>
      <button type="button" data-a="emote" aria-label="Wave">👋</button>
      <button type="button" data-a="toggle_map" aria-label="Map or walk mode">🗺</button>
    </div>`;
  root.append(wrap);
  const stick = wrap.querySelector('.stick'), knob = wrap.querySelector('.knob');
  let id = null, cx = 0, cy = 0, last = 0;
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = () => { id = null; knob.style.transform = ''; player.send({ type: 'move', x: 0, y: 0 }); };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  function move(e) {
    const max = 44; let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); if (d > max) { dx *= max / d; dy *= max / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const now = performance.now(); if (now - last > 50) { last = now; player.send({ type: 'move', x: +(dx / max).toFixed(2), y: +(-dy / max).toFixed(2) }); }
  }
  wrap.querySelectorAll('[data-a]').forEach(b => b.addEventListener('pointerdown', (e) => { e.preventDefault(); player.send({ type: 'action', action: b.dataset.a }); }));
  return { show(v) { wrap.classList.toggle('on', v); }, el: wrap };
}
