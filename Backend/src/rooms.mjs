// Room service. Shared by REST, MCP and the web editor so every route follows the same rules:
//  * agents and members only ever write private drafts
//  * the public sees rooms.approved_version_id, which only an admin review can change
//  * new rooms attach to a free edge of the plaza or of an already-approved room
import { now, tx } from './db.mjs';
import { validateRoom, slugify } from './validate.mjs';
import { bad, forbidden, notFound, HttpError } from './http.mjs';
import { hasConnection } from './auth.mjs';

export const VOTES_PER_TILE = 10;
export const tilesFor = net => 1 + Math.floor(Math.max(0, net) / VOTES_PER_TILE);

export function logActivity(db, userId, actor, action, detail) {
  db.prepare('INSERT INTO activity_logs (user_id, actor, action, detail) VALUES (?, ?, ?, ?)').run(userId ?? null, actor, action, detail ? JSON.stringify(detail) : null);
}
function notify(db, userId, body, link) {
  db.prepare('INSERT INTO notifications (user_id, body, link) VALUES (?, ?, ?)').run(userId, body, link ?? null);
}

// ---- eligibility -----------------------------------------------------------
export function eligibility(db, userId) {
  const membership = db.prepare('SELECT plan, status, started_at FROM memberships WHERE user_id = ?').get(userId) || null;
  const payment = db.prepare('SELECT amount_cents, currency, provider, reference, status, created_at FROM listing_payments WHERE user_id = ?').get(userId) || null;
  const connections = db.prepare('SELECT method, ref, agent_name, first_seen_at, last_seen_at FROM agent_connections WHERE user_id = ? ORDER BY first_seen_at').all(userId);
  const member = membership?.status === 'active';
  const paid = payment?.status === 'succeeded';
  return { membership, payment, connections, member, paid, connected: connections.length > 0, can_build: member && paid };
}

/** Agents (MCP / API key) need membership + the listing payment. The web PDF/PNG route also needs a live agent connection. */
export function assertCanBuild(db, user, { needConnection = false } = {}) {
  const e = eligibility(db, user.id);
  if (!e.member) throw new HttpError(402, 'membership_required', 'Join Vibe Tribe first (Account → Membership).');
  if (!e.paid) throw new HttpError(402, 'listing_payment_required', 'Complete the one-time $10 listing payment (simulated) first.');
  if (needConnection && !hasConnection(db, user.id)) throw new HttpError(403, 'agent_connection_required', 'Connect an agent first: link it over MCP or make one call with your API key. The PDF and PNG route unlocks after that.');
  return e;
}

// ---- reads -----------------------------------------------------------------
function roomRow(db, where, arg) {
  return db.prepare(`SELECT r.id AS room_id, r.approved_version_id, r.location_id, b.id AS business_id, b.slug, b.name, b.website, b.owner_id, b.is_seed, l.gx, l.gy
    FROM rooms r JOIN businesses b ON b.id = r.business_id LEFT JOIN world_locations l ON l.id = r.location_id WHERE ${where}`).get(arg);
}
export const getRoomBySlug = (db, slug) => roomRow(db, 'b.slug = ?', slug);
export const getRoomById = (db, id) => roomRow(db, 'r.id = ?', id);

export function voteSummary(db, roomId, userId) {
  const base = db.prepare('SELECT net FROM vote_baselines WHERE room_id = ?').get(roomId)?.net || 0;
  const agg = db.prepare('SELECT COALESCE(SUM(CASE WHEN value = 1 THEN 1 ELSE 0 END),0) AS up, COALESCE(SUM(CASE WHEN value = -1 THEN 1 ELSE 0 END),0) AS down FROM votes WHERE room_id = ?').get(roomId);
  const net = base + agg.up - agg.down;
  const mine = userId ? db.prepare('SELECT value FROM votes WHERE room_id = ? AND user_id = ?').get(roomId, userId)?.value ?? 0 : 0;
  return { baseline: base, up: agg.up, down: agg.down, net, tiles: tilesFor(net), votes_per_tile: VOTES_PER_TILE, to_next_tile: VOTES_PER_TILE - (Math.max(0, net) % VOTES_PER_TILE), my_vote: mine };
}

function versionOut(v, withContent = true) {
  if (!v) return null;
  const o = { id: v.id, number: v.number, status: v.status, source: v.source, created_at: v.created_at, updated_at: v.updated_at, submitted_at: v.submitted_at };
  if (withContent) o.content = JSON.parse(v.content_json);
  return o;
}
function assetFor(db, versionId) {
  const a = db.prepare('SELECT id, path, width, height, bytes, sha256, report_json, created_at FROM room_assets WHERE version_id = ? ORDER BY id DESC LIMIT 1').get(versionId);
  return a ? { id: a.id, url: `/uploads/${a.path}`, width: a.width, height: a.height, bytes: a.bytes, sha256: a.sha256, report: JSON.parse(a.report_json), created_at: a.created_at } : null;
}

export function worldEdits(db) {
  const safeAll = (sql) => { try { return db.prepare(sql).all(); } catch { return []; } };
  const settings = {};
  for (const r of safeAll('SELECT key, value_json FROM world_settings')) {
    try { settings[r.key] = JSON.parse(r.value_json); } catch {}
  }
  return {
    settings,
    districts: safeAll('SELECT id, name, tagline, accent, theme_json FROM world_districts').map(d => ({ ...d, theme: JSON.parse(d.theme_json || '{}') })),
    props: safeAll('SELECT id, kind, label, district, x, z, y, rotation, scale, color, meta_json FROM world_props ORDER BY created_at'),
    npcs: safeAll('SELECT id, name, role, district, x, z, line, accent FROM world_npcs ORDER BY created_at'),
    events: safeAll('SELECT id, title, description, district, x, z, reward_coins FROM world_events WHERE active = 1 ORDER BY created_at'),
  };
}

/** Public map: every room with an approved version (+ owner's live preview & persistent world edits). */
export function publicWorld(db, userId) {
  const rows = db.prepare(`SELECT r.id AS room_id, r.approved_version_id, b.slug, b.name, b.website, b.is_seed, l.gx, l.gy, v.content_json
    FROM rooms r JOIN businesses b ON b.id = r.business_id JOIN world_locations l ON l.id = r.location_id
    JOIN room_versions v ON v.id = r.approved_version_id ORDER BY r.id`).all();
  const plaza = db.prepare("SELECT gx, gy FROM world_locations WHERE kind = 'plaza'").all();
  const out = {
    plaza,
    rooms: rows.map(r => ({ slug: r.slug, name: r.name, website: r.website, sample: !!r.is_seed, gx: r.gx, gy: r.gy, content: JSON.parse(r.content_json), image: assetFor(db, r.approved_version_id), votes: voteSummary(db, r.room_id, userId) })),
    world_edits: worldEdits(db),
  };
  if (userId) {
    const mine = db.prepare(`SELECT r.id AS room_id, r.approved_version_id, b.slug, b.name, b.website, l.gx, l.gy
      FROM rooms r JOIN businesses b ON b.id = r.business_id LEFT JOIN world_locations l ON l.id = r.location_id
      WHERE b.owner_id = ? ORDER BY r.id`).all(userId);
    const free = freeAttachCells(db);
    let fi = 0;
    const my_preview = [];
    for (const r of mine) {
      const latest = db.prepare('SELECT * FROM room_versions WHERE room_id = ? ORDER BY number DESC LIMIT 1').get(r.room_id);
      if (!latest) continue;
      if (r.approved_version_id === latest.id && r.gx != null) continue;
      const cell = r.gx != null ? { gx: r.gx, gy: r.gy } : free[fi++];
      if (!cell) continue;
      my_preview.push({
        slug: r.slug, name: r.name, website: r.website, sample: false,
        gx: cell.gx, gy: cell.gy, owner_preview: true, preview_status: latest.status,
        content: JSON.parse(latest.content_json), image: assetFor(db, latest.id), votes: voteSummary(db, r.room_id, userId),
      });
    }
    if (my_preview.length) out.my_preview = my_preview;
  }
  return out;
}

export function publicProfile(db, slug, userId) {
  const r = getRoomBySlug(db, slug);
  if (!r) throw notFound('No approved room with that link');
  const canPreviewOwn = userId && r.owner_id === userId;
  let v = r.approved_version_id ? db.prepare('SELECT * FROM room_versions WHERE id = ?').get(r.approved_version_id) : null;
  if (canPreviewOwn) {
    const latest = db.prepare('SELECT * FROM room_versions WHERE room_id = ? ORDER BY number DESC LIMIT 1').get(r.room_id);
    if (latest && (!v || latest.status !== 'draft' || !r.approved_version_id)) v = latest;
  }
  if (!v) throw notFound('No approved room with that link');
  return { slug: r.slug, name: r.name, website: r.website, sample: !!r.is_seed, gx: r.gx, gy: r.gy, version: v.number, status: v.status, approved_at: v.updated_at, content: JSON.parse(v.content_json), image: assetFor(db, v.id), votes: voteSummary(db, r.room_id, userId), url: `/vibe/p/${r.slug}` };
}

export function myRooms(db, userId) {
  const rooms = db.prepare(`SELECT r.id AS room_id, r.approved_version_id, b.slug, b.name, l.gx, l.gy FROM rooms r JOIN businesses b ON b.id = r.business_id LEFT JOIN world_locations l ON l.id = r.location_id WHERE b.owner_id = ? ORDER BY r.id`).all(userId);
  return rooms.map(r => roomStatus(db, r));
}

function roomStatus(db, r) {
  const versions = db.prepare('SELECT * FROM room_versions WHERE room_id = ? ORDER BY number DESC').all(r.room_id);
  const reviews = db.prepare(`SELECT rv.version_id, rv.decision, rv.feedback, rv.created_at, u.display_name AS admin FROM room_reviews rv JOIN users u ON u.id = rv.admin_id JOIN room_versions v ON v.id = rv.version_id WHERE v.room_id = ? ORDER BY rv.id DESC`).all(r.room_id);
  return {
    room_id: r.room_id, slug: r.slug, name: r.name,
    public: !!r.approved_version_id,
    public_url: r.approved_version_id ? `/vibe/p/${r.slug}` : null,
    location: r.gx == null ? null : { gx: r.gx, gy: r.gy },
    approved_version: versions.find(v => v.id === r.approved_version_id)?.number ?? null,
    versions: versions.map(v => ({ ...versionOut(v, false), image: assetFor(db, v.id), review: reviews.find(x => x.version_id === v.id) || null })),
    latest_feedback: reviews[0] || null,
  };
}

export function roomStatusForOwner(db, user, roomRef) {
  const r = resolveOwnedRoom(db, user, roomRef);
  return roomStatus(db, r);
}

function resolveOwnedRoom(db, user, roomRef) {
  const r = typeof roomRef === 'number' || /^\d+$/.test(String(roomRef)) ? getRoomById(db, Number(roomRef)) : getRoomBySlug(db, String(roomRef));
  if (!r) throw notFound('Room not found');
  if (r.owner_id !== user.id) throw forbidden('You do not own this room');
  return r;
}

export function getVersionForOwner(db, user, roomRef, number) {
  const r = resolveOwnedRoom(db, user, roomRef);
  const v = number ? db.prepare('SELECT * FROM room_versions WHERE room_id = ? AND number = ?').get(r.room_id, number) : db.prepare('SELECT * FROM room_versions WHERE room_id = ? ORDER BY number DESC LIMIT 1').get(r.room_id);
  if (!v) throw notFound('Version not found');
  return { room: { room_id: r.room_id, slug: r.slug, name: r.name }, version: { ...versionOut(v), image: assetFor(db, v.id) } };
}

// ---- writes ----------------------------------------------------------------
/** Create a brand-new room (business + private draft v1). One room per member in this demo. */
export function createDraft(db, user, content, source, actor) {
  const { ok, errors, content: clean } = validateRoom(content);
  if (!ok) throw bad('Room content is invalid', { errors });
  return tx(db, () => {
    const existing = db.prepare('SELECT r.id FROM rooms r JOIN businesses b ON b.id = r.business_id WHERE b.owner_id = ?').get(user.id);
    if (existing) throw new HttpError(409, 'room_exists', 'You already have a room. Use update_room_draft to change it.', { room_id: existing.id });
    let slug = slugify(clean.profile.name), n = 2;
    while (db.prepare('SELECT 1 FROM businesses WHERE slug = ?').get(slug)) slug = `${slugify(clean.profile.name)}-${n++}`;
    const b = db.prepare('INSERT INTO businesses (owner_id, slug, name, website) VALUES (?, ?, ?, ?)').run(user.id, slug, clean.profile.name, clean.profile.primary_link?.url ?? null);
    const r = db.prepare('INSERT INTO rooms (business_id) VALUES (?)').run(b.lastInsertRowid);
    const v = db.prepare("INSERT INTO room_versions (room_id, number, status, source, content_json, created_by) VALUES (?, 1, 'draft', ?, ?, ?)").run(r.lastInsertRowid, source, JSON.stringify(clean), user.id);
    logActivity(db, user.id, actor, 'room.draft_created', { slug, version: 1, source });
    return { room_id: Number(r.lastInsertRowid), slug, version: 1, version_id: Number(v.lastInsertRowid), status: 'draft', public: false, warnings: validateRoom(clean, { forSubmit: true }).errors };
  });
}

/** Update the newest editable draft, or open a new draft version if the newest is approved/submitted/rejected. */
export function updateDraft(db, user, roomRef, patch, source, actor, { replace = false } = {}) {
  const r = resolveOwnedRoom(db, user, roomRef);
  return tx(db, () => {
    const latest = db.prepare('SELECT * FROM room_versions WHERE room_id = ? ORDER BY number DESC LIMIT 1').get(r.room_id);
    const base = latest ? JSON.parse(latest.content_json) : {};
    const merged = replace ? patch : deepMerge(base, patch);
    const { ok, errors, content: clean } = validateRoom(merged);
    if (!ok) throw bad('Room content is invalid', { errors });
    let versionNo, versionId;
    if (latest && latest.status === 'draft') {
      db.prepare('UPDATE room_versions SET content_json = ?, source = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(clean), source, now(), latest.id);
      versionNo = latest.number; versionId = latest.id;
    } else {
      versionNo = (latest?.number || 0) + 1;
      // Submitted-but-unreviewed versions are withdrawn back to superseded when a newer draft starts.
      if (latest?.status === 'submitted') db.prepare("UPDATE room_versions SET status = 'superseded', updated_at = ? WHERE id = ?").run(now(), latest.id);
      versionId = Number(db.prepare("INSERT INTO room_versions (room_id, number, status, source, content_json, created_by) VALUES (?, ?, 'draft', ?, ?, ?)").run(r.room_id, versionNo, source, JSON.stringify(clean), user.id).lastInsertRowid);
    }
    logActivity(db, user.id, actor, 'room.draft_updated', { slug: r.slug, version: versionNo, source });
    return { room_id: r.room_id, slug: r.slug, version: versionNo, version_id: versionId, status: 'draft', public_version_unchanged: true, warnings: validateRoom(clean, { forSubmit: true }).errors };
  });
}

export function submitForReview(db, user, roomRef, actor) {
  const r = resolveOwnedRoom(db, user, roomRef);
  const latest = db.prepare('SELECT * FROM room_versions WHERE room_id = ? ORDER BY number DESC LIMIT 1').get(r.room_id);
  if (!latest) throw bad('Nothing to submit');
  if (latest.status === 'submitted') return { room_id: r.room_id, version: latest.number, status: 'submitted', note: 'Already waiting for review' };
  if (latest.status !== 'draft') throw bad(`Latest version is ${latest.status}. Make a change first to open a new draft.`);
  const content = JSON.parse(latest.content_json);
  const hasPng = !!db.prepare('SELECT 1 FROM room_assets WHERE version_id = ?').get(latest.id);
  const { ok, errors } = validateRoom(content, { forSubmit: true });
  // A PNG-only room is allowed: the image replaces the object layout, but the profile must be complete.
  const blocking = hasPng ? errors.filter(e => !e.startsWith('room.objects must contain a mainframe')) : errors;
  if (!ok && blocking.length) throw bad('Room is not ready for review', { errors: blocking });
  db.prepare("UPDATE room_versions SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ?").run(now(), now(), latest.id);
  logActivity(db, user.id, actor, 'room.submitted', { slug: r.slug, version: latest.number });
  for (const a of db.prepare("SELECT id FROM users WHERE role = 'admin'").all()) notify(db, a.id, `${r.name} v${latest.number} is waiting for review`, `/admin#v${latest.id}`);
  return { room_id: r.room_id, slug: r.slug, version: latest.number, status: 'submitted', public: !!r.approved_version_id };
}

// ---- placement -------------------------------------------------------------
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function freeAttachCells(db) {
  const taken = db.prepare(`SELECT l.gx, l.gy, l.kind FROM world_locations l LEFT JOIN rooms r ON r.location_id = l.id WHERE l.kind = 'plaza' OR r.approved_version_id IS NOT NULL`).all();
  const occupied = new Set(db.prepare('SELECT gx, gy FROM world_locations').all().map(c => `${c.gx},${c.gy}`));
  const out = new Map();
  for (const c of taken) for (const [dx, dy] of N4) {
    const k = `${c.gx + dx},${c.gy + dy}`;
    if (!occupied.has(k)) out.set(k, { gx: c.gx + dx, gy: c.gy + dy });
  }
  // Prefer cells closest to the plaza centre (0.5, 0.5), then by angle for stable spiral growth.
  return [...out.values()].sort((a, b) => (Math.hypot(a.gx - 0.5, a.gy - 0.5) - Math.hypot(b.gx - 0.5, b.gy - 0.5)) || (Math.atan2(a.gy - 0.5, a.gx - 0.5) - Math.atan2(b.gy - 0.5, b.gx - 0.5)));
}

// ---- admin -----------------------------------------------------------------
export function adminAllRooms(db) {
  const rows = db.prepare(`SELECT r.id AS room_id, r.approved_version_id, b.slug, b.name, b.is_seed, u.username AS owner, u.display_name AS owner_name, l.gx, l.gy
    FROM rooms r JOIN businesses b ON b.id = r.business_id LEFT JOIN users u ON u.id = b.owner_id LEFT JOIN world_locations l ON l.id = r.location_id
    ORDER BY r.id DESC`).all();
  return rows.map(r => {
    const latest = db.prepare('SELECT id, number, status, source, updated_at, content_json FROM room_versions WHERE room_id = ? ORDER BY number DESC LIMIT 1').get(r.room_id);
    const c = latest ? JSON.parse(latest.content_json) : {};
    return {
      room_id: r.room_id, slug: r.slug, name: r.name, owner: r.owner || 'seed', owner_name: r.owner_name || 'Seeded',
      sample: !!r.is_seed, approved_version_id: r.approved_version_id, public: !!r.approved_version_id,
      location: r.gx != null ? { gx: r.gx, gy: r.gy } : null,
      latest_version_id: latest?.id || null, latest_number: latest?.number || null, latest_status: latest?.status || null,
      category: c.profile?.category || 'Room', style: c.room?.exterior?.style || 'auto',
      votes: voteSummary(db, r.room_id, null),
    };
  });
}

export function reviewQueue(db) {
  return db.prepare(`SELECT v.id AS version_id, v.number, v.status, v.source, v.submitted_at, v.content_json, r.id AS room_id, r.approved_version_id, b.slug, b.name, u.username AS owner, u.display_name AS owner_name
    FROM room_versions v JOIN rooms r ON r.id = v.room_id JOIN businesses b ON b.id = r.business_id LEFT JOIN users u ON u.id = b.owner_id
    WHERE v.status = 'submitted' ORDER BY v.submitted_at`).all().map(v => ({
    version_id: v.version_id, room_id: v.room_id, slug: v.slug, name: v.name, owner: v.owner, owner_name: v.owner_name, number: v.number, source: v.source, submitted_at: v.submitted_at,
    is_revision: !!v.approved_version_id, content: JSON.parse(v.content_json), image: assetFor(db, v.version_id),
    live: v.approved_version_id ? { number: db.prepare('SELECT number FROM room_versions WHERE id = ?').get(v.approved_version_id).number, content: JSON.parse(db.prepare('SELECT content_json FROM room_versions WHERE id = ?').get(v.approved_version_id).content_json), image: assetFor(db, v.approved_version_id) } : null,
    history: db.prepare(`SELECT v2.number, v2.status, rv.decision, rv.feedback, rv.created_at FROM room_versions v2 LEFT JOIN room_reviews rv ON rv.version_id = v2.id WHERE v2.room_id = ? AND v2.id != ? ORDER BY v2.number DESC`).all(v.room_id, v.version_id),
  }));
}

export function decide(db, admin, versionId, decision, feedback, placeAt) {
  if (!['approved', 'rejected'].includes(decision)) throw bad('decision must be approved or rejected');
  if (decision === 'rejected' && !String(feedback || '').trim()) throw bad('Write a note so the owner knows what to change');
  return tx(db, () => {
    const v = db.prepare('SELECT v.*, r.approved_version_id, r.location_id, b.owner_id, b.name, b.slug, b.id AS business_id FROM room_versions v JOIN rooms r ON r.id = v.room_id JOIN businesses b ON b.id = r.business_id WHERE v.id = ?').get(versionId);
    if (!v) throw notFound('Version not found');
    if (v.status !== 'submitted') throw bad(`Version is ${v.status}, not submitted`);
    db.prepare('INSERT INTO room_reviews (version_id, admin_id, decision, feedback) VALUES (?, ?, ?, ?)').run(versionId, admin.id, decision, feedback ? String(feedback).slice(0, 2000) : null);
    let location = null;
    if (decision === 'approved') {
      if (v.approved_version_id) db.prepare("UPDATE room_versions SET status = 'superseded', updated_at = ? WHERE id = ?").run(now(), v.approved_version_id);
      db.prepare("UPDATE room_versions SET status = 'approved', updated_at = ? WHERE id = ?").run(now(), versionId);
      let locId = v.location_id;
      if (!locId) {
        const free = freeAttachCells(db);
        const cell = placeAt ? free.find(c => c.gx === placeAt.gx && c.gy === placeAt.gy) : free[0];
        if (!cell) throw bad('That cell is not a free edge next to the plaza or an approved room');
        locId = Number(db.prepare("INSERT INTO world_locations (kind, gx, gy) VALUES ('room', ?, ?)").run(cell.gx, cell.gy).lastInsertRowid);
        location = cell;
      }
      const content = JSON.parse(v.content_json);
      db.prepare('UPDATE rooms SET approved_version_id = ?, location_id = ? WHERE id = ?').run(versionId, locId, v.room_id);
      db.prepare('UPDATE businesses SET name = ?, website = ? WHERE id = ?').run(content.profile.name, content.profile.primary_link?.url ?? null, v.business_id);
    } else {
      db.prepare("UPDATE room_versions SET status = 'rejected', updated_at = ? WHERE id = ?").run(now(), versionId);
    }
    logActivity(db, admin.id, 'web', `room.${decision}`, { slug: v.slug, version: v.number, feedback });
    if (v.owner_id) notify(db, v.owner_id, decision === 'approved' ? `${v.name} v${v.number} is live on the map` : `${v.name} v${v.number} was sent back: ${feedback}`, decision === 'approved' ? `/vibe/p/${v.slug}` : '/account');
    return { version_id: versionId, decision, location };
  });
}

// ---- votes -----------------------------------------------------------------
export function castVote(db, user, slug, value) {
  if (![1, -1, 0].includes(value)) throw bad('value must be 1, -1 or 0 (clear)');
  const r = getRoomBySlug(db, slug);
  if (!r || !r.approved_version_id) throw notFound('Room not found');
  if (!db.prepare("SELECT 1 FROM memberships WHERE user_id = ? AND status = 'active'").get(user.id)) throw new HttpError(402, 'membership_required', 'Only members can vote');
  const before = voteSummary(db, r.room_id, user.id);
  if (value === 0) db.prepare('DELETE FROM votes WHERE user_id = ? AND room_id = ?').run(user.id, r.room_id);
  else db.prepare('INSERT INTO votes (user_id, room_id, value) VALUES (?, ?, ?) ON CONFLICT(user_id, room_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').run(user.id, r.room_id, value);
  const after = voteSummary(db, r.room_id, user.id);
  logActivity(db, user.id, 'web', 'vote', { slug, value });
  return { ...after, tiles_changed: after.tiles - before.tiles };
}

export function placeAndPublishRoom(db, user, roomRef, { gx, gy, actor = 'mcp' } = {}) {
  const r = resolveOwnedRoom(db, user, roomRef);
  return tx(db, () => {
    const latest = db.prepare('SELECT * FROM room_versions WHERE room_id = ? ORDER BY number DESC LIMIT 1').get(r.room_id);
    if (!latest) throw bad('Create a room draft first');
    const content = JSON.parse(latest.content_json);
    const hasPng = !!db.prepare('SELECT 1 FROM room_assets WHERE version_id = ?').get(latest.id);
    const { ok, errors } = validateRoom(content, { forSubmit: true });
    const blocking = hasPng ? errors.filter(e => !e.startsWith('room.objects must contain a mainframe')) : errors;
    if (!ok && blocking.length) throw bad('Room is not ready to publish', { errors: blocking });
    if (r.approved_version_id && r.approved_version_id !== latest.id) {
      db.prepare("UPDATE room_versions SET status = 'superseded', updated_at = ? WHERE id = ?").run(now(), r.approved_version_id);
    }
    db.prepare("UPDATE room_versions SET status = 'approved', submitted_at = COALESCE(submitted_at, ?), updated_at = ? WHERE id = ?").run(now(), now(), latest.id);
    let locId = r.location_id, cell = r.gx != null ? { gx: r.gx, gy: r.gy } : null;
    if (!locId) {
      const free = freeAttachCells(db);
      cell = Number.isInteger(gx) && Number.isInteger(gy) ? free.find(c => c.gx === gx && c.gy === gy) : free[0];
      if (!cell) throw bad('Chosen cell is not a free edge next to the plaza or an approved room', { free_cells: free.slice(0, 8) });
      locId = Number(db.prepare("INSERT INTO world_locations (kind, gx, gy) VALUES ('room', ?, ?)").run(cell.gx, cell.gy).lastInsertRowid);
    }
    db.prepare('UPDATE rooms SET approved_version_id = ?, location_id = ? WHERE id = ?').run(latest.id, locId, r.room_id);
    db.prepare('UPDATE businesses SET name = ?, website = ? WHERE id = ?').run(content.profile.name, content.profile.primary_link?.url ?? null, r.business_id);
    logActivity(db, user.id, actor, 'room.published', { slug: r.slug, version: latest.number, cell });
    return { room_id: r.room_id, slug: r.slug, version: latest.number, status: 'approved', public: true, location: cell, public_url: `/vibe/p/${r.slug}` };
  });
}

export function moveRoomPlot(db, user, roomRef, gx, gy, actor = 'mcp') {
  const r = resolveOwnedRoom(db, user, roomRef);
  if (!Number.isInteger(gx) || !Number.isInteger(gy)) throw bad('gx and gy must be integers');
  return tx(db, () => {
    const free = freeAttachCells(db);
    if (!free.some(c => c.gx === gx && c.gy === gy)) throw bad('Target cell is not a free buildable edge cell', { free_cells: free.slice(0, 10) });
    if (r.location_id) db.prepare('UPDATE world_locations SET gx = ?, gy = ? WHERE id = ?').run(gx, gy, r.location_id);
    else {
      const locId = Number(db.prepare("INSERT INTO world_locations (kind, gx, gy) VALUES ('room', ?, ?)").run(gx, gy).lastInsertRowid);
      db.prepare('UPDATE rooms SET location_id = ? WHERE id = ?').run(locId, r.room_id);
    }
    logActivity(db, user.id, actor, 'room.moved', { slug: r.slug, gx, gy });
    return { room_id: r.room_id, slug: r.slug, location: { gx, gy } };
  });
}

function deepMerge(a, b) {
  if (Array.isArray(b) || typeof b !== 'object' || b === null) return b;
  const out = { ...(typeof a === 'object' && a && !Array.isArray(a) ? a : {}) };
  for (const [k, v] of Object.entries(b)) out[k] = (v && typeof v === 'object' && !Array.isArray(v)) ? deepMerge(out[k], v) : v;
  return out;
}
