// Room content validation: types, lengths, URLs, colours, grid bounds, collisions, required objects.
import { SCHEMA_ID, FOOTPRINT, CATALOG, INTERACTIONS, EXTERIOR_STYLES, EXTERIOR_ROOFS, EXTERIOR_FEATURES } from './template.mjs';

const HEX = /^#[0-9a-fA-F]{6}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const GX = FOOTPRINT.cells.x, GY = FOOTPRINT.cells.y;

function str(v, path, max, errors, { required = false } = {}) {
  if (v === undefined || v === null || v === '') { if (required) errors.push(`${path} is required`); return undefined; }
  if (typeof v !== 'string') { errors.push(`${path} must be a string`); return undefined; }
  const s = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (s.length > max) errors.push(`${path} is longer than ${max} characters`);
  return s.slice(0, max);
}
function url(v, path, errors, { required = false } = {}) {
  const s = str(v, path, 400, errors, { required });
  if (s === undefined) return undefined;
  try {
    const u = new URL(s);
    if (!['http:', 'https:', 'mailto:'].includes(u.protocol)) { errors.push(`${path} must be http(s) or mailto`); return undefined; }
    return u.toString();
  } catch { errors.push(`${path} is not a valid URL`); return undefined; }
}
function color(v, path, errors) {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || !HEX.test(v)) { errors.push(`${path} must be a #RRGGBB colour`); return undefined; }
  return v.toUpperCase();
}
function link(v, path, errors) {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'object') { errors.push(`${path} must be an object {label,url}`); return undefined; }
  return { label: str(v.label, `${path}.label`, 40, errors, { required: true }), url: url(v.url, `${path}.url`, errors, { required: true }) };
}

export function validateRoom(input, { forSubmit = false } = {}) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['content must be a JSON object'] };
  if (input.schema !== undefined && input.schema !== SCHEMA_ID) errors.push(`schema must be "${SCHEMA_ID}"`);
  const p = input.profile || {};
  const r = input.room || {};
  if (typeof p !== 'object') errors.push('profile must be an object');
  if (typeof r !== 'object') errors.push('room must be an object');

  const profile = {
    name: str(p.name, 'profile.name', 48, errors, { required: true }),
    tagline: str(p.tagline, 'profile.tagline', 120, errors, { required: forSubmit }),
    headline: str(p.headline, 'profile.headline', 120, errors),
    category: str(p.category, 'profile.category', 40, errors),
    location: str(p.location, 'profile.location', 80, errors),
    story: str(p.story, 'profile.story', 1500, errors, { required: forSubmit }),
    audience: str(p.audience, 'profile.audience', 300, errors),
    problem: str(p.problem, 'profile.problem', 300, errors),
    price: str(p.price, 'profile.price', 120, errors),
    primary_link: link(p.primary_link, 'profile.primary_link', errors),
    contact: link(p.contact, 'profile.contact', errors),
  };
  if (forSubmit && !profile.primary_link) errors.push('profile.primary_link is required');
  if (p.metric != null) {
    const m = p.metric;
    profile.metric = { label: str(m.label, 'profile.metric.label', 40, errors, { required: true }), value: str(m.value, 'profile.metric.value', 40, errors, { required: true }), as_of: str(m.as_of, 'profile.metric.as_of', 10, errors, { required: true }) };
    if (profile.metric.as_of && !DATE.test(profile.metric.as_of)) errors.push('profile.metric.as_of must be YYYY-MM-DD (metrics must be dated)');
  }
  profile.featured = [];
  if (p.featured != null) {
    if (!Array.isArray(p.featured)) errors.push('profile.featured must be an array');
    else {
      if (p.featured.length > 6) errors.push('profile.featured allows at most 6 items');
      p.featured.slice(0, 6).forEach((f, i) => profile.featured.push({
        title: str(f?.title, `profile.featured[${i}].title`, 60, errors, { required: true }),
        description: str(f?.description, `profile.featured[${i}].description`, 200, errors),
        url: url(f?.url, `profile.featured[${i}].url`, errors),
      }));
    }
  }
  profile.updates = [];
  if (p.updates != null) {
    if (!Array.isArray(p.updates)) errors.push('profile.updates must be an array');
    else p.updates.slice(0, 10).forEach((u, i) => {
      const d = str(u?.date, `profile.updates[${i}].date`, 10, errors, { required: true });
      if (d && !DATE.test(d)) errors.push(`profile.updates[${i}].date must be YYYY-MM-DD`);
      profile.updates.push({ date: d, text: str(u?.text, `profile.updates[${i}].text`, 280, errors, { required: true }) });
    });
  }

  const t = r.theme || {};
  const room = {
    theme: { floor: color(t.floor, 'room.theme.floor', errors) || '#EFE6D2', walls: color(t.walls, 'room.theme.walls', errors) || '#F7F3EA', accent: color(t.accent, 'room.theme.accent', errors) || '#4FC9B8', sign: color(t.sign, 'room.theme.sign', errors) || '#F2C06B', screen: color(t.screen, 'room.theme.screen', errors) || '#72C6BD' },
    sign_text: str(r.sign_text, 'room.sign_text', 24, errors),
    objects: [],
  };
  if (r.exterior != null) {
    if (typeof r.exterior !== 'object' || Array.isArray(r.exterior)) errors.push('room.exterior must be an object');
    else {
      const ex = r.exterior, extOut = {};
      if (ex.style !== undefined) {
        if (!EXTERIOR_STYLES.includes(ex.style)) errors.push(`room.exterior.style must be one of ${EXTERIOR_STYLES.join(', ')}`);
        else extOut.style = ex.style;
      }
      if (ex.roof !== undefined) {
        if (!EXTERIOR_ROOFS.includes(ex.roof)) errors.push(`room.exterior.roof must be one of ${EXTERIOR_ROOFS.join(', ')}`);
        else extOut.roof = ex.roof;
      }
      for (const ck of ['facade_color', 'trim_color', 'door_color', 'awning_color', 'glow_color']) {
        const cVal = color(ex[ck], `room.exterior.${ck}`, errors);
        if (cVal) extOut[ck] = cVal;
      }
      if (ex.preview_floors !== undefined) {
        const pf = Number(ex.preview_floors);
        if (!Number.isInteger(pf) || pf < 1 || pf > 4) errors.push('room.exterior.preview_floors must be an integer 1..4');
        else extOut.preview_floors = pf;
      }
      if (ex.features !== undefined) {
        if (!Array.isArray(ex.features)) errors.push('room.exterior.features must be an array');
        else extOut.features = [...new Set(ex.features.filter(f => EXTERIOR_FEATURES.includes(f)))].slice(0, 12);
      }
      if (Object.keys(extOut).length) room.exterior = extOut;
    }
  }

  const objs = r.objects ?? [];
  if (!Array.isArray(objs)) errors.push('room.objects must be an array');
  else {
    if (objs.length > 40) errors.push('room.objects allows at most 40 objects');
    const floorGrid = new Map(), rugGrid = new Map(), wallUse = { north: new Map(), west: new Map() };
    const ids = new Set();
    let mainframes = 0;
    objs.slice(0, 40).forEach((o, i) => {
      const path = `room.objects[${i}]`;
      if (!o || typeof o !== 'object') { errors.push(`${path} must be an object`); return; }
      const def = CATALOG[o.type];
      if (!def) { errors.push(`${path}.type "${o.type}" is not in the catalog`); return; }
      const id = str(o.id, `${path}.id`, 24, errors) || `${o.type}_${i}`;
      if (ids.has(id)) errors.push(`${path}.id "${id}" is duplicated`);
      ids.add(id);
      const rotation = o.rotation ?? 0;
      if (![0, 90, 180, 270].includes(rotation)) errors.push(`${path}.rotation must be 0, 90, 180 or 270`);
      const interaction = o.interaction ?? (o.type === 'mainframe' ? 'open_profile' : 'none');
      if (!INTERACTIONS.includes(interaction)) errors.push(`${path}.interaction must be one of ${INTERACTIONS.join(', ')}`);
      if (o.type === 'mainframe') { mainframes++; if (interaction !== 'open_profile') errors.push(`${path}: the mainframe must use interaction "open_profile"`); }
      const out = { id, type: o.type, rotation, interaction, color: color(o.color, `${path}.color`, errors), label: str(o.label, `${path}.label`, 40, errors) };
      if (interaction === 'open_link') out.url = url(o.url, `${path}.url`, errors, { required: true });
      if (interaction === 'show_text') out.text = str(o.text, `${path}.text`, 400, errors, { required: true });

      if (def.layer === 'wall') {
        const wall = o.wall;
        if (!['north', 'west'].includes(wall)) { errors.push(`${path}.wall must be "north" or "west"`); return; }
        const pos = wall === 'north' ? o.x : o.y;
        if (!Number.isInteger(pos)) { errors.push(`${path}.${wall === 'north' ? 'x' : 'y'} must be an integer`); return; }
        if (pos < 0 || pos + def.w > (wall === 'north' ? GX : GY)) { errors.push(`${path} does not fit on the ${wall} wall (0..${(wall === 'north' ? GX : GY) - 1})`); return; }
        for (let k = pos; k < pos + def.w; k++) {
          const other = wallUse[wall].get(k);
          if (other) { errors.push(`${path} overlaps "${other}" on the ${wall} wall`); return; }
        }
        for (let k = pos; k < pos + def.w; k++) wallUse[wall].set(k, id);
        Object.assign(out, { wall, [wall === 'north' ? 'x' : 'y']: pos });
      } else {
        if (!Number.isInteger(o.x) || !Number.isInteger(o.y)) { errors.push(`${path}.x and .y must be integers`); return; }
        const [w, d] = rotation % 180 === 0 ? [def.w, def.d] : [def.d, def.w];
        if (o.x < 0 || o.y < 0 || o.x + w > GX || o.y + d > GY) { errors.push(`${path} (${o.type} ${w}×${d} at ${o.x},${o.y}) is outside the 12×12 footprint`); return; }
        const grid = def.layer === 'rug' ? rugGrid : floorGrid;
        for (let x = o.x; x < o.x + w; x++) for (let y = o.y; y < o.y + d; y++) {
          const other = grid.get(`${x},${y}`);
          if (other) { errors.push(`${path} overlaps "${other}" at cell ${x},${y}`); return; }
          if (def.layer !== 'rug' && FOOTPRINT.keep_clear_cells.some(([cx, cy]) => cx === x && cy === y)) { errors.push(`${path} blocks the entrance at cell ${x},${y}`); return; }
        }
        for (let x = o.x; x < o.x + w; x++) for (let y = o.y; y < o.y + d; y++) grid.set(`${x},${y}`, id);
        Object.assign(out, { x: o.x, y: o.y });
      }
      for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
      room.objects.push(out);
    });
    if (mainframes > 1) errors.push('room.objects may contain only one mainframe');
    if (forSubmit && mainframes === 0) errors.push('room.objects must contain a mainframe (it opens your profile)');
  }
  for (const k of Object.keys(profile)) if (profile[k] === undefined) delete profile[k];
  if (room.sign_text === undefined) delete room.sign_text;
  return { ok: errors.length === 0, errors, content: { schema: SCHEMA_ID, profile, room } };
}

export function slugify(name) {
  return String(name || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'room';
}
