// Entry page: intro → world. The world here is the WEB VERSION (three.js, drawn in this browser).
// The Unreal Engine build is a separate mode reached through Pixel Streaming (video from a server).
// Deep links /vibe/p/<slug> open a member profile directly.
import { get, post, h, $, fill, toast, errText } from './api.js';
import { playIntro } from './intro.js';
import { createWorld, eventState } from './game/world.js';
import { DEFAULT_OUTFIT, ROLE_LOOKS } from './game/character.js';
import { pixelCanvas } from './game/pixelfont.js';
import { createStreamPlayer, createTouchControls } from './stream-player.js';
import { renderProfile } from './profile.js';
import * as audio from './audio.js';
import * as P from './game/progress.js';
import * as GUI from './gui.js';
import { BREEDS, BREED_KEYS } from './game/dog.js';
import { createSpace } from './game/systems/space.js';
import { createWeather } from './game/systems/weather.js';
import { createSea } from './game/systems/sea.js';
import { createDogs } from './game/systems/dogs.js';
import { createHeli } from './game/systems/heli.js';
import { createMapTools } from './game/systems/maptools.js';
import { qrSvg } from './qr.js';
import { createTown } from './game/systems/town.js';
import { createMaker } from './game/systems/maker.js';
import { createAtlas } from './game/systems/atlas.js';
import { createFx } from './game/systems/fx.js';
import { createVessels } from './game/systems/vessels.js';
import { createDispatch } from './game/systems/dispatch.js';
import { createDirectory } from './mapdir.js';
import { playFilm } from './showcase.js';
import { createIdle } from './idle.js';
import { createTutorial } from './tutorial.js';
import { createFightPad } from './fightpad.js';
import { openMemory, openCpr } from './minigames.js';
import { openAdminGate } from './admin_os.js';
import { openRoomApp } from './room_apps.js';
let idle = null, tut = null;

const app = $('#app');
let mySlugs = new Set();
/** rough travel time on foot (walk 5.6 m/s, sprint 10.5 m/s; straight-line distance, bridges can add a little) */
const etaText = (d) => { const f = (s) => s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`; return `≈ ${f(d / 5.6)} walk · ${f(d / 10.5)} sprint`; };
let me = { user: null }, data = null, W = null, player = null, streamTouch = null, S = null;
let view = 'world', streamState = { state: 'checking' };
const els = {};
const params = new URLSearchParams(location.search);
// test aid: ?timerloop drives frames with timers (for automated checks in a hidden browser tab, where rAF does not run)
if (params.has('timerloop')) window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
const ISLANDS = ['review', 'adminhq', 'dock', 'light', 'beach', 'airport', 'festival', 'forest', 'farm', 'cape', 'cove', 'maker', 'prison', 'marina', 'ember', 'lotus'];
// position goals on the new islands (hot springs, hedge maze centre)
setInterval(() => { if (!W || W.mode !== 'walk') return; const ex = W.gen?.extra || {}, p = W.playerPos(); for (const [qid, s] of [['springs', ex.springs], ['maze', ex.mazeCenter]]) if (s && Math.hypot(p.x - s.x, p.z - s.z) < s.r && P.qs(qid).state === 'active') { P.progress(qid); paintQuests(); } }, 500);
const coarse = () => matchMedia('(pointer: coarse)').matches;

// ------------------------------------------------------------------ outfit (member avatar + what you wear from the shop)
const baseOutfit = () => ({ ...DEFAULT_OUTFIT, ...(me.character || {}) });
const curOutfit = () => ({ ...baseOutfit(), ...(P.save.outfit || {}) });
function setOutfit(patch) { P.save.outfit = patch ? { ...(P.save.outfit || {}), ...patch } : null; P.persist(); W.setOutfit(curOutfit()); if (patch) P.unlock('dresser'); }

async function boot() {
  [me, data] = await Promise.all([get('/api/me').catch(() => ({ user: null })), get('/api/world')]);
  if (me.user) get('/api/rooms/mine').then(r => { mySlugs = new Set((Array.isArray(r) ? r : r.rooms || []).map(x => x.slug)); }).catch(() => {});
  if (data?.my_preview?.length) {
    const bySlug = new Map((data.rooms || []).map(r => [r.slug, r]));
    for (const pr of data.my_preview) bySlug.set(pr.slug, pr);
    data.rooms = [...bySlug.values()];
    const occ = new Set(data.rooms.map(r => `${r.gx},${r.gy}`));
    if (data.free_cells) data.free_cells = data.free_cells.filter(c => !occ.has(`${c.gx},${c.gy}`));
  }
  buildShell();
  W = createWorld(els.worldLayer, {
    world: data, outfit: curOutfit(),
    onSelect: (room, obj) => (room ? showRoomCard(room, obj) : obj?.kind ? showCivicCard(obj) : hideCard()),
    onHover: showMapHover,
    onPlot: showPlotCard, onDistrict: showDistrict, onProximity: paintPrompts,
    onTalk, onEnter: () => {}, onStep, onSound, onCoin, onPickup, onItem, onRideEnd, onInside, onEvent, onMode: () => setModeUi(),
    onNpcLine: (text, role) => audio.speak?.(text, role),
    onAmbience: (a) => audio.ambience(mixAmbience(a)),
  });
  window.__vt = W; // handy for debugging in the console
  window.__audio = audio;
  if (data?.world_edits) {
    W.applyWorldEdits?.(data.world_edits);
    if (data.world_edits.settings?.announcement?.message) {
      setTimeout(() => toast(`📢 ${data.world_edits.settings.announcement.message}`, 6000), 1500);
    }
  }
  S = startSystems(); W.S = S;
  W.setCoinState(P.save.coinState); W.setPickupsTaken(P.save.pickups);
  GUI.initGui({ W, layer: els.devices, data: () => data, me, openProfile, walkTo: (slug) => { if (W.inside) W.exitInside(); W.walkTo(slug); setModeUi(); }, setOutfit, outfit: curOutfit, baseOutfit, travel, setNight, onChange: () => { paintRail(); paintPrompts(); } });
  paintRail(); paintHud();
  const deep = location.pathname.match(/^\/vibe\/p\/([^/]+)\/?$/);
  const focusSlug = params.get('focus');
  // a shared link (brief p.6): the map opens centred on that room, with its profile on top
  if (deep || params.has('skip')) {
    enter(true);
    if (deep) { W.setMode('map', { instant: true }); setModeUi(); openProfile(decodeURIComponent(deep[1]), { push: false }); }
    else if (focusSlug) {
      const targetRoom = data?.rooms?.find(r => r.slug === focusSlug);
      if (targetRoom) { W.setMode('map', { instant: true }); setModeUi(); W.focusRoom(focusSlug); showRoomCard(targetRoom); }
    }
  }
  else { els.hud.classList.add('hidden'); playIntro({ root: document.body, world: W, onStart: (o) => { enter(false); if (o?.film) setTimeout(() => islandFilm('intro'), 1200); } }); }
  addEventListener('popstate', () => {
    const m = location.pathname.match(/^\/vibe\/p\/([^/]+)/);
    if (m) openProfile(decodeURIComponent(m[1]), { push: false }); else closeOverlay({ push: false });
  });
  P.onCoins((n, why) => { paintCoins(n); if (P.save.earned >= 100) P.unlock('hundred'); });
  P.onQuest((id, what) => { paintQuests(); if (what === 'ready') { audio.sfx.notify(); celebrate('QUEST READY', `${P.questById(id).title}: go back to ${P.questById(id).who}`); } if (what === 'done' && P.QUESTS.filter(q => P.qs(q.id).state === 'done').length >= 5) P.unlock('questor'); });
  P.onAch((a) => { audio.sfx.quest(); celebrate('ACHIEVEMENT', `${a.title}${a.reward ? ` · +${a.reward} coins` : ''}`); });
  P.onLog(() => paintRail());
  setInterval(poll, 500);
}

// ------------------------------------------------------------------ world v4 systems (space, weather, sea, dogs, helicopters, town life, maker, atlas, fx)
function startSystems() {
  const game = {
    audio, P,
    reward(n, text, title) { if (n) { P.addCoins(n, 'reward'); coinPop(n); } if (title) celebrate(title, text || ''); else if (text) toast(text); },
    unlock: (id) => P.unlock(id), progress: (id, key) => P.progress(id, key), message: (who, text) => P.message(who, text),
    dialog, toast, outfit: curOutfit, drawMap: GUI.drawMap,
    setInput: (on) => W.setInput(on),
    openProfile: (slug) => openProfile(slug),
    setWaypoint: (wp) => { GUI.setWaypoint(wp); paintQuests(); },
    closeAll: () => { hideDialogue(); hideCard(); GUI.closeDevice(true); },
    onLaunch: () => { P.progress('launch'); P.unlock('astronaut'); setModeUi(); },
    onHome: () => { setModeUi(); },
    onTravel: () => { P.unlock('atlas'); setModeUi(); },
  };
  const out = {}, make = { fx: createFx, weather: createWeather, sea: createSea, dogs: createDogs, heli: createHeli, town: createTown, maker: createMaker, atlas: createAtlas, space: createSpace, vessels: createVessels, dispatch: createDispatch, maptools: (core) => createMapTools(core) };
  for (const [k, fn] of Object.entries(make)) { try { out[k] = fn(W.core, game); } catch (e) { console.error(`system ${k} failed to start`, e); } }
  return out;
}
function mixAmbience(a) {
  if (!S || !a) return a;
  const ext = W.mode === 'ext' ? W.core.ext : null;
  if (ext && !ext.world) return a;
  const o = { ...a };
  if (o.rain == null && S.weather) o.rain = S.weather.ambience().rain;
  if (o.falls == null && S.fx) o.falls = S.fx.fallsDist();
  return o;
}
const inExt = () => W?.mode === 'ext';

// ------------------------------------------------------------------ shell
function buildShell() {
  els.worldLayer = h('div', { class: 'layer world-layer' });
  els.streamLayer = h('div', { class: 'layer stream-layer off' });
  els.dialog = h('div', { class: 'dialog hidden', role: 'dialog', 'aria-live': 'polite' });
  els.card = h('div', { class: 'side-card hidden' });
  els.menu = h('div', { class: 'menu hidden', role: 'menu' });
  els.district = h('div', { class: 'district', 'aria-live': 'polite' });
  els.prompts = h('div', { class: 'prompts' });
  els.debug = h('div', { class: 'debug hidden' });
  els.status = h('div', { class: 'status-card hidden', role: 'status' });
  els.devices = h('div', { class: 'devices' });
  els.banner = h('div', { class: 'ev-banner hidden', role: 'status' });
  els.where = h('div', { class: 'where hidden' });
  els.emotes = h('div', { class: 'emote-wheel hidden', role: 'menu', 'aria-label': 'Emotes' });
  els.coins = h('button', { class: 'pill coins', type: 'button', title: 'Wallet (game coins, no real money)', onclick: () => GUI.openPhone('wallet') }, h('span', { class: 'cn' }, '🪙'), h('b', {}, String(P.save.coins)));
  els.mini = h('canvas', { class: 'minimap', width: 300, height: 300, role: 'button', tabindex: 0, 'aria-label': 'Minimap: open the map', onclick: () => GUI.openPhone('map') });
  const u = me.user;
  els.modeSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'View' },
    h('button', { type: 'button', 'data-m': 'walk', onclick: () => setMode('walk') }, 'Walk'),
    h('button', { type: 'button', 'data-m': 'map', onclick: () => setMode('map') }, 'World map'));
  els.clock = h('button', { class: 'pill clock hide-sm', type: 'button', title: 'Game time (one game hour per real minute). Click: day / night', onclick: toggleDay });
  els.menuBtn = h('button', { class: 'sq', 'aria-label': 'Menu', 'aria-haspopup': 'menu', onclick: (e) => { e.stopPropagation(); els.menu.classList.toggle('hidden'); audio.sfx.click(); } }, '☰');
  const acct = u ? h('a', { class: 'pill', href: '/account', title: 'Your account' }, h('span', { class: 'ava' }, (u.display_name || u.username)[0].toUpperCase()), h('span', { class: 'nm hide-sm' }, u.display_name || u.username))
    : h('a', { class: 'pill dark', href: '/account' }, 'Sign in');
  els.mute = h('button', { class: 'sq', 'aria-label': 'Sound on or off', title: 'Sound', onclick: toggleSound });
  els.sun = h('button', { class: 'sq', 'aria-label': 'Day or night', title: 'Day / night', onclick: toggleDay });
  els.phone = h('button', { class: 'sq', 'aria-label': 'Phone', title: 'Phone (P)', onclick: () => GUI.openPhone() }, '📱', h('span', { class: 'badge num hidden' }));
  els.emoteBtn = h('button', { class: 'sq', 'aria-label': 'Emotes', title: 'Emotes (1–9)', onclick: (e) => { e.stopPropagation(); toggleEmotes(); } }, '😀');
  els.home = h('button', { class: 'sq', 'aria-label': 'Back to Tribe Square', title: 'Back to Tribe Square', onclick: () => { if (W.mode === 'map') W.home(); else travel('main'); audio.sfx.click(); } }, '📍');
  els.mapBtn = h('button', { class: 'sq', 'aria-label': 'Toggle world map', title: 'World map (M)', onclick: () => setMode(W.mode === 'map' ? 'walk' : 'map') }, '🗺');
  els.bizBtn = h('button', { class: 'sq', 'aria-label': 'Island businesses', title: 'Island businesses (I)', onclick: (e) => { e.stopPropagation(); idle?.open(); } }, '💼');
  els.streamBtn = h('button', { class: 'sq', 'aria-label': 'Unreal Engine stream', title: 'Unreal Engine stream', onclick: toggleStream }, '📺', h('span', { class: 'badge' }));
  els.quests = h('section', { class: 'quests', 'aria-label': 'Side quests' });
  els.mapTip = h('div', { class: 'hidden', style: 'position:fixed;z-index:25;pointer-events:none;background:rgba(20,26,36,.92);color:#fff;border:2px solid #FFFFFF;border-radius:10px;padding:6px 10px;font:700 12px system-ui;box-shadow:0 8px 22px rgba(0,0,0,.4);max-width:240px' });
  els.mapctl = h('div', { class: 'mapctl hidden' },
    h('button', { class: 'sq', title: 'Zoom in', 'aria-label': 'Zoom in', onclick: () => W.zoom(1.25) }, '+'),
    h('button', { class: 'sq', title: 'Zoom out', 'aria-label': 'Zoom out', onclick: () => W.zoom(0.8) }, '−'),
    h('button', { class: 'sq', title: 'Rotate left', 'aria-label': 'Rotate map left', onclick: () => W.rotateMap?.(-Math.PI / 4) }, '⟲'),
    h('button', { class: 'sq', title: 'Rotate right', 'aria-label': 'Rotate map right', onclick: () => W.rotateMap?.(Math.PI / 4) }, '⟳'),
    h('button', { class: 'sq', title: 'Center on player', 'aria-label': 'Center on player', onclick: () => W.mapMe?.() }, '◎'),
    h('button', { class: 'sq', title: 'Centre the map', 'aria-label': 'Centre the map', onclick: () => W.home() }, '⌂'),
    h('button', { class: 'sq', title: 'Measure: click two points on the map', 'aria-label': 'Measure distance', onclick: (e) => { const on = S?.maptools?.measure(); e.currentTarget.classList.toggle('on', !!on); toast(on ? 'Measure: click two points on the map' : 'Measure off'); } }, '📏'),
    h('button', { class: 'sq', title: 'Growth view: votes needed for each next floor', 'aria-label': 'Growth view', onclick: (e) => { const on = S?.maptools?.growth(); e.currentTarget.classList.toggle('on', !!on); toast(on ? 'Growth view: green ghosts show each room\'s next floor' : 'Growth view off'); } }, '📈'),
    h('button', { class: 'sq', title: 'Save a PNG of this map view', 'aria-label': 'Map screenshot', onclick: () => { const url = W.snapshot(); const a = document.createElement('a'); a.href = url; a.download = `vibe-tribe-map-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`; a.click(); toast('Map image saved'); } }, '📷'),
    h('button', { class: 'sq', title: 'Open 2D-in-3D Atlas', 'aria-label': 'Open 2D-in-3D Atlas', onclick: () => { setMode('walk'); S?.atlas?.open(); } }, '🌐'),
    h('button', { class: 'sq', title: 'Guided Tour (Random Room)', 'aria-label': 'Guided Tour', onclick: () => { const rooms = data?.rooms || []; if (rooms.length) { const r = rooms[Math.floor(Math.random() * rooms.length)]; S?.atlas?.travel ? S.atlas.travel({ name: r.name, x: W.buildings.find(b => b.room.slug === r.slug)?.x ?? 0, z: (W.buildings.find(b => b.room.slug === r.slug)?.z ?? 0) + 8, face: 0 }) : W.walkTo(r.slug); } } }, '🧭'));
  els.touch = buildTouch();
  const readyToBuild = !!(me.eligibility?.connected || me.rooms?.length);
  els.hud = h('div', { class: 'hud' },
    h('div', { class: 'hud-tl' },
      h('a', { class: 'pill logo', href: '/?skip=1', title: 'Vibe Tribe' }, h('span', { class: 'gem' }, '◆'), pixelCanvas('VIBE TRIBE', 3, { color: '#1F2630', shadow: null })),
      els.modeSeg,
      h('button', { type: 'button', class: 'pill dark', id: 'adminHudBtn', title: 'Admin Command OS (Admin username + password required)', onclick: () => openAdminGate({ me, onMeUpdate: (nextMe) => { me = nextMe; }, W, data, setModeUi, travel, setNight }) }, '🛡️ Admin')),
    h('div', { class: 'hud-tr' }, els.coins, h('a', { class: 'pill lime hide-md', href: readyToBuild ? '/builder' : '/account', title: readyToBuild ? 'Open the 3D Room Builder' : 'Join, pay the simulated $10 permit, build your room' }, me.rooms?.length ? '✦ Edit my room' : readyToBuild ? '✦ Room Builder' : '+ Open a room'), acct, els.clock, h('div', { style: 'position:relative' }, els.menuBtn, els.menu)),
    h('nav', { class: 'rail', 'aria-label': 'Quick actions' }, els.mute, els.sun, els.phone, els.emoteBtn, els.bizBtn, els.home, els.mapBtn, els.streamBtn),
    els.emotes, els.quests, els.district, els.prompts, els.mapctl, els.mapTip, els.card, els.debug, els.touch, els.banner, els.where, els.mini,
    h('div', { class: 'web-badge' }, 'Web version · three.js in your browser'));
  fill(app, h('div', { class: 'shell' }, h('main', { class: 'stage', 'aria-label': 'Vibe Tribe world' }, els.worldLayer, els.streamLayer, els.status, els.dialog), els.hud, els.devices));
  addEventListener('click', () => { els.menu.classList.add('hidden'); els.emotes.classList.add('hidden'); });
  addEventListener('keydown', onKey);
  paintMenu(); paintQuests(); tickClock(); setInterval(tickClock, 1000);
  audio.onChange(paintRail);
  if (params.has('debug')) els.debug.classList.remove('hidden');
  setInterval(() => { if (!els.debug.classList.contains('hidden') && W) { const s = W.stats(); els.debug.textContent = `${s.fps} fps · ${s.calls} calls · ${(s.tris / 1000).toFixed(0)}k tris · ${s.npcs} npcs · ${s.quality} · res ${s.res} · h ${s.hour}`; } }, 500);
  let mmAcc = 0; const mm = (t) => { requestAnimationFrame(mm); if (t - mmAcc < 100 || !W || els.mini.hidden || W.mode === 'map' || W.mode === 'cine') return; mmAcc = t; if (W.inside) return; const p = W.playerPos(); GUI.drawMap(els.mini, { cx: p.x, cz: p.z, span: 220, round: true, detail: true, live: eventState().live }); }; requestAnimationFrame(mm);
}

function enter(skipped) {
  els.hud.classList.remove('hidden');
  if (skipped) { W.setMode('walk', { instant: true }); W.teleport(0, 17, Math.PI, 0); W.setInput(true); }
  setModeUi();
  player = createStreamPlayer(els.streamLayer, { onStatus: onStream, onMessage: onUnrealMessage });
  streamTouch = createTouchControls(els.streamLayer, player);
  player.start();
  if (audio.unlocked() && !audio.settings.muted) audio.music(true);
  showHint(); P.unlock('first-steps');
  if (!window.__fpad) try { window.__fpad = createFightPad({ W, h, parent: els.hud, touch: coarse() }); } catch (e) { console.error('fightpad', e); }
  if (!idle) try { idle = createIdle({ P, h, toast, audio, coinPop, onBuy: (b, lvl, perMin) => { if (lvl === 1) P.progress('starter', b.id); if (perMin >= 15) P.progress('tycoon'); paintQuests(); } }); window.__idle = idle; } catch (e) { console.error('idle', e); }
  if (!tut) {
    tut = createTutorial({ W, h, P, toast, audio, coinPop, touch: coarse(), isDialogOpen: () => !els.dialog.classList.contains('hidden'), isPhoneOpen: () => GUI.deviceOpen(), isIdleOpen: () => !!idle?.isOpen, isFilm: () => !!film });
    window.__tut = tut;
    if (!tut.done && !location.pathname.startsWith('/vibe/p/')) setTimeout(() => tut.start(), skipped ? 800 : 1600);
  }
  if (!P.save.log.length) P.message('TOUR GUIDE', 'Welcome! Find me by the fountain in Tribe Square. Press P any time to open your phone.');
}

// ------------------------------------------------------------------ modes
function setMode(m) {
  if (view === 'stream') setView('world');
  hideDialogue(); hideCard(); GUI.closeDevice(true);
  W.setMode(m); setModeUi(); audio.sfx.click();
}
function setModeUi() {
  if (!W) return;
  const m = W.mode;
  els.modeSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
  els.mapBtn.setAttribute('aria-pressed', String(m === 'map'));
  els.mapctl.classList.toggle('hidden', m !== 'map');
  if (m === 'map' && !els.dir && data) { els.dir = createDirectory({ W, data: () => data, h, toast, audio, onPick: (r, b) => { if (r) showRoomCard(r, b); else hideCard(); } }); els.hud.append(els.dir.el); }
  els.dir?.show(m === 'map');
  if (m !== 'map') els.mapTip?.classList.add('hidden');
  const inSpace = m === 'ext' && S?.space && S.space.phase !== 'idle';
  const fullExt = m === 'ext' && (!W.core?.ext?.world || inSpace);
  els.mini.hidden = m === 'map' || m === 'inside' || view === 'stream' || fullExt;
  els.touch.classList.toggle('on', (m === 'walk' || m === 'inside') && view === 'world' && coarse());
  els.quests.classList.toggle('hidden', m === 'map' || m === 'ext');
  els.banner.classList.toggle('gone', m === 'ext');
  els.hud.classList.toggle('ext', m === 'ext');
  paintWhere(); paintPrompts(); showHint();
}
function paintWhere() {
  const m = W.mode;
  if (m === 'inside' && W.inside) { fill(els.where, h('span', { class: 'nm' }, pixelCanvas(W.inside.name.slice(0, 24), 2, { color: '#FFFFFF', shadow: null })), h('button', { class: 'pill lime', type: 'button', onclick: () => W.exitInside() }, '⟵ Outside')); els.where.classList.remove('hidden'); }
  else if (m === 'ride' && W.ride) { const k = W.ride.kind; fill(els.where, h('span', { class: 'nm' }, pixelCanvas({ ferry: 'ON THE FERRY', flight: 'SCENIC FLIGHT', balloon: 'BALLOON RIDE', wheel: 'BIG WHEEL' }[k] || 'RIDE', 2, { color: '#FFFFFF', shadow: null })), h('button', { class: 'pill', type: 'button', onclick: () => W.endRide() }, k === 'ferry' ? 'Skip to the pier' : 'Get off')); els.where.classList.remove('hidden'); }
  else els.where.classList.add('hidden');
}
function showHint() {
  const m = W?.mode;
  const txt = m === 'map' ? 'Drag to move · scroll to zoom · click a building or a green plot'
    : m === 'ride' ? 'Drag to look around · Esc to get off'
    : m === 'ext' ? ''
    : coarse() ? 'Stick to walk · drag to look · E talk · F use'
    : 'WASD walk · Shift run · Space jump (twice: flip) · E talk · F use · R punch · P phone · 1–9 emotes';
  els.hintText = txt; paintPrompts();
}

// ------------------------------------------------------------------ HUD bits
function tickClock() { if (!W) return; const hr = Number(W.hour) || 0, hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60); fill(els.clock, (W.night ? '☾ ' : '☀ ') + `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`); paintBanner(); }
function paintRail() {
  if (!els.mute) return;
  els.mute.textContent = !audio.unlocked() || audio.settings.muted ? '🔇' : '🔊';
  els.sun.textContent = W?.night ? '☾' : '☀';
  const dot = { live: 'live', queued: 'warn', connecting: 'warn', checking: 'warn' }[streamState.state] || 'bad';
  els.streamBtn.querySelector('.badge').className = `badge dot ${dot}`;
  els.streamBtn.setAttribute('aria-pressed', String(view === 'stream'));
  const n = P.unread(), b = els.phone.querySelector('.badge'); b.textContent = n; b.classList.toggle('hidden', !n);
  els.phone.setAttribute('aria-pressed', String(GUI.deviceOpen() === 'phone'));
}
function paintCoins(delta = 0) {
  fill(els.coins.querySelector('b'), String(P.save.coins));
  if (delta) { els.coins.classList.remove('bump'); void els.coins.offsetWidth; els.coins.classList.add('bump'); }
}
function paintHud() { paintCoins(); paintQuests(); paintRail(); }
async function toggleSound() {
  if (!audio.unlocked()) { await audio.unlock(); audio.set({ muted: false }); audio.music(true); }
  else { audio.set({ muted: !audio.settings.muted }); audio.music(!audio.settings.muted); }
  player?.setMuted(audio.settings.muted); paintRail();
}
function setNight(on) { W.setNight(on); player?.send({ type: 'set_time', value: on ? 'night' : 'day' }); audio.sfx.click(); paintRail(); tickClock(); }
function toggleDay() { setNight(!W.night); }

let districtTimer = 0;
function showDistrict(d) {
  if (!d) return;
  if (ISLANDS.includes(d.id)) {
    if (!P.save.visited.includes(d.id)) { P.save.visited.push(d.id); P.persist(); if (['beach', 'airport', 'festival', 'forest', 'farm', 'cape', 'cove', 'maker', 'prison', 'marina', 'ember', 'lotus'].includes(d.id)) toast(`Portal unlocked: ${d.name}. Fast travel from your phone.`); }
    P.progress('tour', d.id); if (ISLANDS.every(i => P.save.visited.includes(i))) P.unlock('globetrotter');
  }
  if (W.mode !== 'walk') return;
  clearTimeout(districtTimer);
  fill(els.district, pixelCanvas(d.name, 5, { color: '#FFFFFF', shadow: '#1F2630', outline: '#1F2630' }), d.sub ? h('div', { class: 'sub' }, pixelCanvas(d.sub, 2, { color: '#FFFFFF', shadow: '#1F2630', outline: '#1F2630' })) : null);
  els.district.classList.remove('show'); void els.district.offsetWidth; els.district.classList.add('show');
}
const STATION_LABEL = (s) => s.type === 'ferry' ? `Ferry · ${s.name}` : s.type === 'portal' ? `Portal · ${s.name}` : s.type === 'flight' ? `Scenic flight · ${rideCost('flight') ? '🪙 ' + rideCost('flight') : 'free'}` : s.type === 'balloon' ? `Balloon ride · 🪙 ${rideCost('balloon')}` : s.type === 'wheel' ? `Big wheel · 🪙 ${rideCost('wheel')}` : s.name;
function paintPrompts(near = W?.near || {}) {
  if (!W) return;
  const kids = [], m = W.mode;
  if ((m === 'walk' || m === 'inside') && view === 'world' && !els.overlay && els.dialog.classList.contains('hidden') && !GUI.deviceOpen()) {
    const row = [];
    if (near.talk) row.push(h('button', { class: 'prompt', type: 'button', onclick: () => W.talkNearest() }, h('kbd', {}, 'E'), `Talk · ${near.talk.name}`));
    let f = null;
    if (m === 'inside') f = near.item ? near.item.label : near.seat ? 'Sit down' : null;
    else f = near.door ? (near.door.d?.id === 'lighthouse-down' ? 'Go back down' : (near.door.d?.action || near.door.action) ? titleCase(String(near.door.name)) : `Enter · ${near.door.name}`) : near.station ? STATION_LABEL(near.station) : near.seat ? 'Sit down' : null;
    if (f) row.push(h('button', { class: 'prompt alt', type: 'button', onclick: () => W.useNearest() }, h('kbd', {}, 'F'), f));
    if (row.length) kids.push(h('div', { class: 'prompt-row' }, row));
  }
  if (els.hintText && els.dialog.classList.contains('hidden') && els.card.classList.contains('hidden') && !GUI.deviceOpen()) kids.push(h('p', { class: 'hint' }, els.hintText));
  fill(els.prompts, kids);
}

// ------------------------------------------------------------------ quests tracker + toasts
const QUEST_COORDS = {
  welcome: [0, 0, 'Tribe Square'], tour: [0, -35, 'Town Hall'], ferry: [114, 0, 'Harbour'],
  lighthouse: [-104, 32, 'Lighthouse Point'], buoys: [0, 185, 'Sunset Beach'], flight: [330, 62, 'Tribe Skyport'],
  concert: [-250, 190, 'Festival Isle'], mushrooms: [-270, -170, 'Pine Ridge'], pumpkins: [250, -190, 'Windmill Farm'],
  review: [0, -112, 'Review Hall'], launch: [60, -340, 'Launch Cape'], falls: [-130, -330, 'Cascade Cove'],
  coral: [-130, -306, 'Coral Bay'], maker: [-460, 30, 'Maker Isle'], patrol: [-40, -18, 'Vibe PD'],
  medic: [40, -18, 'Tribe Hospital'], warden: [265, 270, 'Ironrock Prison'], marina: [-260, -15, 'Palm Marina'],
};
function paintQuests() {
  const min = localStorage.getItem('vt.questsMin') === '1', act = P.activeQuests(), done = P.QUESTS.filter(q => P.qs(q.id).state === 'done').length;
  els.quests.classList.toggle('min', min);
  const wp = GUI.activeWaypoint, p0 = W ? W.playerPos() : { x: 0, z: 0 };
  const wpBar = wp ? h('li', { style: 'border-left:3px solid #7EE04A;padding-left:6px;display:flex;align-items:center;gap:6px' },
    h('div', { style: 'flex:1' }, h('b', { style: 'color:#4FAE2B' }, `🧭 ${wp.label}`), h('small', {}, `${Math.round(Math.hypot(wp.x - p0.x, wp.z - p0.z))}m away`)),
    h('button', { type: 'button', onclick: () => { GUI.setWaypoint(null); paintQuests(); }, style: 'border:none;background:transparent;cursor:pointer;font-weight:900' }, '✕')) : null;
  fill(els.quests, h('h3', { onclick: () => { localStorage.setItem('vt.questsMin', min ? '0' : '1'); paintQuests(); }, role: 'button', tabindex: 0, 'aria-expanded': String(!min) }, `Quests · ${done}/${P.QUESTS.length}`, h('span', {}, min ? '▸' : '▾')),
    h('ol', {}, wpBar, act.length ? act.slice(0, 3).map(q => { const s = P.qs(q.id); const qc = QUEST_COORDS[q.id]; return h('li', { class: s.state, style: 'display:flex;align-items:center;gap:6px' }, h('div', { style: 'flex:1' }, h('b', {}, q.title), h('small', {}, s.state === 'ready' ? `✓ Back to ${q.who}` : `${q.goal}${q.need > 1 ? ` · ${s.n}/${q.need}` : ''}`)), qc ? h('button', { type: 'button', title: 'Track on GPS Map', onclick: () => { GUI.setWaypoint({ x: qc[0], z: qc[1], label: q.title }); paintQuests(); toast(`GPS Waypoint set: ${qc[2]}`); }, style: 'border:1.5px solid #1F2630;border-radius:6px;background:#F2C06B;font:800 10px system-ui;padding:2px 5px;cursor:pointer' }, '🧭') : null); })
      : h('li', { class: 'empty' }, h('div', {}, h('b', {}, 'Find a quest'), h('small', {}, 'Characters with a yellow tag have a job for you.'))),
      h('li', { class: 'more' }, h('button', { type: 'button', onclick: () => GUI.openPhone('quests') }, 'All quests & achievements ›'))));
}
function celebrate(title, text) {
  const t = h('div', { class: 'quest-toast', role: 'status' }, pixelCanvas(title, 3, { color: '#4FAE2B', shadow: '#1F2630' }), h('span', {}, text));
  document.body.append(t); setTimeout(() => t.remove(), 3000);
}
function coinPop(n) { const t = h('div', { class: 'coin-pop' }, `+${n}`); els.hud.append(t); setTimeout(() => t.remove(), 900); }

// ------------------------------------------------------------------ dialogue
function dialog({ name, sub = '', text, opts = [['Bye', null]], role = null }) {
  W.setInput(false); GUI.closeDevice(true);
  const say = h('p', { class: 'say' });
  fill(els.dialog,
    h('div', { class: 'cap' }, pixelCanvas(String(name).slice(0, 24), 2, { color: '#1F2630', shadow: null }), sub ? h('small', {}, sub) : null),
    h('div', { class: 'box' }, say, h('div', { class: 'opts' }, opts.map(([label, fn, cls]) => h('button', { type: 'button', class: cls || '', onclick: () => { audio.sfx.click(); const keep = fn?.() === 'keep'; if (!keep) hideDialogue(); } }, label)))));
  els.dialog.classList.remove('hidden');
  typewrite(say, text);
  audio.speak?.(text, role || sub || name);
  els.dialog.querySelector('.opts button')?.focus({ preventScroll: true });
  paintPrompts({});
}
function typewrite(el, text) { let i = 0; clearInterval(typewrite.t); typewrite.t = setInterval(() => { el.textContent = text.slice(0, ++i); if (i % 3 === 0) audio.sfx.tick(1.6 + Math.random() * 0.3); if (i >= text.length) clearInterval(typewrite.t); }, 18); }
function hideDialogue() { if (els.dialog.classList.contains('hidden')) return; els.dialog.classList.add('hidden'); clearInterval(typewrite.t); audio.stopSpeak?.(); if (!GUI.deviceOpen() && !els.overlay) W.setInput(true); paintPrompts(); }

const ROLE_LINES = {
  fisher: ['The fish bite best at dawn. Or so I keep telling myself.', 'See the cargo ship out there? It has been circling for days.'],
  captain: ['Ferries are free. The sea air is free. Life is good.', 'Mind the gap between the pier and the boat.'],
  pilot: ['Hot air rises. So do we.', 'The burner is loud, but the view is quiet.'],
  shop: ['Fresh stock every day!', 'Coins only, no cards. House rules.'],
  chef: ['Smell that? Cinnamon buns.', 'A good snack makes you jump higher. Science.'],
  kid: ['Did you see the fireworks? They happen every fifteen minutes!', 'I can do a double jump. Can you? Press Space twice!'],
  artist: ['Every building here belongs to a real member room.', 'The light at sunset is the best for painting.'],
  ranger: ['Stay on the trail and look out for mushrooms.', 'The lookout tower has a spiral stair all the way up.'],
  lifeguard: ['Swim between the flags, please.', 'The water is warm today.'],
  farmer: ['The windmill never stops.', 'The cows are friendly. The sheep are shy.'],
  dj: ['Turn it up!', 'Every quarter of an hour, the stage goes live.'],
  mayor: ['Welcome to the islands.', 'The city grows every time an admin approves a room.'],
  guide: ['Need directions? Open your phone with P.', 'Portals unlock once you have visited an island.'],
  keeper: ['The lamp turns all night.', 'Mind the stairs.'],
  police: ['Vibe PD patrols every avenue and coastline. Dial 911 from your phone any time!', 'Stay alert near quiet alleys — some troublemakers pick fights if provoked.'],
  medic: ['Health first! Step into Tribe Hospital ER or dial 911 for an ambulance whenever you need.', 'Ambulances carry trauma kits, splints, and hot herbal tea.'],
  guard: ['Ironrock runs a tight perimeter, but visitors are always welcome inside Cellblock A.', 'The inmates actually love talking about coding and island rumors.'],
  prisoner: ['Not gonna lie, the basketball league in the yard keeps morale pretty high here.', 'Cellblock A has clean bunks, hot fish tacos on Fridays, and sea views through the fence!'],
  warden: ['Every cell in Cellblock A meets strict island standards. Walk right inside and see for yourself!', 'We even run correctional classes so folks leave ready for Maker Isle.'],
};
function deepConversation(name, role, job, initialLine) {
  const dist = W.gen.districtAt(W.playerPos().x, W.playerPos().z);
  const subTitle = job || role || 'islander';
  const workReply = ROLE_LINES[role]?.[0] || `As a ${subTitle}, I spend most of my shift right here in ${dist?.name || 'the archipelago'} helping out neighbors.`;
  const localTip = [
    `Tip for ${dist?.name || 'this island'}: Stand close to any water edge and press F to summon a coastal boat or jet ski!`,
    `Insider note: Behind the Cascade Cove waterfall sits a hidden treasure chest worth 25 game coins.`,
    `Did you know you can call Police or Ambulance dispatch to your exact street from your phone (P)?`,
    `In Tribe Square center, THE ATLAS gives a 2D-in-3D view of every building, island, and live event!`,
  ][Math.floor(Math.random() * 4)];
  const greetingReply = ROLE_LINES[role]?.[1] || `Having a pretty good day here in ${dist?.name || 'Vibe Tribe'}! Love seeing new visitors exploring all the shops and islands.`;
  const openTopic = (txt, title = subTitle) => dialog({
    name, sub: title, role, text: txt,
    opts: [
      ['Ask about your job', () => { openTopic(workReply, `work · ${subTitle}`); return 'keep'; }],
      ['Ask for local tips', () => { openTopic(localTip, `tips · ${dist?.name || 'archipelago'}`); return 'keep'; }],
      ['How is your day going?', () => { openTopic(greetingReply, 'friendly chat'); return 'keep'; }],
      ['Nice talking! Bye', null],
    ],
  });
  openTopic(initialLine || workReply);
}
function onTalk(t) {
  if (t.npc?.onTalk) return t.npc.onTalk(t.npc);
  if (t.kind === 'host') return talkHost(t.room);
  if (t.kind === 'inside' && !t.npc?.quest) { const c = t.npc; return deepConversation(c.name, c.role, t.interior?.name?.toLowerCase() || c.role, c.line || 'Make yourself at home! Let me know if you want to chat.'); }
  const n = t.npc, q = n.quest && P.questById(n.quest);
  if (!q) {
    const ls = ROLE_LINES[n.role] || [`Hey! Nice running into you around ${W.gen.districtAt(W.playerPos().x, W.playerPos().z)?.name || 'town'}.`];
    return deepConversation(n.name, n.role, n.job, n.line || ls[Math.floor(Math.random() * ls.length)]);
  }
  const s = P.qs(q.id);
  if (s.state === 'new') dialog({ name: n.name, role: n.role, sub: `side quest · 🪙 ${q.reward}`, text: q.offer, opts: [[`I'm in! (${q.goal})`, () => { P.startQuest(q.id); audio.sfx.accept(); celebrate('NEW QUEST', q.title); P.message(q.who, `${q.title}: ${q.goal}.`); if (q.id === 'tour') { const d = W.gen.districtAt(W.playerPos().x, W.playerPos().z); if (ISLANDS.includes(d.id)) P.progress('tour', d.id); } }, 'go'], ['Chat first', () => { deepConversation(n.name, n.role, n.job, ROLE_LINES[n.role]?.[0]); return 'keep'; }], ['Maybe later', null]] });
  else if (s.state === 'active') dialog({ name: n.name, role: n.role, sub: `${q.title} · ${s.n}/${q.need}`, text: q.mid, opts: [['On it!', null], ['Chat more', () => { deepConversation(n.name, n.role, n.job, ROLE_LINES[n.role]?.[1]); return 'keep'; }]] });
  else if (s.state === 'ready') dialog({ name: n.name, role: n.role, sub: q.title, text: q.ready, opts: [[`Collect 🪙 ${q.reward}`, () => { P.handIn(q.id); audio.sfx.quest(); coinPop(q.reward); celebrate('QUEST COMPLETE', `${q.title} · +${q.reward} coins`); W.emote('cheer', 1.6); W.dust?.(W.playerPos().x, W.playerPos().z, 0.3); }, 'go']] });
  else deepConversation(n.name, n.role, n.job, q.after);
}
function talkHost(room) {
  audio.sfx.tick();
  if (!P.save.stats.hosts.includes(room.slug)) { P.save.stats.hosts.push(room.slug); P.persist(); if (P.save.stats.hosts.length >= 3) P.unlock('chatty'); }
  const p = room.content?.profile || {};
  dialog({ name: room.name, sub: `host · ${p.category || 'member room'}`, text: `Hi! Welcome to ${room.name}. ${p.tagline || ''}`.trim(),
    opts: [['🖥️ Open Interactive Workspace', () => openRoomApp(room.slug, { room, openPhone: GUI.openPhone, openProfile, W, P }), 'go'],
      ['Show me your work', () => openProfile(room.slug)], ['► Upvote!', () => { quickVote(room); }], ['Go inside', () => { const b = W.buildings.find(x => x.room.slug === room.slug); if (b) W.enterBuilding(b); }], ['Bye', null]] });
}
async function quickVote(room) {
  if (!me.user) { toast('Sign in as a member to vote.'); return; }
  if (room.votes?.my_vote === 1) { toast('You already upvoted. Open the profile to change your vote.'); return; }
  try {
    const v = await post(`/api/public/rooms/${room.slug}/vote`, { value: 1 });
    audio.sfx.chime(true);
    toast(v.tiles_changed > 0 ? `${room.name} grew a floor!` : `Upvoted ${room.name} · ${v.net} net votes`);
    await refreshWorld();
  } catch (e) { toast(errText(e)); }
}
async function refreshWorld() { data = await get('/api/world'); W.updateWorld(data); els.dir?.refresh(); }

// ------------------------------------------------------------------ world events → game logic
function onCoin(n) {
  P.addCoins(n, 'coin'); audio.sfx.coin(); coinPop(n);
  P.save.coinState = W.coinState; P.persist();
  if (P.qs('welcome').state === 'active') P.progress('welcome');
}
const pickupHint = {};
function onPickup(p) {
  if (p.kind === 'chest') { P.addCoins(25, 'chest'); coinPop(25); audio.sfx.treasure?.(); celebrate('HIDDEN CHEST', 'Behind the waterfall · +25 coins'); return true; }
  const qid = p.kind === 'mushroom' ? 'mushrooms' : p.kind === 'pumpkin' ? 'pumpkins' : null;
  if (!qid) return true;
  if (P.qs(qid).state !== 'active') { if (!pickupHint[p.id] || Date.now() - pickupHint[p.id] > 20000) { pickupHint[p.id] = Date.now(); toast(p.kind === 'mushroom' ? 'A red mushroom. The Park Ranger might want these.' : 'A big pumpkin. Farmer June might need help with these.'); } return false; }
  P.save.pickups.push(p.id); P.persist(); P.progress(qid); audio.sfx.coin(); W.say?.(p.kind === 'mushroom' ? 'A MUSHROOM!' : 'A PUMPKIN!', 1.6);
  return true;
}
function onStep(kind, run) {
  if (kind === 'jump') audio.sfx.jump();
  else if (kind === 'jump2') { audio.sfx.jump2(); P.unlock('flip'); }
  else if (kind === 'land') audio.sfx.land(run);
  else if (kind === 'swim') { audio.sfx.swim(); P.unlock('swim'); }
  else audio.sfx.step(kind, run);
}
function onSound(name, o = {}) {
  if (!o.pos) { const local = { sit: 'sit', door: 'door', stairs: 'stairs', warp: 'warp' }[name]; if (local) audio.sfx[local](); else audio.sfx.at(name, 0, 0); return; }
  const p = W.playerPos(), st = W.state, dx = o.pos[0] - p.x, dz = o.pos[2] - p.z, dy = (o.pos[1] || 0) - p.y, d = Math.hypot(dx, dz, dy);
  if (name === 'splash' && d < 3) { audio.sfx.splash(); return; }
  // the camera sits behind the player at angle yaw; its right vector is (cos yaw, -sin yaw)
  const pan = Math.hypot(dx, dz) > 0.1 ? (dx * Math.cos(st.yaw) - dz * Math.sin(st.yaw)) / Math.hypot(dx, dz) : 0;
  audio.sfx.at(name, d, pan * 0.85);
}
function onRideEnd(kind) {
  P.save.stats.rides++; P.persist();
  if (kind === 'ferry') P.progress('ferry'); if (kind === 'flight') P.progress('flight');
  if (kind === 'balloon') P.unlock('balloon'); if (kind === 'wheel') P.unlock('wheel');
  if (P.save.stats.rides >= 3) P.unlock('rider');
  setModeUi();
}
function onInside(I) {
  if (I) {
    const id = I.spec?.id || I.kind;
    if (!P.save.stats.doors.includes(id)) { P.save.stats.doors.push(id); P.persist(); if (P.save.stats.doors.length >= 5) P.unlock('regular'); }
    if (I.kind === 'police') P.progress('patrol', 'pd');
    if (I.kind === 'prison') { P.progress('patrol', 'prison'); P.progress('warden', 'cellblock'); }
    if (I.kind === 'hospital') P.progress('medic', 'er');
  }
  hideDialogue(); hideCard(); setModeUi();
}
// live events: banner + reward for being there
const evAcc = {};
function onEvent(st) {
  if (st.live) { audio.sfx.notify(); P.message('EVENTS', `${st.live.name} is live at ${st.live.where} for the next ${Math.round(st.live.left / 60 * 10) / 10} minutes.`); }
  paintBanner();
}
function paintBanner() {
  const st = W?.event; if (!st?.live || W.mode === 'cine') { els.banner?.classList.add('hidden'); return; }
  const e = st.live, got = P.save.events[e.key] === 'rewarded', acc = Math.min(20, evAcc[e.key] || 0);
  const left = Math.max(0, Math.round(e.left)), mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  fill(els.banner, h('i', { class: 'live-dot' }), h('b', {}, `LIVE · ${e.name}`), h('span', {}, `${e.where} · ${mmss}`),
    got ? h('span', { class: 'ok' }, '✓ reward collected') : h('span', { class: 'meter', title: 'Stay near the event to earn coins' }, h('i', { style: `width:${acc / 20 * 100}%` }), `🪙 ${e.reward}`),
    h('button', { type: 'button', class: 'pill lime', onclick: () => travel({ fireworks: 'main', concert: 'festival', race: 'beach', balloons: 'farm', airshow: 'airport' }[e.id], true) }, 'Go'));
  els.banner.classList.remove('hidden');
}

// ------------------------------------------------------------------ stations, rides, travel
const RIDE_COST = { flight: 10, balloon: 8, wheel: 4 };
const rideCost = (k) => (k === 'flight' && P.qs('flight').state === 'active') ? 0 : RIDE_COST[k] || 0;
function useStation(s) {
  if (s.type === 'ferry') {
    const others = W.stations.filter(x => x.type === 'ferry' && x.id !== s.id);
    return dialog({ name: 'TRIBE FERRY', sub: `${s.name} · ferries are free`, text: 'Where to? The crossing takes under a minute. Esc skips to the pier.',
      opts: [...others.map(o => [`⛴ ${titleCase(o.name)}`, () => { W.startRide('ferry', { from: s.id, to: o.id }); }]), ['Not now', null]] });
  }
  if (s.type === 'portal') {
    const list = GUI.PORTALS.filter(p => 'portal-' + p.id !== s.id);
    return dialog({ name: `PORTAL · ${s.name}`, sub: 'fast travel', text: 'The ring hums. Portals open to islands you have already visited.',
      opts: [...list.map(p => [GUI.discovered(p) ? `🌀 ${p.name}` : `🔒 ${p.name} (visit first)`, () => { if (!GUI.discovered(p)) { audio.sfx.nope(); return 'keep'; } travel(p.id); }]), ['Stay here', null]] });
  }
  if (['flight', 'balloon', 'wheel'].includes(s.type)) {
    const cost = rideCost(s.type), info = { flight: ['SCENIC FLIGHT', 'A small prop plane loops over every island. About 80 seconds.'], balloon: ['BALLOON RIDE', 'Drift over the farm and the sea. About 70 seconds.'], wheel: ['BIG WHEEL', 'One slow turn, 30 metres up. About 40 seconds.'] }[s.type];
    return dialog({ name: info[0], sub: cost ? `🪙 ${cost} coins` : 'free for you today', text: info[1], opts: [[cost ? `Board (🪙 ${cost})` : 'Board', () => { if (cost && !P.spend(cost)) { audio.sfx.nope(); toast(`You need ${cost} coins. Collect coins or finish quests.`); return; } audio.sfx.buy(); W.startRide(s.type); }, 'go'], ['Not now', null]] });
  }
}
function travel(id, eventInvite = false) {
  const p = GUI.PORTALS.find(x => x.id === id); if (!p) return;
  if (!eventInvite && !GUI.discovered(p)) { audio.sfx.nope(); toast('Visit that island first to unlock its portal.'); return; }
  hideDialogue(); GUI.closeDevice(true);
  if (W.inside) W.exitInside();
  if (W.mode !== 'walk') W.setMode('walk', { instant: true });
  W.portalTo(id); setModeUi();
}
const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

// ------------------------------------------------------------------ interior items
const BOOK = [
  ['The Eight Islands', 'Long ago there was only the city: four streets around a square and a fountain that never stopped.\nThen the builders came, and every time someone built a room, the city grew a little.'],
  ['The Lighthouse', 'The lamp at Lighthouse Point turns all night. Its two beams reach the far islets, where nobody lives except gulls.'],
  ['The Ferries', 'Two ferries run between the islands all day. They never charge a coin. The captains say the sea pays them in sunsets.'],
  ['The Festival', 'Every quarter of an hour, the stage on Festival Isle goes live. Nobody remembers who started it.'],
  ['A note from the library', 'All stories in this book are fiction, written for the islands. The member rooms in the city are real: each one belongs to a member and was approved by an admin.'],
];
const LOG = [
  ['Keeper\'s log, day 1', 'Lamp lit at dusk. Wind from the west. Two ferries passed, both on time.'],
  ['Keeper\'s log, day 2', 'A visitor climbed the stairs and stood on the gallery for a long time. Good.'],
  ['Keeper\'s log, day 3', 'Fireworks over Tribe Square again. The gulls complained.'],
];
let eggsAt = 0, gymAt = 0;
const SQUARE_SIX = { mart: 'Tribe Mart', cafe: 'Byte Café', cinema: 'Pixel Cinema', library: 'Library', arcade: 'Arcade', townhall: 'Town Hall' };
function onItem(it) {
  const t = it.type, item = it.item;
  const ik = W.inside?.kind;
  const ikey = `${Math.round(it.x ?? item?.x ?? 0)}:${Math.round(it.z ?? item?.z ?? 0)}`;
  if (t === 'book' && ik === 'library') P.progress('bookworm', ikey);
  if ((t === 'arcade' || t === 'memory') && ik === 'arcade') P.progress('cabinets', ikey);
  if (SQUARE_SIX[ik] && P.qs('passport').state === 'active' && !(P.save.quests.passport.keys || []).includes(ik)) { P.progress('passport', ik); audio.sfx.quest?.(); toast(`Passport stamp: ${SQUARE_SIX[ik]} (${P.qs('passport').n}/6)`); paintQuests(); }
  switch (t) {
    case 'station': return useStation(it.station);
    case 'gallery': P.progress('lighthouse'); toast('The top of the lighthouse. Walk around the gallery, then use the door to go back down.'); return;
    case 'shop': if (item?.shopCat === 'pet') return adoptDialog(); if (item?.shopCat === 'dive') return diveCounter(); return GUI.openShop();
    case 'wardrobe': return GUI.openWardrobe();
    case 'laptop': return GUI.openLaptop(item?.generic ? null : it.interior?.spec?.room);
    case 'tablet': return GUI.openTablet();
    case 'cafe': return buyBuff('speed', 3, 90, 'COFFEE', 'A strong island coffee: you walk and run faster for 90 seconds.');
    case 'bakery': return buyBuff('jump', 3, 60, 'CINNAMON BUN', 'Sugar rush: you jump much higher for 60 seconds.');
    case 'smoothie': return buyBuff('swim', 3, 120, 'MANGO SMOOTHIE', 'You swim faster for 2 minutes. Good for the buoy run.');
    case 'treadmill': { W.emote('cheer', 1.2); W.buff('speed', 60); const now = Date.now(); if (now - gymAt > 5 * 60000) { gymAt = now; P.addCoins(2, 'gym'); coinPop(2); toast('Workout done: +2 coins and faster legs for a minute.'); } else toast('Faster legs for a minute. (Coins again in a few minutes.)'); return; }
    case 'screen': return dialog({ name: 'PIXEL CINEMA', sub: 'Screen 1 · pick a reel', text: 'Tonight: the short film, or the trailer: a camera flight over all 16 islands.', opts: [
      ['▶ Short film', () => GUI.openFilm(() => { P.save.stats.films++; P.persist(); P.unlock('film'); }), 'go'],
      ['🎬 Trailer: island flight', () => { W.exitInside?.(); setTimeout(() => islandFilm('intro'), 700); }], ['Later', null]] });
    case 'memory': return openMemory({ h, audio, onEnd: (rounds, reward) => { if (reward) { P.addCoins(reward, 'arcade'); coinPop(reward); audio.sfx.buy(); } toast(rounds ? `NEON MEMORY: ${rounds} round${rounds > 1 ? 's' : ''} cleared${reward ? ` · +${reward} coins` : ''}` : 'NEON MEMORY: try again, watch the order.'); } });
    case 'firstaid': return openCpr({ h, audio, onEnd: (pct) => { if (pct < 0) return; if (pct >= 70) { if (Date.now() - (window.__cprAt || 0) > 5 * 60000) { window.__cprAt = Date.now(); P.addCoins(5, 'firstaid'); coinPop(5); } audio.sfx.quest?.(); toast(`Great rhythm: ${pct}% of compressions at 100–120/min.`); } else toast(`${pct}% in the 100–120/min range. Keep a steady beat, like a fast walking song.`); } });
    case 'vote': { const key = 'vt.cityvote', Q = [['plaza', 'A bigger fountain show on Tribe Square'], ['ferry', 'A night ferry to Festival Isle'], ['market', 'A weekend market on the Harbour']];
      let v = {}; try { v = JSON.parse(localStorage.getItem(key) || '{}'); } catch {}
      return dialog({ name: 'CITY VOTE TERMINAL', sub: 'Town Hall · saved on this device only', text: `What should the council build next?${v.pick ? ` You voted: ${Q.find(q => q[0] === v.pick)?.[1]}.` : ''} (This poll is a game feature; your choice stays in this browser.)`,
        opts: [...Q.map(([id, label]) => [label, () => { localStorage.setItem(key, JSON.stringify({ pick: id, at: Date.now() })); audio.sfx.buy(); toast('Vote recorded on this device. Thank you, citizen!'); }]), ['Close', null]] }); }
    case 'chronicle': { const rooms = W.buildings.map(b => b.room), top = [...rooms].sort((a, b) => (b.votes?.net || 0) - (a.votes?.net || 0))[0];
      return dialog({ name: 'CITY CHRONICLE', sub: 'Founder gallery · live from the server', text: `Tribe Square is where every street begins. Right now ${rooms.length} member room${rooms.length === 1 ? ' stands' : 's stand'} on the map${top ? `; the most upvoted is ${top.name} with ${top.votes?.net || 0} net votes` : ''}. Every new room is checked by an admin, and every 10 net votes adds a floor.`, opts: [['Open the room directory', () => { W.exitInside?.(); setMode('map'); }], ['Close', null]] }); }
    case 'cctv': { const st = W.stats(), ev = W.core?.event;
      return dialog({ name: 'CCTV MONITOR WALL', sub: 'Vibe PD · live city data', text: `Feed 1: ${st.npcs} people moving near the station. Feed 2: island clock ${st.hour} h. Feed 3: ${ev ? `live event: ${ev.name || ev.title || ev.id}` : 'no live event right now'}. Feed 4: ${W.buildings.length} member rooms on camera. All quiet. Mostly.`, opts: [['Close', null]] }); }
    case 'inspect': return dialog({ name: 'VIP SHOWCASE', sub: 'Tribe Mart · game coins only', text: 'On display: a hand-stitched bucket hat (sun-proof), chunky island sneakers (puddle-proof), and a captain cap with a gold anchor. Inspect them in the changing mirror and try them on.', opts: [['Try on in the mirror', () => GUI.openWardrobe(), 'go'], ['Open the shop', () => GUI.openShop()], ['Close', null]] });
    case 'barista': return dialog({ name: 'BYTE CAFE', sub: 'Barista · pick a recipe (3 coins each)', text: 'Espresso doppio for quick feet, iced matcha for a springy step, or a mango smoothie for the swim.', opts: [
      ['☕ Espresso (run faster 90 s)', () => buyBuff('speed', 3, 90, 'ESPRESSO', 'Strong island espresso: you walk and run faster for 90 seconds.'), 'go'],
      ['🍵 Iced matcha (jump higher 60 s)', () => buyBuff('jump', 3, 60, 'ICED MATCHA', 'Springy step: you jump higher for 60 seconds.')],
      ['🥭 Mango smoothie (swim faster 2 min)', () => buyBuff('swim', 3, 120, 'MANGO SMOOTHIE', 'You swim faster for 2 minutes.')], ['Not now', null]] });
    case 'book': return GUI.openPages('LIBRARY', BOOK);
    case 'log': return GUI.openPages('KEEPER LOG', LOG);
    case 'arcade': return GUI.openArcade((score, reward) => { if (reward) { P.addCoins(reward, 'arcade'); audio.sfx.buy(); } if (score >= 20) P.unlock('arcade'); });
    case 'board': return GUI.openPhone('events');
    case 'model': W.exitInside(); setMode('map'); return;
    case 'mail': return GUI.openPhone('messages');
    case 'bed': return sleep();
    case 'desk': return dialog({ name: 'RECEPTION', sub: 'Tribe Hotel', text: 'Rooms upstairs are always free for island visitors. The beds really do skip time.' });
    case 'ferry': { W.exitInside(); const s = W.stations.find(x => x.id === 'harbour'); if (s) useStation(s); return; }
    case 'flight': { W.exitInside(); const s = W.stations.find(x => x.id === 'flight'); if (s) useStation(s); return; }
    case 'plane': return dialog({ name: 'THE HANGAR', sub: 'prop plane', text: 'A little red prop plane, freshly painted. It flies the scenic route from the Skyport flight desk.' });
    case 'stamp': return dialog({ name: 'THE APPROVAL STAMP', sub: 'Review Hall', text: 'Every member room is checked by a human admin before it appears on the map. No automatic approvals. The stamp is just for show.' });
    case 'piano': { const sc = [262, 294, 330, 392, 440, 523]; for (let i = 0; i < 6; i++) setTimeout(() => audio.sfx.piano(sc[Math.floor(Math.random() * sc.length)]), i * 260); W.say?.('♪ ♫ ♪', 1.8); return; }
    case 'eggs': { const now = Date.now(); if (now - eggsAt < 3 * 60000) { toast('The hens are resting. Come back in a few minutes.'); return; } eggsAt = now; P.addCoins(2, 'eggs'); coinPop(2); audio.sfx.coin(); toast('Six fresh eggs. The farmhand gives you 2 coins.'); return; }
    case 'object': return useObject(item, it.interior);
    // world v4
    case 'launch': return launchDialog();
    case 'suit': return suitDialog();
    case 'missions': return missionBoard();
    case 'adopt': return adoptDialog();
    case 'hostel': return hostelDesk();
    case 'food': return foodCounter();
    case 'maker': return dialog({ name: 'MASTER BUILDER', sub: `maker toolkit · ${S.maker?.count ?? '?'} tools`, text: 'Outside on Maker Isle, press B to open the toolkit. Dig, raise hills, paint paths, place houses, trees, islanders and dogs. Everything saves in this browser.', opts: [['Open the toolkit outside', () => { W.exitInside(); setTimeout(() => S.maker?.open(), 400); }, 'go'], ['Later', null]] });
    case 'zip': return S.town?.rideZip(it.door?.zip ?? it.door?.d?.zip ?? 0);
    case 'heli': return S.heli?.board(it.door?.heli ?? it.door?.d?.heli ?? 0);
    case 'atlas': return S.atlas?.open();
    case 'board_vessel': return S.vessels?.boardVessel();
    case 'order_vessel': return S.vessels?.openOrderModal ? S.vessels.openOrderModal() : S.vessels?.boardVessel();
    case 'drive_vehicle': return S.dispatch?.enterVehicle(it.door?.vehicle ?? it.door?.d?.vehicle ?? 0);
    case 'dispatch': return dialog({ name: 'POLICE DISPATCH TERMINAL', sub: 'Vibe PD Station', text: 'All cruisers, harbour patrol boats, and helicopters online. Call 911 from your phone (P) outside whenever you need an emergency unit!', opts: [['Close', null]] });
    case 'evidence': return dialog({ name: 'EVIDENCE & LOG CABINET', sub: 'Case archive', text: 'Recorded complaints: 14 stolen traffic cones, 2 unauthorized seagull snack raids, and 1 missing corgi named Biscuit.', opts: [['Interesting', null]] });
    case 'triage': return dialog({ name: 'ER TRIAGE & HEAL', sub: 'Tribe General Hospital', text: 'Full vitals check complete! Medics patched you up and refilled your energy.', opts: [['Heal & Energize (+Speed 90s)', () => { S.town?.healPlayer?.(); W.buff('speed', 90); toast('Restored to full health!'); }, 'go'], ['Close', null]] });
    case 'medcabinet': return dialog({ name: 'MEDICAL SUPPLY CABINET', sub: 'Stocked ER ward', text: 'Bandages, splints, saline packs, and oxygen canisters — inspected and ready.', opts: [['Close', null]] });
    case 'cellblock': return dialog({ name: 'IRONROCK CELL ROSTER', sub: 'Cellblock A · 5 active cells', text: 'A-1: Ricky (Tech prank)\nA-2: Sammy (Unregistered jet ski)\nA-3: Vera (Stage diving)\nA-4: Chris (Illegal landing)\nA-5: Open visitor inspection cell.', opts: [['Close', null]] });
    case 'bounty_board': return openCityMissions();
    case 'radio': return GUI.openPhone('radio');
    case 'claw': {
      const win = Math.random() < 0.72;
      if (win) { const c = 2 + Math.floor(Math.random() * 4); P.addCoins(c, 'claw'); coinPop(c); audio.sfx.coin(); toast(`Lucky Claw grabbed a prize worth +${c} coins!`); }
      else { audio.sfx.nope(); toast('So close! The plushie slipped — try again!'); }
      return;
    }
    case 'trivia': return triviaRound();
    case 'admin_os':
    case 'pc_station':
      return openAdminGate({ me, onMeUpdate: (nextMe) => { me = nextMe; }, W, data, setModeUi, travel, setNight });
    case 'room_app':
    case 'film_video':
      return openRoomApp(item?.slug || it.interior?.spec?.room?.slug, { room: item?.room || it.interior?.spec?.room, openPhone: GUI.openPhone, openProfile, W, P });
    case 'youtube_app':
      return GUI.openPhone('youtube');
    default: if (item?.label) toast(item.label);
  }
}
const TRIVIA = [
  ['How do approved member rooms grow taller on the map?', 'Every 10 net upvotes adds a floor', 'Automatically every night'],
  ['What has to happen before a new room appears on the map?', 'An admin approves the draft', 'Nothing, it goes live instantly'],
  ['What does the $10 listing permit cost in this demo?', 'Nothing real: the payment is simulated', 'Ten real dollars by card'],
  ['Which image can an agent upload for a room?', 'A transparent PNG, 1024 or 2048 px square', 'Any JPEG photo'],
  ['How can an AI agent connect to build a room?', 'Through MCP or an API key', 'Only by email'],
  ['What draws this island world in your browser?', 'three.js (WebGL), right in the browser', 'Unreal Engine running locally in the tab'],
];
let triviaAt = 0;
function triviaRound() {
  const qs = [...TRIVIA].sort(() => Math.random() - 0.5).slice(0, 3); let right = 0;
  const ask = (i) => { if (i >= qs.length) { const pay = Date.now() - triviaAt > 10 * 60000 ? right * 3 : 0; if (pay) { triviaAt = Date.now(); P.addCoins(pay, 'trivia'); coinPop(pay); audio.sfx.quest?.(); } return toast(`Quiz: ${right}/3 correct${pay ? ` · +${pay} coins` : right ? ' (coins again in a few minutes)' : ''}`); }
    const [q, a, b] = qs[i], flip = Math.random() < 0.5;
    const more = i + 1 < qs.length ? 'keep' : undefined; const ok = () => { right++; audio.sfx.buy(); ask(i + 1); return more; }, no = () => { audio.sfx.nope(); toast(`Not quite: ${a}.`); ask(i + 1); return more; };
    dialog({ name: 'ISLAND CODEX QUIZ', sub: `Question ${i + 1} of 3`, text: q, opts: flip ? [[b, no], [a, ok]] : [[a, ok], [b, no]] }); };
  ask(0);
}
function openCityMissions() {
  const act = P.QUESTS.filter(q => P.qs(q.id).state !== 'done').slice(0, 6);
  dialog({
    name: 'CITY QUEST & BOUNTY BOARD', sub: 'Pick any mission to track on your GPS',
    text: act.length ? 'Select a mission below to set your GPS waypoint straight to the quest giver:' : 'You have completed every single quest across the 14 islands!',
    opts: [
      ...act.map(q => [`${q.title} (🪙 ${q.reward})`, () => {
        const c = QUEST_COORDS[q.id];
        if (c) { GUI.setWaypoint({ x: c[0], z: c[1], label: q.title }); paintQuests(); toast(`GPS Waypoint set to ${q.who} at ${c[2]}!`); }
      }, 'go']),
      ['Open Full Quests App', () => GUI.openPhone('quests')],
      ['Close', null],
    ],
  });
}
function launchDialog() {
  if (!S.space) return toast('The launch system is offline.');
  if (S.space.phase !== 'idle') return;
  dialog({ name: 'TRIBE-1 · LAUNCH CONSOLE', sub: 'all systems go', text: 'Fuel 100%. Range clear. Weather go. Once you press LAUNCH there is a 10 second countdown. In orbit: W/S throttle, A/D or drag to steer, Space to fire, 1-4 to warp, F to land.',
    opts: [['▶ LAUNCH', () => { W.exitInside?.(); setTimeout(() => { S.space.launch(); setModeUi(); }, W.inside ? 450 : 0); }, 'go'], ['Not yet', null]] });
}
function suitDialog() {
  const on = !!P.save.suitOn;
  dialog({ name: 'SPACESUIT LOCKER', sub: 'TRIBE EVA suit · 240 s of oxygen', text: on ? 'The suit fits. In space your helmet HUD shows oxygen and suit integrity, and it warns you when it is time to go back to the lander.' : 'A white EVA suit with a glass helmet and a life-support backpack. You wear it automatically in space. Want to try it on here?',
    opts: [on ? ['Take it off', () => { const prev = P.save.suitPrev || null; P.save.suitOn = false; P.save.suitPrev = null; P.save.outfit = prev; P.persist(); W.setOutfit(curOutfit()); }] : ['Try it on', () => { P.save.suitPrev = P.save.outfit || null; P.save.suitOn = true; setOutfit({ ...ROLE_LOOKS.astronaut, skin: curOutfit().skin }); W.emote('cheer', 1.4); }, 'go'], ['Close', null]] });
}
function missionBoard() {
  const ms = S.space?.missions?.() || [];
  const by = {}; for (const m of ms) (by[m.body] ||= []).push(m);
  const text = Object.entries(by).map(([b, list]) => `${b.toUpperCase()}: ` + list.map(m => `${m.done ? '✓' : '○'} ${m.title}${m.need > 1 && !m.done ? ` (${m.n}/${m.need})` : ''}`).join(' · ')).join('\n') || 'No missions posted.';
  dialog({ name: 'MISSION BOARD', sub: `${ms.filter(m => m.done).length}/${ms.length} done · alien kills ${S.space?.kills ?? 0}`, text, opts: [['Got it', null]] });
}
function adoptDialog() {
  const cur = S.dogs?.dog;
  if (cur) return dialog({ name: 'PAWS & CO.', sub: 'pet shop', text: `${cur.name} is already your best friend. Press T outside to throw a ball.`, opts: [['Good dog', null]] });
  const keys = BREED_KEYS.slice(0, 6);
  dialog({ name: 'PAWS & CO.', sub: 'adopt a dog · 🪙 20', text: 'Every dog here is looking for a friend. Adopting costs 20 coins (for food and a collar). Your dog follows you everywhere and plays fetch (T).',
    opts: [...keys.map(k => [BREEDS[k].name, () => { if (!P.spend(20)) { audio.sfx.nope(); toast('You need 20 coins.'); return; } audio.sfx.buy(); S.dogs.adopt(k); celebrate('NEW BEST FRIEND', BREEDS[k].name); }]), ['Just looking', null]] });
}
function diveCounter() {
  dialog({ name: 'DIVE GEAR COUNTER', sub: '🪙 4 · fins for 3 minutes', text: 'Fins make you swim much faster. Tip: while swimming, press C to dive. Watch your air, look for the shipwreck and the pearls, and keep away from the sharks.',
    opts: [['Rent fins (🪙 4)', () => { if (!P.spend(4)) { audio.sfx.nope(); toast('Not enough coins.'); return; } audio.sfx.buy(); W.buff('swim', 180); toast('Fins on: faster swimming for 3 minutes.'); }, 'go'], ['No thanks', null]] });
}
function hostelDesk() {
  dialog({ name: 'HARBOUR HOSTEL', sub: 'volunteer desk', text: 'We have beds for anyone. If you meet someone sleeping outside, bring them this bed voucher.',
    opts: [['Take a bed voucher', () => { S.town?.addVoucher?.(); toast('You have a bed voucher. Give it to someone sleeping outside.'); }, 'go'], ['Thanks', null]] });
}
function foodCounter() {
  dialog({ name: 'CORAL DINER', sub: '🪙 3', text: 'Fish tacos, soup, fresh lemonade. A meal here makes you run faster. Free meals to go for anyone who needs one.',
    opts: [['Eat here (🪙 3)', () => { if (!P.spend(3)) { audio.sfx.nope(); toast('Not enough coins.'); return; } audio.sfx.buy(); W.buff('speed', 90); W.emote('cheer', 1.2); toast('Full and fast for 90 seconds.'); }, 'go'], ['Free meal to go', () => { S.town?.addFood?.(); toast('Packed meal in your bag. Give it to someone who needs it.'); }], ['No thanks', null]] });
}
function buyBuff(kind, price, sec, name, text) {
  dialog({ name, sub: `🪙 ${price}`, text, opts: [[`Buy (🪙 ${price})`, () => { if (!P.spend(price)) { audio.sfx.nope(); toast('Not enough coins.'); return; } audio.sfx.buy(); if (W.inside?.kind === 'cafe') P.progress('coffee'); W.buff(kind, sec); W.emote('cheer', 1.2); toast(`${titleCase(name)}: active for ${sec} s.`); }, 'go'], ['No thanks', null]] });
}
function sleep() {
  const hr = Number(W.hour), to = hr >= 19 || hr < 6 ? 8 : 20, skip = ((to - hr) % 24 + 24) % 24;
  const fade = h('div', { class: 'sleep-fade' }, pixelCanvas('Z Z Z', 6, { color: '#FFFFFF', shadow: null })); document.body.append(fade); audio.sfx.sleep();
  setTimeout(() => { W.skipTime(skip); tickClock(); paintRail(); }, 900); setTimeout(() => fade.remove(), 2400);
  toast(to === 8 ? 'Good morning!' : 'You slept until the evening.');
}
function useObject(it, I) {
  const o = it?.obj || {}, room = I?.spec?.room;
  audio.sfx.typing?.(2);
  if (o.interaction === 'open_profile' && room) return openProfile(room.slug);
  if (o.interaction === 'open_link' && o.url && /^https?:\/\//.test(o.url)) {
    const opts = [['Open External Link ↗', () => { window.open(o.url, '_blank', 'noopener'); }, 'go']];
    if (o.url.includes('youtube.com/@TOMMYYIPXYZ')) opts.unshift(['▶ Open @TOMMYYIPXYZ YouTube (Apple Phone)', () => GUI.openPhone('youtube'), 'go']);
    if (room) opts.push(['🖥️ Open Interactive Studio PC', () => openRoomApp(room.slug, { room, openPhone: GUI.openPhone, openProfile, W, P })]);
    opts.push(['Stay here', null]);
    return dialog({ name: it.label, sub: room?.name || 'external link', text: `Opens ${o.url} in a new tab — or interact directly inside ${room?.name || 'this studio'}!`, opts });
  }
  if (o.text) {
    return dialog({ name: it.label, sub: room?.name || '', text: String(o.text).slice(0, 400),
      opts: room ? [['🖥️ Open Studio Workspace', () => openRoomApp(room.slug, { room, openPhone: GUI.openPhone, openProfile, W, P }), 'go'], ['Close', null]] : [['Close', null]] });
  }
  W.emote(o.interaction === 'play_animation' ? 'cheer' : 'point', 1.4);
  if (o.interaction === 'play_animation' && room) {
    if (room.slug === 'tommyyipxyz') audio.sfx.cameraRec?.(true);
    else if (room.slug === 'b2g-pomodoro') audio.sfx.pomoBell?.();
    else if (room.slug === 'hey-quad') audio.sfx.phoneRing?.();
    else audio.sfx.applePop?.();
    return dialog({ name: it.label, sub: `${room.name} · Interactive Prop`, text: `Activated ${it.label} inside ${room.name}! Launch the interactive studio workspace or open the website?`,
      opts: [['🖥️ Open Interactive Workspace', () => openRoomApp(room.slug, { room, openPhone: GUI.openPhone, openProfile, W, P }), 'go'], ['Close', null]] });
  }
  toast(it.label);
}

// ------------------------------------------------------------------ periodic checks (buoys, dance, events, night)
let danceCheck = 0;
let lastExtKey = '';
function poll() {
  if (!W || W.mode === 'cine') return;
  const ek = W.mode + ':' + (W.core.ext?.world ? 1 : 0) + ':' + (S?.space?.phase || '');
  if (ek !== lastExtKey) { lastExtKey = ek; setModeUi(); }
  const p = W.playerPos(), st = W.state;
  if (st.swim && P.qs('buoys').state === 'active') (W.gen.buoys || []).forEach((b, i) => { const k = 'b' + i; if (Math.hypot(p.x - b.x, p.z - b.z) < 4.5 && !(P.qs('buoys').keys || []).includes(k)) { P.progress('buoys', k); audio.sfx.coin(); W.say?.(`BUOY ${P.qs('buoys').n}/3!`, 1.4); } });
  if (W.night && W.mode === 'walk') P.unlock('night');
  // events
  const e = W.event?.live;
  if (e && W.mode !== 'inside' && P.save.events[e.key] !== 'rewarded' && Math.hypot(p.x - e.x, p.z - e.z) < e.r + (W.mode === 'ride' ? 60 : 0)) {
    evAcc[e.key] = (evAcc[e.key] || 0) + 0.5;
    if (evAcc[e.key] >= 20) { P.save.events[e.key] = 'rewarded'; P.persist(); P.addCoins(e.reward, 'event'); coinPop(e.reward); audio.sfx.quest(); celebrate('LIVE EVENT', `${e.name} · +${e.reward} coins`); P.unlock('event'); }
    paintBanner();
  }
  // dancing on Festival Isle
  const fl = W.gen.extra?.falls;
  if (fl && P.qs('falls').state === 'active' && st.y > fl.top - 1.5 && Math.hypot(p.x - fl.x, p.z - fl.z) < 30) { P.progress('falls'); W.say?.('TOP OF THE FALLS!', 1.6); }
  if (danceCheck && Date.now() - danceCheck < 3000) { const d = W.gen.districtAt(p.x, p.z); if (d.id === 'festival') { danceCheck = 0; P.progress('concert'); } }
}
function emote(name) {
  if (!P.hasEmote(name)) { audio.sfx.nope(); toast(`Unlock "${name}" in the shop.`); return; }
  if (W.mode !== 'walk' && W.mode !== 'inside') return;
  W.emote(name, name === 'dance' ? 4 : 2.2); if (name === 'dance') danceCheck = Date.now();
  els.emotes.classList.add('hidden');
}
function toggleEmotes() {
  if (!els.emotes.classList.contains('hidden')) { els.emotes.classList.add('hidden'); return; }
  fill(els.emotes, P.EMOTE_KEYS.map((e, i) => h('button', { type: 'button', role: 'menuitem', class: P.hasEmote(e) ? '' : 'locked', onclick: (ev) => { ev.stopPropagation(); emote(e); } }, h('b', {}, i + 1), e)));
  els.emotes.classList.remove('hidden'); audio.sfx.click();
}

// ------------------------------------------------------------------ map cards & hover popup
const CIVIC_INFO = {
  mart: { icon: '🛒', type: 'Supermarket & Supply Shop', desc: 'Corner market stocked with energy snacks, speed sodas, and Vibe Tribe supplies.' },
  cafe: { icon: '☕', type: 'Street Café & Espresso Bar', desc: 'Cozy neighborhood coffee shop with umbrella terrace seating and baristas inside.' },
  townhall: { icon: '🏛️', type: 'City Hall & Civic Center', desc: 'The Mayor’s headquarters overlooking Tribe Square. Grab city tours and quest updates inside.' },
  cinema: { icon: '🎬', type: 'Indie Theater & Screening Room', desc: 'Movie theater playing animated island reels and live showcase films.' },
  library: { icon: '📚', type: 'Public Library & Archive', desc: 'Multi-story reading hall filled with lore tablets, history bookshelves, and study desks.' },
  arcade: { icon: '🕹️', type: 'Retro Arcade Hall', desc: 'Neon game parlor packed with interactive arcade cabinets and playable mini-games.' },
  bakery: { icon: '🥐', type: 'Artisan Bakery', desc: 'Warm oven bakery serving fresh pastries, sourdough loaves, and sweet treats.' },
  post: { icon: '📮', type: 'Central Post Office', desc: 'Island dispatch & mail sorting station connecting packages across every district.' },
  police: { icon: '🚓', type: 'Vibe PD · Police Headquarters', desc: 'Law enforcement station with dispatch desk, cruiser parked out front, and Officer Kate.' },
  hospital: { icon: '🏥', type: 'Medical Clinic & ER', desc: 'Island hospital staffed by Dr. Maya with medical bays, ambulance, and CPR training minigame.' },
  prison: { icon: '🔒', type: 'Ironrock Correctional Facility', desc: 'Island prison featuring Cellblock A, security roster desk, mess hall, and yard.' },
  review: { icon: '⚖️', type: 'Vibe Review Hall & Jury', desc: 'Where submitted member studios are reviewed before joining the public plaza.' },
  adminhq: { icon: '🛡️', type: 'Admin Command HQ · Central Control Room', desc: 'Command & Jury island! Features giant animated telemetry walls, PC workstations, holographic map & Windows Admin OS.' },
  lighthouse: { icon: '🚨', type: 'Coastal Lighthouse', desc: 'Historic sea beacon with spiral stairs leading up to a panoramic viewing gallery.' },
  terminal: { icon: '⛴️', type: 'Harbour Ferry Terminal', desc: 'Waterfront passenger terminal for ferry routes connecting the archipelago islands.' },
  skyport: { icon: '✈️', type: 'Tribe Skyport Terminal', desc: 'Passenger departure lounge beside the runway for scenic propeller flights.' },
  hangar: { icon: '🛩️', type: 'Aircraft Hangar & Charter Bay', desc: 'Twin-bay aviation hangar where island aircraft, jets, and helicopters are maintained.' },
  hotel: { icon: '🏨', type: 'Island Resort Hotel', desc: 'Boutique hospitality lodge with reception counter, suites, and lounge seating.' },
  hostel: { icon: '🛏️', type: 'Backpacker Hostel', desc: 'Relaxed traveler bunkhouse on the island trails.' },
  surf: { icon: '🏄', type: 'Surf Shack & Board Shop', desc: 'Beachfront surf shop stocked with wave boards, gear, and Sunset Beach guides.' },
  gym: { icon: '🏋️', type: 'Athletic Fitness Studio', desc: 'Glass-walled training gym with treadmills, free weights, and hydration bar.' },
  diner: { icon: '🍔', type: 'Classic Island Diner', desc: 'Retro booth diner serving burgers, fries, and milkshakes.' },
  workshop: { icon: '🔧', type: 'Maker Workshop & Garage', desc: 'Craft studio packed with workbenches, electronics rigs, and maker prototypes.' },
  yachtclub: { icon: '⛵', type: 'Palm Yacht Club & Marina Desk', desc: 'Waterfront clubhouse with sailboat charters and harbor lounge.' },
  rocket: { icon: '🚀', type: 'Cape Launch Control Pad', desc: 'Aerospace launch complex preparing orbital missions.' },
  mission: { icon: '🛰️', type: 'Space Mission Control', desc: 'Telemetry control room monitoring Cape launches and deep-space flights.' },
  petshop: { icon: '🐶', type: 'Companion Pet Shop', desc: 'Friendly animal boutique where dogs, bowls, and treats await visitors.' },
  dive: { icon: '🤿', type: 'Dive Station & Reef Outpost', desc: 'Coastal diving center for coral reef gear and underwater tours.' },
  cottage: { icon: '🏡', type: 'Pine Trail Cottage', desc: 'Warm wooden countryside cabin tucked into Whispering Pines.' },
  farmhouse: { icon: '🌾', type: 'Windmill Farmhouse', desc: 'Rural homestead overseeing fields, sheep, and balloon launches.' },
  barn: { icon: '🚜', type: 'Red Timber Barn', desc: 'Harvest barn with hay bales and farm animals nearby.' },
  cabin: { icon: '🪵', type: 'Woodland Ranger Cabin', desc: 'Cozy log cabin overlooking the forest trails.' },
};

function showMapHover(info) {
  if (!els.mapTip) return;
  if (!info || W?.mode !== 'map' || (!info.b && !info.civic && !info.plot)) { els.mapTip.classList.add('hidden'); return; }
  const p = W.playerPos();
  if (info.b) {
    const r = info.b.room, d = Math.round(Math.hypot(info.b.x - p.x, info.b.z - p.z));
    const st = info.b.built?.style || r.content?.room?.exterior?.style || 'studio';
    els.mapTip.innerHTML = `<div style="color:#7EE04A">${r.name}</div><div style="opacity:.82;font-weight:600">${r.content?.profile?.category || 'Member Studio'} · ${st} · ${r.votes?.net ?? 0} votes · ${d}m</div><div style="color:#7EE8FF;font-size:10.5px;margin-top:2px">Click to zoom & inspect · Click again to enter</div>`;
  } else if (info.civic) {
    const c = info.civic, d = Math.round(Math.hypot(c.x - p.x, c.z - p.z));
    const ci = CIVIC_INFO[c.kind];
    els.mapTip.innerHTML = `<div style="color:#F2C06B">${ci ? `${ci.icon} ` : ''}${c.name}</div><div style="opacity:.82;font-weight:600">${ci ? ci.type : 'Public Building'} · ${d}m away</div><div style="color:#7EE8FF;font-size:10.5px;margin-top:2px">Click for details · Click again to enter</div>`;
  } else if (info.plot) {
    els.mapTip.innerHTML = `<div style="color:#7EE04A">🏗️ OPEN BUILDING PLOT</div><div style="opacity:.82;font-weight:600">Cell ${info.plot.gx}, ${info.plot.gy} · Click to open your studio here</div>`;
  }
  els.mapTip.style.left = `${Math.min(innerWidth - 260, info.clientX + 16)}px`;
  els.mapTip.style.top = `${Math.min(innerHeight - 95, info.clientY + 14)}px`;
  els.mapTip.classList.remove('hidden');
}
function showRoomCard(room, b) {
  const p = room.content?.profile || {}, accent = room.content?.room?.theme?.accent || '#7EE04A';
  const bObj = b || W.buildings.find(x => x.room.slug === room.slug);
  const dist = bObj ? Math.round(Math.hypot(bObj.x - W.playerPos().x, bObj.z - W.playerPos().z)) : 0;
  const bmKey = 'vt.bookmarks';
  const getBm = () => { try { return new Set(JSON.parse(localStorage.getItem(bmKey) || '[]')); } catch { return new Set(); } };
  const bm = getBm();
  const isLive = room.slug === 'tommyyipxyz' || room.content?.room?.sign_text?.includes('ON AIR');
  const styleLabel = bObj?.built?.style || room.content?.room?.exterior?.style || 'studio';
  const propCount = room.content?.room?.objects?.length || 0;
  const previewTag = room.owner_preview ? ` · ${room.preview_status === 'submitted' ? '⏳ Your Submitted Preview' : '📝 Your Draft Preview'}` : '';
  hideCard(true);
  fill(els.card, h('button', { class: 'x', 'aria-label': 'Close', onclick: () => hideCard() }, '×'),
    h('header', { style: `--accent:${accent}` }, pixelCanvas(room.name.slice(0, 22), 3, { color: '#FFFFFF', shadow: '#1F2630', outline: '#1F2630' }), h('small', {}, `${p.category || 'Member Studio'} · ${styleLabel} building${isLive ? ' · ● ON AIR' : ''}${previewTag}`)),
    h('div', { class: 'body' },
      p.tagline ? h('p', { style: 'font-weight:700;margin-bottom:4px' }, p.tagline) : null,
      p.story ? h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:0' }, p.story.slice(0, 140) + (p.story.length > 140 ? '…' : '')) : null,
      h('p', { class: 'muted', style: 'font-size:12px' }, `Cell (${room.gx}, ${room.gy}) · ${room.votes?.net ?? 0} votes · ${room.votes?.tiles || 1} floor${(room.votes?.tiles || 1) > 1 ? 's' : ''} · ${propCount} props inside · ${dist}m away`),
      (mySlugs.has(room.slug) || room.owner_preview) ? h('p', { class: 'muted', style: 'font-size:12.5px;color:#2FA394;font-weight:800' }, room.owner_preview ? '★ Live preview of your latest Room Builder design! Step inside or edit any time.' : 'This is your studio. Edit interior & exterior in the builder.') : null,
      h('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px' },
        bObj ? h('button', { class: 'btn-game go', onclick: () => { hideCard(); W.enterBuilding?.(bObj); setModeUi(); } }, '🚪 Enter Room') : null,
        h('button', { class: 'btn-game', onclick: () => { hideCard(); if (bObj) { S?.atlas?.travel ? S.atlas.travel({ name: room.name, x: bObj.door.x, z: bObj.door.z + 2, face: 0 }) : W.teleport(bObj.door.x, bObj.door.z + 2); } } }, '⚡ Teleport'),
        h('button', { class: 'btn-game', onclick: () => { hideCard(); W.walkTo(room.slug); setModeUi(); } }, '🚶 Walk'),
        h('button', { class: 'btn-game', onclick: () => openProfile(room.slug) }, '📋 Profile'),
        h('button', { class: 'btn-game', onclick: () => { if (bObj) { GUI.setWaypoint({ x: bObj.x, z: bObj.z, label: room.name, slug: room.slug }); paintQuests(); toast(`GPS Waypoint: ${room.name}`); } } }, '🧭 GPS'),
        h('button', { class: 'btn-game', onclick: () => quickVote(room) }, '▲ Upvote'),
        h('button', { class: 'btn-game', onclick: (e) => { if (bm.has(room.slug)) bm.delete(room.slug); else bm.add(room.slug); localStorage.setItem(bmKey, JSON.stringify([...bm])); e.target.textContent = bm.has(room.slug) ? '★ Saved' : '☆ Save'; els.dir?.refresh(); } }, bm.has(room.slug) ? '★ Saved' : '☆ Save'),
        h('button', { class: 'btn-game', title: 'Copy the share link: it opens the map centred on this room with its profile', onclick: async (e) => { const url = `${location.origin}/vibe/p/${room.slug}`; try { await navigator.clipboard.writeText(url); e.target.textContent = '✓ Copied'; } catch { prompt('Share link', url); } } }, '🔗 Link'),
        ...(bObj ? travelBtns(bObj.door.x, bObj.door.z, room.name) : []),
        h('button', { class: 'btn-game', title: 'Show a scannable QR code of the profile link', onclick: () => showQr(`${location.origin}/vibe/p/${room.slug}`, `${room.name} · QR`) }, '▦ QR'),
        mySlugs.has(room.slug) ? h('a', { class: 'btn-game go', href: '/builder', title: 'Open the web room builder with your room (theme, sign, objects); saving creates a new draft version for review' }, '✏️ Edit room') : null,
        h('button', { class: 'btn-game', title: 'Copy an embed snippet for your website', onclick: async (e) => { const code = `<iframe src="${location.origin}/vibe/p/${room.slug}" width="480" height="360" style="border:0;border-radius:12px" loading="lazy" title="${room.name.replace(/"/g, '')} on Vibe Tribe"></iframe>`; try { await navigator.clipboard.writeText(code); e.target.textContent = '✓ Embed copied'; } catch { prompt('Embed code', code); } } }, '</> Embed'))));
  els.card.classList.remove('hidden'); audio.sfx.tick(); paintPrompts();
}
// ---- call a ferry or a helicopter towards a target (real rides: ferry route between stations, helicopter lands next to you)
function ferryStations() { return (W.core.stations || []).filter(s => s.type === 'ferry'); }
function nearestStation(x, z) { let best = null, bd = 1e9; for (const s of ferryStations()) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } } return best; }
function callFerry(x, z, name) {
  const p = W.playerPos(), a = nearestStation(p.x, p.z), b = nearestStation(x, z);
  if (!a || !b) return toast('No ferry pier found');
  if (a === b) return toast(`${name} is on your side of the water: walking is faster`);
  hideCard(); W.setMode('walk', { instant: true }); W.startRide('ferry', { from: a.id, to: b.id });
  GUI.setWaypoint({ x, z, label: name }); paintQuests(); toast(`Ferry booked: ${a.name || a.id} → ${b.name || b.id}. GPS set to ${name}.`);
}
function callHeli(x, z, name) {
  hideCard(); W.setMode('walk', { instant: true });
  const r = S?.heli?.summon?.(); if (!r) return toast(S?.heli?.calling ? 'A helicopter is already on its way' : 'No landing spot here: stand on open ground');
  GUI.setWaypoint({ x, z, label: name }); paintQuests(); toast(r.eta ? `Helicopter on its way: lands next to you in about ${Math.round(r.eta)} s. GPS set to ${name}.` : 'A helicopter is right here: press F to board');
}
function travelBtns(x, z, name) {
  return [h('button', { class: 'btn-game', title: 'Ride the ferry from the pier nearest to you to the pier nearest this place', onclick: () => callFerry(x, z, name) }, '⛴ Ferry'),
    h('button', { class: 'btn-game', title: 'Call the nearest helicopter: it flies to you and lands; fly it there yourself', onclick: () => callHeli(x, z, name) }, '🚁 Call heli')];
}
function showQr(url, title) {
  const ov = h('div', { style: 'position:fixed;inset:0;z-index:80;background:rgba(16,21,29,.65);display:grid;place-items:center', onclick: (e) => { if (e.target === ov) ov.remove(); } },
    h('div', { style: 'background:#fff;border:3px solid #1F2630;border-radius:16px;padding:18px;text-align:center;max-width:300px;color:#1F2630' },
      h('h3', { style: 'margin:0 0 8px;font:900 15px system-ui' }, title),
      (() => { const d = document.createElement('div'); d.className = 'qrbox'; d.style.cssText = 'display:inline-block;border:2px solid #1F2630;border-radius:10px;overflow:hidden;line-height:0'; d.innerHTML = qrSvg(url, 200); return d; })(),
      h('p', { style: 'margin:8px 0;font:600 11.5px monospace;word-break:break-all' }, url),
      h('button', { class: 'btn small primary', onclick: () => ov.remove() }, 'Close')));
  document.body.append(ov);
}
function showCivicCard(civic) {
  const dist = Math.round(Math.hypot(civic.x - W.playerPos().x, civic.z - W.playerPos().z));
  const info = CIVIC_INFO[civic.kind] || { icon: '🏢', type: 'Public Civic Building', desc: `Visit ${civic.name} inside the 3D world to explore its interactive interior and talk with staff.` };
  hideCard(true);
  fill(els.card, h('button', { class: 'x', 'aria-label': 'Close', onclick: () => hideCard() }, '×'),
    h('header', { style: `--accent:${civic.door?.accent || '#F2C06B'}` }, pixelCanvas(civic.name.slice(0, 22), 3, { color: '#FFFFFF', shadow: '#1F2630', outline: '#1F2630' }), h('small', {}, `${info.icon} ${info.type} · ${dist}m · ${etaText(dist)}`)),
    h('div', { class: 'body' },
      h('p', { style: 'font-weight:600' }, info.desc),
      h('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px' },
        h('button', { class: 'btn-game go', onclick: () => { hideCard(); W.setMode('walk', { instant: true }); W.enterDoor?.(civic.door); setModeUi(); } }, '🚪 Enter Inside'),
        h('button', { class: 'btn-game', onclick: () => { hideCard(); const d = civic.door; S?.atlas?.travel ? S.atlas.travel({ name: civic.name, x: d.x, z: d.z, face: d.ry || 0 }) : W.teleport(d.x, d.z); } }, '⚡ Teleport'),
        h('button', { class: 'btn-game', title: 'Walk there on foot (auto-walk, any key takes over)', onclick: () => { hideCard(); W.walkToXZ?.(civic.door.x + Math.sin(civic.door.ry || 0) * 1.5, civic.door.z + Math.cos(civic.door.ry || 0) * 1.5); setModeUi(); } }, '🚶 Walk there'),
        h('button', { class: 'btn-game', onclick: () => { GUI.setWaypoint({ x: civic.x, z: civic.z, label: civic.name }); paintQuests(); toast(`GPS Waypoint: ${civic.name}`); } }, '🧭 Set GPS'),
        ...travelBtns(civic.door.x, civic.door.z, civic.name),
        (civic.kind === 'police' || civic.kind === 'hospital') ? h('button', { class: 'btn-game', onclick: () => { hideCard(); W.setMode('walk', { instant: true }); S?.dispatch?.call911({ service: civic.kind === 'hospital' ? 'ambulance' : 'police', locationText: civic.name }); } }, '🚨 Dispatch 911') : null)));
  els.card.classList.remove('hidden'); audio.sfx.tick(); paintPrompts();
}
let plotPreviewFloors = 0;
function showPlotCard(plot) {
  hideCard(true); audio.sfx.tick(); plotPreviewFloors = 0;
  const signed = !!me.user, ready = !!(me.eligibility?.connected || me.rooms?.length || mySlugs.size > 0);
  fill(els.card, h('button', { class: 'x', 'aria-label': 'Close', onclick: () => hideCard() }, '×'),
    h('header', {}, pixelCanvas('FREE PLOT', 3, { color: '#FFFFFF', shadow: '#1F2630', outline: '#1F2630' }), h('small', {}, `Cell ${plot.gx}, ${plot.gy}`)),
    h('div', { class: 'body' },
      h('p', {}, ready ? 'Your setup is complete! Jump straight into the 3D Room Builder to design your studio, then submit it for placement on the map.' : 'Open a room here: become a member, take the $10 permit (simulated, no real money), connect your agent, build your room, then an admin approves it and places it on the map.'),
      h('p', { class: 'muted', style: 'font-size:12.5px' }, 'The admin chooses the final cell when approving.'),
      h('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px' }, h('a', { class: 'btn-game go', href: ready ? '/builder' : '/account' }, ready ? '✦ Open Room Builder' : signed ? '+ Open a room' : 'Sign in to start'),
        h('button', { class: 'btn-game', title: 'Place a sample room on this plot (only on your screen); click again for more floors', onclick: (e) => { plotPreviewFloors = plotPreviewFloors % 4 + 1; S?.maptools?.previewPlot(plot, { name: me.user?.display_name ? `${me.user.display_name}'s room`.toUpperCase() : 'YOUR ROOM', floors: plotPreviewFloors }); e.currentTarget.textContent = `👁 Preview: ${plotPreviewFloors} floor${plotPreviewFloors > 1 ? 's' : ''}`; } }, '👁 Preview a room here'),
        h('button', { class: 'btn-game', onclick: () => { S?.maptools?.clearPreview(); hideCard(); } }, 'Later'))));
  els.card.classList.remove('hidden');
}
function hideCard(silent) { els.card.classList.add('hidden'); if (!silent) { W?.select(null); S?.maptools?.clearPreview(); paintPrompts(); } }

// ------------------------------------------------------------------ Unreal stream (separate, honest mode)
const STATUS = {
  checking: ['warn', 'Looking for a free Unreal instance…'], offline: ['bad', 'Unreal stream offline'], 'lib-missing': ['bad', 'Stream player not installed'],
  queued: ['warn', 'In line for an Unreal instance'], connecting: ['warn', 'Connecting to the Unreal stream…'], live: ['live', 'Unreal stream live · video from the server'],
  lost: ['bad', 'Stream connection lost'], error: ['bad', 'Stream error'],
};
function onStream(s) { streamState = s; paintRail(); if (view === 'stream') paintStatus(); }
function paintStatus() {
  const s = streamState, [dot, label] = STATUS[s.state] || STATUS.error;
  if (s.state === 'live') { els.status.classList.add('hidden'); return; }
  fill(els.status, h('h2', {}, h('span', { class: `dot ${dot}` }), label),
    h('p', {}, 'This view shows the Unreal Engine 5 build of Vibe Tribe. It runs on a server with a GPU and reaches you as a WebRTC video (Pixel Streaming); your browser does not run Unreal.'),
    s.detail || s.message ? h('p', { class: 'muted' }, s.detail || s.message) : null,
    h('div', { class: 'row' }, ['offline', 'lost', 'error', 'lib-missing'].includes(s.state) ? h('button', { class: 'btn small primary', onclick: () => player.reconnect() }, 'Retry') : null,
      h('button', { class: 'btn small', onclick: () => setView('world') }, 'Back to the web world')));
  els.status.classList.remove('hidden');
}
function setView(v) {
  view = v;
  els.streamLayer.classList.toggle('off', v !== 'stream');
  els.worldLayer.classList.toggle('off', v === 'stream');
  W.setPaused(v === 'stream'); W.setInput(v !== 'stream');
  if (v === 'stream') { paintStatus(); GUI.closeDevice(true); } else els.status.classList.add('hidden');
  streamTouch?.show(v === 'stream' && streamState.state === 'live' && coarse());
  setModeUi(); paintRail();
}
function toggleStream() { audio.sfx.click(); setView(view === 'stream' ? 'world' : 'stream'); }
function onUnrealMessage(msg) { if (msg.type === 'open_profile' && msg.slug) openProfile(msg.slug); }

// ------------------------------------------------------------------ menu + keys
function paintMenu() {
  const u = me.user;
  fill(els.menu,
    h('a', { href: '/account', role: 'menuitem' }, u ? 'My account & room' : 'Sign in / create account'),
    h('a', { href: '/builder', role: 'menuitem' }, 'Room builder'),
    u?.role === 'admin' ? h('a', { href: '/admin', role: 'menuitem' }, 'Admin review queue') : null,
    h('hr'),
    h('button', { role: 'menuitem', onclick: () => GUI.openPhone('settings') }, 'Settings (graphics, sound, time)'),
    h('button', { role: 'menuitem', onclick: openSoundSettings }, 'Sound mixer'),
    h('button', { role: 'menuitem', onclick: () => { els.debug.classList.toggle('hidden'); } }, 'Show performance'),
    h('button', { role: 'menuitem', onclick: () => { location.href = '/'; } }, 'Replay intro'),
    h('button', { role: 'menuitem', onclick: () => tut?.start() }, '🎓 Tutorial'),
    h('button', { role: 'menuitem', onclick: () => islandFilm('intro') }, '🎬 Island film (all 16 islands)'),
    h('button', { role: 'menuitem', onclick: () => islandFilm('outro') }, '🌅 Outro & credits'),
    h('button', { role: 'menuitem', onclick: openAbout }, 'Web version vs Unreal stream'));
}
let film = null;
function islandFilm(mode) {
  if (film || !W) return;
  hideDialogue(); hideCard(); GUI.closeDevice(true); if (view === 'stream') setView('world');
  els.hud.classList.add('filming');
  P.progress('premiere');
  film = playFilm({ world: W, mode, rooms: data?.rooms || [], onEnd: () => { film = null; els.hud.classList.remove('filming'); setModeUi(); } });
}
function onKey(e) {
  if (e.target.closest?.('input, textarea, select') || document.querySelector('.intro') || film) return;
  if ((e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.metaKey && !e.altKey) { idle?.open(); return; }
  if (e.key === 'Escape' && idle?.isOpen) { idle.close(); return; }
  if (e.key === 'Escape') {
    if (GUI.deviceOpen()) GUI.closeDevice();
    else if (els.overlay) closeOverlay();
    else if (!els.dialog.classList.contains('hidden')) hideDialogue();
    else if (!els.card.classList.contains('hidden')) hideCard();
    else if (!els.emotes.classList.contains('hidden')) els.emotes.classList.add('hidden');
    else if (inExt()) W.core.ext?.esc?.();
    else if (W.mode === 'ride') W.endRide();
    else if (W.mode === 'inside') W.exitInside();
    else els.menu.classList.add('hidden');
    return;
  }
  if (els.overlay || GUI.deviceOpen() || !els.dialog.classList.contains('hidden')) return;
  const k = e.key.toLowerCase();
  if (inExt()) { if (k === 'p') { GUI.openPhone(); e.preventDefault(); } return; }
  if (k === 'm') setMode(W.mode === 'map' ? 'walk' : 'map');
  if (k === 'p') { GUI.openPhone(); e.preventDefault(); }
  if (k === '`') els.debug.classList.toggle('hidden');
  if (k === 'n' && e.shiftKey) toggleDay();
  if (/^[1-9]$/.test(k)) emote(P.EMOTE_KEYS[Number(k) - 1]);
}

// ------------------------------------------------------------------ touch (web world)
function buildTouch() {
  const knob = h('div', { class: 'knob' }), stick = h('div', { class: 'stick', 'aria-label': 'Move' }, knob);
  let id = null, cx = 0, cy = 0;
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); });
  const move = (e) => { if (e.pointerId !== id) return; let dx = (e.clientX - cx) / 50, dy = (e.clientY - cy) / 50; const l = Math.hypot(dx, dy); if (l > 1.2) { dx *= 1.2 / l; dy *= 1.2 / l; } knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`; W.setStick(Math.max(-1, Math.min(1, dx)), Math.max(-1, Math.min(1, dy))); };
  const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; W.setStick(0, 0); };
  stick.addEventListener('pointermove', move); stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const btn = (label, aria, fn, cls = '') => h('button', { type: 'button', class: cls, 'aria-label': aria, onpointerdown: (e) => { e.preventDefault(); fn(); } }, label);
  return h('div', { class: 'touch' }, stick, h('div', { class: 'actions' }, btn('E', 'Talk', () => W.talkNearest()), btn('F', 'Use or go inside', () => W.useNearest()), btn('📱', 'Phone', () => GUI.openPhone()), btn('⤒', 'Jump', () => W.jump(), 'big')));
}

// ------------------------------------------------------------------ overlays
async function openProfile(slug, { push = true } = {}) {
  let d;
  try { d = await get(`/api/public/rooms/${encodeURIComponent(slug)}`); }
  catch (e) { toast(e.status === 404 ? 'That room is not on the map (yet).' : errText(e)); if (!push) history.replaceState({}, '', '/?skip=1'); return; }
  if (push) history.pushState({ slug }, '', `/vibe/p/${slug}`);
  document.title = `${d.name} · Vibe Tribe`;
  if (!P.save.stats.profiles.includes(slug)) { P.save.stats.profiles.push(slug); P.persist(); }
  P.progress('review', slug);
  hideDialogue(); GUI.closeDevice(true);
  const prof = renderProfile(d, {
    signedIn: !!me.user,
    onClose: () => closeOverlay(),
    onVoted: (v) => { audio.sfx.chime(v.my_vote >= 0); refreshWorld(); },
    onEnterRoom: () => { closeOverlay(); const b = W.buildings.find(x => x.room.slug === slug); if (b) { if (W.mode !== 'walk' && W.mode !== 'inside') W.setMode('walk', { instant: true }); W.enterBuilding(b); } },
  });
  showOverlay(prof);
  W?.focusRoom(slug);
}
function showOverlay(content) {
  closeOverlay({ push: false, silent: true });
  W?.setInput(false);
  els.overlay = h('div', { class: 'overlay', onclick: (e) => { if (e.target === els.overlay) closeOverlay(); } }, content);
  document.body.append(els.overlay);
  (content.querySelector?.('.profile, [tabindex]') || content).focus?.({ preventScroll: true });
  if (content.classList?.contains('profile')) content.focus({ preventScroll: true });
  paintPrompts();
}
function closeOverlay({ push = true, silent = false } = {}) {
  if (!els.overlay) return;
  const wasProfile = location.pathname.match(/^\/vibe\/p\/([^/]+)/);
  els.overlay.remove(); els.overlay = null; document.title = 'Vibe Tribe';
  // closing a profile on the map leaves you at that room, with its card (📋 Profile reopens it)
  if (wasProfile && W?.mode === 'map') { const r = data?.rooms?.find(x => x.slug === decodeURIComponent(wasProfile[1])); if (r) { W.focusRoom(r.slug); setTimeout(() => showRoomCard(r), 0); } }
  if (els.dialog.classList.contains('hidden') && !GUI.deviceOpen()) W?.setInput(true);
  if (push && location.pathname.startsWith('/vibe/p/')) history.pushState({}, '', '/?skip=1');
  if (!silent) audio.sfx.click();
  paintPrompts();
}
function openSoundSettings() {
  const s = audio.settings;
  const slider = (key, label) => h('label', {}, `${label} · ${Math.round(s[key] * 100)}%`, h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[key], oninput: (e) => { audio.set({ [key]: Number(e.target.value) }); e.target.previousSibling.textContent = `${label} · ${Math.round(Number(e.target.value) * 100)}%`; } }));
  showOverlay(h('div', { class: 'sheet', role: 'dialog', 'aria-label': 'Sound settings' },
    h('h2', { class: 'serif', style: 'margin:0' }, 'Sound'),
    h('p', { class: 'muted', style: 'margin:0' }, 'Audio combines CC0 royalty-free SFX samples, live Web Audio ambience/music synthesis, and Web Speech English NPC voices. The Unreal stream brings its own sound.'),
    slider('master', 'Master'), slider('music', 'Music'), slider('amb', 'World sounds'), slider('sfx', 'Effects'),
    h('label', {}, 'Radio station', h('select', { onchange: async (e) => { await audio.unlock(); audio.setStation(e.target.value); audio.music(e.target.value !== 'off' && !audio.settings.muted); } }, audio.STATIONS.map(st => h('option', { value: st.id, selected: st.id === s.station }, st.name)))),
    h('label', { class: 'row', style: 'text-transform:none' }, h('input', { type: 'checkbox', checked: s.voice !== false, style: 'width:auto', onchange: (e) => audio.set({ voice: e.target.checked }) }), 'English NPC voices (Speech Synthesis)'),
    h('label', { class: 'row', style: 'text-transform:none' }, h('input', { type: 'checkbox', checked: s.muted, style: 'width:auto', onchange: (e) => { audio.set({ muted: e.target.checked }); player?.setMuted(e.target.checked); audio.music(!e.target.checked); } }), 'Mute everything'),
    h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: async () => { await audio.unlock(); audio.sfx.boom(); } }, 'Test sound'), h('button', { class: 'btn small primary', onclick: () => closeOverlay() }, 'Done'))));
}
function openAbout() {
  showOverlay(h('div', { class: 'sheet', role: 'dialog', 'aria-label': 'Web version and Unreal stream' },
    h('h2', { class: 'serif', style: 'margin:0' }, 'Two ways into the same islands'),
    h('p', {}, h('b', {}, 'Web version (this view). '), 'Drawn live in your browser with three.js from the same room data as the Unreal build: walk, swim, take ferries and flights, go inside every building, do side quests, vote.'),
    h('p', {}, h('b', {}, 'Unreal Engine stream (📺). '), 'The Unreal Engine 5 build runs on a server with a GPU. Pixel Streaming sends its picture to this page as WebRTC video, and your input goes back the same way. Your browser does not run Unreal.'),
    h('p', {}, h('b', {}, 'Coins and progress. '), 'Game coins, quests and items are stored in this browser only. Coins cannot be bought and have no money value.'),
    h('p', { class: 'muted' }, `Unreal stream status right now: ${(STATUS[streamState.state] || STATUS.error)[1]}.`),
    h('button', { class: 'btn small primary', onclick: () => closeOverlay() }, 'Got it')));
}

boot().catch(e => { console.error(e); fill(app, h('div', { class: 'card narrow' }, h('h1', { class: 'serif' }, 'Vibe Tribe could not start'), h('p', { class: 'error' }, errText(e)))); });
