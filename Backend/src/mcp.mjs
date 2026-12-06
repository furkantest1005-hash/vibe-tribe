// MCP server, Streamable HTTP transport (JSON responses), protocol 2025-03-26 / 2025-06-18 / 2025-11-25.
// Every call is authenticated: an OAuth access token from account linking, or a Vibe Tribe API key as a Bearer token.
// Exposes 40 tools covering account, room architecture & furniture, building exteriors, cities/districts, world props, NPCs & events.
import { randomToken, principalFromBearer, touchConnection } from './auth.mjs';
import { json, readJson, send, bad, notFound, HttpError } from './http.mjs';
import { roomTemplate, ART_GUIDELINES, PNG_SPEC, CATALOG, EXTERIOR_STYLES, EXTERIOR_ROOFS, EXTERIOR_FEATURES, FOOTPRINT } from './template.mjs';
import { validateRoom } from './validate.mjs';
import {
  eligibility, assertCanBuild, createDraft, updateDraft, submitForReview,
  myRooms, roomStatusForOwner, getVersionForOwner, logActivity,
  publicWorld, publicProfile, freeAttachCells, getRoomBySlug, castVote,
  placeAndPublishRoom, moveRoomPlot, worldEdits,
} from './rooms.mjs';
import { saveRoomPng } from './uploads.mjs';
import { rateLimit } from './ratelimit.mjs';
import { now } from './db.mjs';

const SUPPORTED = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const sessions = new Map(); // Mcp-Session-Id -> { userId, created, protocol }

const ISLAND_CATALOG = [
  { id: 'main', name: 'Tribe Square & Plaza', x: 0, z: 0, kind: 'capital', description: 'Central plaza surrounded by member studios, civic halls, cafes, cinema and market.' },
  { id: 'review', name: 'Review Island', x: -135, z: -90, kind: 'civic', description: 'Home of the Review Hall where new buildings are inspected and voted on.' },
  { id: 'dock', name: 'Harbour Docks', x: 0, z: 120, kind: 'port', description: 'Ferry pier connecting Tribe Square across the bay.' },
  { id: 'light', name: 'Lighthouse Point', x: -107, z: -29, kind: 'landmark', description: 'Coastal beacon with an interactive climbable viewing gallery.' },
  { id: 'beach', name: 'Sunset Beach', x: 165, z: 120, kind: 'leisure', description: 'Sandy waterfront, surf shop, dive station and beach boardwalk.' },
  { id: 'airport', name: 'Tribe Skyport', x: 330, z: 62, kind: 'transport', description: 'Airport terminal, hangar, runway and scenic propeller flights.' },
  { id: 'festival', name: 'Festival Isle', x: -250, z: 180, kind: 'events', description: 'Concert mainstage, Ferris wheel, carousel and arcade.' },
  { id: 'forest', name: 'Whispering Pines', x: -270, z: -170, kind: 'nature', description: 'Timber cabins, campfire circle, hiking trails and hedge maze.' },
  { id: 'farm', name: 'Windmill Farm', x: 250, z: -190, kind: 'rural', description: 'Pastoral cottages, windmill, sheep/cows, hot-air balloon launch.' },
  { id: 'cape', name: 'Observatory Cape', x: 240, z: 10, kind: 'tech', description: 'Rocket launchpad, mission control and observatory.' },
  { id: 'cove', name: 'Crystal Cove', x: -190, z: 80, kind: 'nature', description: 'Rocky lagoon, yacht harbor and quiet cliffside overlook.' },
  { id: 'maker', name: 'Maker Isle', x: -155, z: -245, kind: 'industry', description: 'Community workshop, maker yard and prototype docks.' },
  { id: 'prison', name: 'Ironrock Island', x: 285, z: -70, kind: 'civic', description: 'Ironrock Correctional Center with cellblock, mess hall and yard.' },
  { id: 'marina', name: 'Palm Marina', x: 95, z: 185, kind: 'port', description: 'Yacht club charter desk and luxury pier.' },
  { id: 'ember', name: 'Ember Ridge', x: -320, z: 35, kind: 'leisure', description: 'Thermal hot springs and volcanic cliffs.' },
  { id: 'lotus', name: 'Lotus Sanctuary', x: 140, z: -265, kind: 'culture', description: 'Tranquil garden peninsula and meditation pavilion.' },
];

const MCP_PRESETS = {
  ai_lab: {
    sign_text: 'AI STUDIO',
    theme: { floor: '#E8ECF2', walls: '#F7F8FA', accent: '#6C5CE7', sign: '#F2C06B', screen: '#5CE1E6' },
    exterior: { style: 'studio', roof: 'glass', features: ['neon_sign', 'planters', 'solar_panels'] },
    objects: [
      { id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' },
      { id: 'sw1', type: 'screen_wall', wall: 'north', x: 3, label: 'LIVE MODEL' },
      { id: 'sg1', type: 'sign', wall: 'west', y: 4 },
      { id: 'md1', type: 'monitor_desk', x: 1, y: 1, rotation: 0, label: 'DEV RIG' },
      { id: 'ch1', type: 'chair', x: 1, y: 2, rotation: 180 },
      { id: 'sr1', type: 'server_rack', x: 11, y: 2, rotation: 0 },
      { id: 'sf1', type: 'sofa', x: 8, y: 8, rotation: 0 },
      { id: 'rg1', type: 'rug', x: 4, y: 5, color: '#B9A7F2' },
      { id: 'p1', type: 'tall_plant', x: 0, y: 10, rotation: 0 },
    ],
  },
  creator: {
    sign_text: 'ON AIR',
    theme: { floor: '#2A2F3A', walls: '#3A4150', accent: '#E5484D', sign: '#F2C06B', screen: '#72C6BD' },
    exterior: { style: 'studio', roof: 'terrace', features: ['neon_sign', 'awning', 'balcony'] },
    objects: [
      { id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' },
      { id: 'sw1', type: 'screen_wall', wall: 'north', x: 2, label: 'ON AIR' },
      { id: 'md1', type: 'monitor_desk', x: 2, y: 2, rotation: 0 },
      { id: 'ch1', type: 'chair', x: 2, y: 3, rotation: 180 },
      { id: 'mc1', type: 'microphone', x: 4, y: 4, rotation: 0 },
      { id: 'cm1', type: 'camera_tripod', x: 4, y: 7, rotation: 180 },
      { id: 'rl1', type: 'ring_light', x: 2, y: 7, rotation: 0 },
      { id: 'sf1', type: 'sofa', x: 8, y: 8, rotation: 0 },
      { id: 'p1', type: 'tall_plant', x: 11, y: 10, rotation: 0 },
    ],
  },
  showroom: {
    sign_text: 'SHOWROOM',
    theme: { floor: '#DDEFF5', walls: '#F2FAFC', accent: '#3C8DDB', sign: '#5DBB63', screen: '#72C6BD' },
    exterior: { style: 'gallery', roof: 'dome', features: ['patio_tables', 'planters', 'awning'] },
    objects: [
      { id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' },
      { id: 'sw1', type: 'screen_wall', wall: 'north', x: 2, label: 'PRODUCT DEMO' },
      { id: 'ct1', type: 'counter', x: 3, y: 4, rotation: 0, label: 'WELCOME' },
      { id: 'k1', type: 'kiosk', x: 8, y: 5, rotation: 0, label: 'TRY NOW' },
      { id: 'ac1', type: 'armchair', x: 1, y: 8, rotation: 0 },
      { id: 'tb1', type: 'coffee_table', x: 2, y: 9, rotation: 0 },
      { id: 'wb1', type: 'whiteboard', x: 7, y: 8, rotation: 0 },
      { id: 'p1', type: 'tall_plant', x: 0, y: 0, rotation: 0 },
    ],
  },
  lounge: {
    sign_text: 'CHILL HQ',
    theme: { floor: '#C9935F', walls: '#F7F3EA', accent: '#5DBB63', sign: '#F2C06B', screen: '#72C6BD' },
    exterior: { style: 'clubhouse', roof: 'garden', features: ['rooftop_garden', 'bunting', 'string_lights', 'patio_tables'] },
    objects: [
      { id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' },
      { id: 'wn1', type: 'window', wall: 'north', x: 2 },
      { id: 'bs1', type: 'bookshelf', x: 0, y: 2, rotation: 90 },
      { id: 'sf1', type: 'sofa', x: 4, y: 3, rotation: 0 },
      { id: 'tb1', type: 'coffee_table', x: 4, y: 5, rotation: 0 },
      { id: 'ar1', type: 'arcade', x: 11, y: 5, rotation: 270, label: 'ARCADE' },
      { id: 'lp1', type: 'lamp', x: 2, y: 8, rotation: 0 },
      { id: 'rg1', type: 'rug', x: 4, y: 4, color: '#F2C06B' },
      { id: 'p1', type: 'tall_plant', x: 0, y: 10, rotation: 0 },
    ],
  },
  cyber_hq: {
    sign_text: 'CYBER OPS',
    theme: { floor: '#1B2230', walls: '#252E40', accent: '#4FC9B8', sign: '#F2C06B', screen: '#5CE1E6' },
    exterior: { style: 'tower', roof: 'flat', features: ['neon_sign', 'solar_panels', 'balcony', 'flag'] },
    objects: [
      { id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' },
      { id: 'sr1', type: 'server_rack', x: 11, y: 1, rotation: 0 },
      { id: 'sr2', type: 'server_rack', x: 11, y: 2, rotation: 0 },
      { id: 'sw1', type: 'screen_wall', wall: 'north', x: 2, label: 'NET GRID' },
      { id: 'md1', type: 'monitor_desk', x: 2, y: 3, rotation: 0 },
      { id: 'md2', type: 'monitor_desk', x: 5, y: 3, rotation: 0 },
      { id: 'ch1', type: 'chair', x: 2, y: 4, rotation: 180 },
      { id: 'ch2', type: 'chair', x: 5, y: 4, rotation: 180 },
      { id: 'rg1', type: 'rug', x: 3, y: 5, color: '#2FA394' },
    ],
  },
};

const roomContentSchema = {
  type: 'object',
  description: 'Room content following vibetribe.room/1 (profile + room{theme, sign_text, exterior, objects[]}).',
  properties: {
    profile: { type: 'object', description: 'Public profile fields: name, tagline, headline, story, category, location, primary_link{label,url}, contact{label,url}, metric, featured[], updates[]' },
    room: { type: 'object', description: 'theme{floor,walls,accent,sign,screen}, sign_text, exterior{style,roof,facade_color,trim_color,door_color,awning_color,glow_color,features[],preview_floors}, objects[]' },
  },
};
const roomRef = { type: 'string', description: 'Room slug or numeric id (optional, defaults to your room).' };

// Exactly 40 MCP tools automatically available for connected AI agents (OAuth & API key).
const TOOLS = [
  // ---- Account & System (8) ----
  { name: 'whoami', title: 'Who am I linked as', description: 'Shows your linked Vibe Tribe account, membership, simulated payment, connections and rooms.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'get_room_template', title: 'Get room template', description: 'Returns the 12x12 room footprint, camera, lighting, object catalog, placement rules and an example JSON.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'get_art_guidelines', title: 'Get art guidelines', description: 'Returns the art direction, palette, do/don\'t list and transparent PNG specification.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'get_room_brief_pdf', title: 'Get room brief PDF link', description: 'Returns the authenticated download URL for the 6-page room brief PDF.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'list_my_connections', title: 'List agent connections', description: 'Lists all MCP OAuth clients and API keys connected to this account with timestamps.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'list_activity_logs', title: 'List recent activity logs', description: 'Returns the latest actions performed by you or your AI agent on Vibe Tribe.', inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 50 } } }, annotations: { readOnlyHint: true } },
  { name: 'list_furniture_catalog', title: 'List furniture & exterior catalog', description: 'Lists all 40+ 3D interior objects, wall items, exterior architectural styles, roof types and outdoor features.', inputSchema: { type: 'object', properties: { layer: { type: 'string', enum: ['all', 'floor', 'rug', 'wall'] } } }, annotations: { readOnlyHint: true } },
  { name: 'validate_room_design', title: 'Validate room design JSON', description: 'Dry-run checks your room JSON for collisions, out-of-bounds placement, URL format, and submit readiness.', inputSchema: { type: 'object', properties: { content: roomContentSchema, for_submit: { type: 'boolean' } }, required: ['content'] }, annotations: { readOnlyHint: true } },

  // ---- Room Layout & Furniture (10) ----
  { name: 'create_room_draft', title: 'Create room draft', description: 'Creates your room as draft v1 on the server.', inputSchema: { type: 'object', properties: { content: roomContentSchema }, required: ['content'] } },
  { name: 'update_room_draft', title: 'Update room draft', description: 'Deep-merges or replaces (replace=true) your newest room draft.', inputSchema: { type: 'object', properties: { room: roomRef, content: roomContentSchema, replace: { type: 'boolean' } }, required: ['content'] } },
  { name: 'get_room_draft', title: 'Get room draft JSON', description: 'Returns the full JSON content and asset info of your latest or specific room version.', inputSchema: { type: 'object', properties: { room: roomRef, version: { type: 'integer' } } }, annotations: { readOnlyHint: true } },
  { name: 'get_room_status', title: 'Get room status', description: 'Returns room versions, review status, admin feedback, map coordinates and public link.', inputSchema: { type: 'object', properties: { room: roomRef } }, annotations: { readOnlyHint: true } },
  { name: 'add_room_object', title: 'Add room object', description: 'Places a new piece of furniture or wall item in your room draft. Auto-finds a valid cell if x/y are omitted.', inputSchema: { type: 'object', properties: { room: roomRef, type: { type: 'string' }, x: { type: 'integer' }, y: { type: 'integer' }, wall: { type: 'string', enum: ['north', 'west'] }, rotation: { type: 'integer', enum: [0, 90, 180, 270] }, color: { type: 'string' }, label: { type: 'string' }, interaction: { type: 'string' }, url: { type: 'string' }, text: { type: 'string' } }, required: ['type'] } },
  { name: 'move_or_rotate_object', title: 'Move or rotate object', description: 'Moves, rotates, recolors or relabels an existing object inside your room draft by object id.', inputSchema: { type: 'object', properties: { room: roomRef, id: { type: 'string' }, x: { type: 'integer' }, y: { type: 'integer' }, rotation: { type: 'integer', enum: [0, 90, 180, 270] }, color: { type: 'string' }, label: { type: 'string' } }, required: ['id'] } },
  { name: 'remove_room_object', title: 'Remove room object', description: 'Removes a placed object by its id from your room draft.', inputSchema: { type: 'object', properties: { room: roomRef, id: { type: 'string' } }, required: ['id'] } },
  { name: 'clear_room_objects', title: 'Clear room objects', description: 'Clears furniture objects from your room draft (optionally keeping only the mainframe).', inputSchema: { type: 'object', properties: { room: roomRef, keep_mainframe: { type: 'boolean' } } } },
  { name: 'apply_room_preset', title: 'Apply room preset', description: 'Applies a complete studio design preset (ai_lab, creator, showroom, lounge, cyber_hq) including exterior & furniture.', inputSchema: { type: 'object', properties: { room: roomRef, preset: { type: 'string', enum: Object.keys(MCP_PRESETS) } }, required: ['preset'] } },
  { name: 'set_room_theme', title: 'Set room theme & sign', description: 'Sets room colors (floor, walls, accent, sign, screen hex) and sign_text.', inputSchema: { type: 'object', properties: { room: roomRef, floor: { type: 'string' }, walls: { type: 'string' }, accent: { type: 'string' }, sign: { type: 'string' }, screen: { type: 'string' }, sign_text: { type: 'string' } } } },

  // ---- Exterior, Profile & Publishing (8) ----
  { name: 'customize_building_exterior', title: 'Customize building exterior', description: 'Edits the outside look of your building: architecture style, roof, facade/trim/door/awning/glow colors, floors_preview and exterior features.', inputSchema: { type: 'object', properties: { room: roomRef, style: { type: 'string', enum: EXTERIOR_STYLES }, roof: { type: 'string', enum: EXTERIOR_ROOFS }, facade_color: { type: 'string' }, trim_color: { type: 'string' }, door_color: { type: 'string' }, awning_color: { type: 'string' }, glow_color: { type: 'string' }, preview_floors: { type: 'integer', minimum: 1, maximum: 4 }, features: { type: 'array', items: { type: 'string', enum: EXTERIOR_FEATURES } } } } },
  { name: 'toggle_exterior_feature', title: 'Toggle building exterior feature', description: 'Adds or removes a single exterior architectural feature (e.g. rooftop_garden, neon_sign, solar_panels, balcony, patio_tables).', inputSchema: { type: 'object', properties: { room: roomRef, feature: { type: 'string', enum: EXTERIOR_FEATURES }, enabled: { type: 'boolean' } }, required: ['feature'] } },
  { name: 'update_room_profile', title: 'Update room business profile', description: 'Updates public profile info: name, tagline, headline, story, category, location, primary_link, contact, price.', inputSchema: { type: 'object', properties: { room: roomRef, name: { type: 'string' }, tagline: { type: 'string' }, headline: { type: 'string' }, story: { type: 'string' }, category: { type: 'string' }, location: { type: 'string' }, price: { type: 'string' }, primary_link: { type: 'object' }, contact: { type: 'object' } } } },
  { name: 'submit_for_review', title: 'Submit for review', description: 'Submits your newest draft for admin review (also renders as your live preview in the world).', inputSchema: { type: 'object', properties: { room: roomRef } } },
  { name: 'publish_own_room_now', title: 'Publish & place own room on map', description: 'Publishes your ready room immediately onto a free buildable map cell so everyone can visit, enter and vote on it.', inputSchema: { type: 'object', properties: { room: roomRef, gx: { type: 'integer' }, gy: { type: 'integer' } } } },
  { name: 'move_room_plot', title: 'Move room to another plot', description: 'Relocates your placed building to another free edge cell (gx, gy) around Tribe Square.', inputSchema: { type: 'object', properties: { room: roomRef, gx: { type: 'integer' }, gy: { type: 'integer' } }, required: ['gx', 'gy'] } },
  { name: 'upload_room_png', title: 'Upload room PNG', description: 'Attaches a transparent 1024x1024 PNG (base64) to your newest draft after validation.', inputSchema: { type: 'object', properties: { room: roomRef, png_base64: { type: 'string' } }, required: ['png_base64'] } },
  { name: 'vote_room', title: 'Vote on a public room', description: 'Casts +1 (upvote), -1 (downvote) or 0 (clear) on any public room slug.', inputSchema: { type: 'object', properties: { slug: { type: 'string' }, value: { type: 'integer', enum: [1, -1, 0] } }, required: ['slug', 'value'] } },

  // ---- World, Cities & Districts (8) ----
  { name: 'get_world_overview', title: 'Get full world overview', description: 'Returns summary stats, rooms, custom world edits, free plots, live city events and NPCs.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'list_all_rooms', title: 'List all world rooms', description: 'Searches and filters all buildings in the city by query text or category.', inputSchema: { type: 'object', properties: { query: { type: 'string' }, category: { type: 'string' } } }, annotations: { readOnlyHint: true } },
  { name: 'inspect_room_or_building', title: 'Inspect room or city building', description: 'Returns detailed architecture, profile, location and vote data for a building slug or island id.', inputSchema: { type: 'object', properties: { slug: { type: 'string' } }, required: ['slug'] }, annotations: { readOnlyHint: true } },
  { name: 'list_islands_and_cities', title: 'List islands and city districts', description: 'Lists all 16 islands/districts, their coordinates, descriptions and any live AI customizations.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'update_city_district', title: 'Edit city / island district', description: 'Updates a city or island district name, tagline, accent color or theme persisted in the world.', inputSchema: { type: 'object', properties: { district_id: { type: 'string' }, name: { type: 'string' }, tagline: { type: 'string' }, accent: { type: 'string' } }, required: ['district_id'] } },
  { name: 'list_free_plots', title: 'List free buildable plots', description: 'Lists the nearest open buildable map coordinates (gx, gy) ready for new buildings.', inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 40 } } }, annotations: { readOnlyHint: true } },
  { name: 'set_world_environment', title: 'Set world time & weather', description: 'Changes the global world atmosphere: time_mode (auto, day, sunset, night) and weather (clear, rain, storm).', inputSchema: { type: 'object', properties: { time_mode: { type: 'string', enum: ['auto', 'day', 'sunset', 'night'] }, weather: { type: 'string', enum: ['auto', 'clear', 'rain', 'storm'] }, celebration: { type: 'string' } } } },
  { name: 'broadcast_world_announcement', title: 'Broadcast world banner announcement', description: 'Sets or clears the live announcement banner shown to visitors exploring Vibe Tribe.', inputSchema: { type: 'object', properties: { message: { type: 'string' }, accent: { type: 'string' } }, required: ['message'] } },

  // ---- Interactive Props, NPCs, Events & Guestbook (6) ----
  { name: 'post_guestbook_message', title: 'Sign room guestbook', description: 'Writes a public guestbook message on any public building.', inputSchema: { type: 'object', properties: { slug: { type: 'string' }, message: { type: 'string' } }, required: ['slug', 'message'] } },
  { name: 'place_world_prop', title: 'Place 3D prop in the world', description: 'Places a persistent 3D prop (tree, palm, fountain, lamp, bench, statue, billboard, flower_bed, stage, table, flag) anywhere in the city/islands.', inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: ['tree', 'palm', 'fountain', 'lamp', 'bench', 'statue', 'billboard', 'flower_bed', 'stage', 'table', 'flag'] }, x: { type: 'number' }, z: { type: 'number' }, label: { type: 'string' }, district: { type: 'string' }, color: { type: 'string' }, rotation: { type: 'number' }, scale: { type: 'number' } }, required: ['kind', 'x', 'z'] } },
  { name: 'update_world_prop', title: 'Edit placed 3D world prop', description: 'Updates coordinates, label, color, scale or rotation of an existing world prop by id.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, x: { type: 'number' }, z: { type: 'number' }, label: { type: 'string' }, color: { type: 'string' }, rotation: { type: 'number' }, scale: { type: 'number' } }, required: ['id'] } },
  { name: 'remove_world_prop', title: 'Remove world prop', description: 'Deletes an AI-placed world prop by id.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'spawn_world_npc', title: 'Spawn custom city NPC', description: 'Adds an interactive talking citizen/guide NPC anywhere in a district/city with custom name, role and dialogue.', inputSchema: { type: 'object', properties: { name: { type: 'string' }, role: { type: 'string' }, x: { type: 'number' }, z: { type: 'number' }, line: { type: 'string' }, district: { type: 'string' }, accent: { type: 'string' } }, required: ['name', 'x', 'z', 'line'] } },
  { name: 'manage_city_event', title: 'Create or update city event', description: 'Creates or closes a live festival/city event in any district with title, description and coin reward.', inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['create', 'end'] }, id: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, district: { type: 'string' }, x: { type: 'number' }, z: { type: 'number' }, reward_coins: { type: 'integer' } }, required: ['action'] } },
];

function ownRoomRef(db, user, ref) {
  if (ref) return ref;
  const mine = myRooms(db, user.id);
  if (!mine.length) throw new HttpError(404, 'no_room', 'You have no room yet. Call create_room_draft or apply_room_preset first.');
  return mine[0].room_id;
}

function findFreeSpot(objects, type, wantWall) {
  const def = CATALOG[type];
  if (!def) throw bad(`Unknown catalog type "${type}"`);
  if (def.layer === 'wall') {
    const wall = wantWall || 'north';
    for (let pos = 0; pos <= 12 - def.w; pos++) {
      const cand = [...objects, { id: `tmp_${Date.now()}`, type, wall, [wall === 'north' ? 'x' : 'y']: pos }];
      if (validateRoom({ profile: { name: 'tmp' }, room: { objects: cand } }).ok) return { wall, [wall === 'north' ? 'x' : 'y']: pos };
    }
    return null;
  }
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const cand = [...objects, { id: `tmp_${Date.now()}`, type, x, y, rotation: 0 }];
    if (validateRoom({ profile: { name: 'tmp' }, room: { objects: cand } }).ok) return { x, y };
  }
  return null;
}

function getOrCreateDraftContent(db, user, ref) {
  const mine = myRooms(db, user.id);
  if (!mine.length) {
    return {
      isNew: true,
      roomRef: null,
      content: {
        schema: 'vibetribe.room/1',
        profile: {
          name: `${user.display_name || user.username}'s Studio`.slice(0, 48),
          tagline: 'AI-crafted studio in Vibe Tribe.',
          story: 'Built live with an AI agent connected over MCP.',
          primary_link: { label: 'Visit Studio', url: 'https://vibetribe-islands.apps.breezedeploy.dev' },
        },
        room: { ...structuredClone(MCP_PRESETS.ai_lab), objects: [{ id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' }] },
      },
    };
  }
  const targetRef = ref || mine[0].room_id;
  const v = getVersionForOwner(db, user, targetRef);
  return { isNew: false, roomRef: targetRef, content: structuredClone(v.version.content) };
}

function saveContent(db, user, state, source, actor) {
  if (state.isNew) return createDraft(db, user, state.content, source, actor);
  return updateDraft(db, user, state.roomRef, state.content, source, actor, { replace: true });
}

async function callTool(db, cfg, principal, name, args = {}, base) {
  const user = principal.user, actor = principal.actor, source = principal.method === 'mcp' ? 'mcp' : 'api_key';
  switch (name) {
    // Account & System
    case 'whoami': {
      const e = eligibility(db, user.id);
      return { account: { username: user.username, display_name: user.display_name }, linked_via: principal.method, mcp_tools_available: TOOLS.length, member: e.member, listing_paid: e.paid, can_build: e.can_build, rooms: myRooms(db, user.id).map(r => ({ room_id: r.room_id, slug: r.slug, public: r.public, location: r.location })), next_step: !e.member ? `Join at ${base}/account` : !e.paid ? `Complete the simulated $10 listing payment at ${base}/account` : `Ready with ${TOOLS.length} tools!` };
    }
    case 'get_room_template': return roomTemplate();
    case 'get_art_guidelines': return { ...ART_GUIDELINES, png: PNG_SPEC, brief_pdf: `${base}/api/v1/brief.pdf` };
    case 'get_room_brief_pdf': return { url: `${base}/api/v1/brief.pdf`, note: 'Download with the same Bearer token.' };
    case 'list_my_connections': return { connections: eligibility(db, user.id).connections };
    case 'list_activity_logs': {
      const lim = Math.max(1, Math.min(50, Number(args.limit) || 20));
      return { logs: db.prepare('SELECT actor, action, detail, created_at FROM activity_logs WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(user.id, lim) };
    }
    case 'list_furniture_catalog': {
      const layer = args.layer || 'all';
      const items = Object.entries(CATALOG).filter(([, d]) => layer === 'all' || d.layer === layer).map(([type, d]) => ({ type, ...d }));
      return { footprint: FOOTPRINT, count: items.length, objects: items, exterior_styles: EXTERIOR_STYLES, exterior_roofs: EXTERIOR_ROOFS, exterior_features: EXTERIOR_FEATURES };
    }
    case 'validate_room_design': {
      const v = validateRoom(args.content, { forSubmit: !!args.for_submit });
      return { ok: v.ok, errors: v.errors };
    }

    // Room Design & Furniture
    case 'create_room_draft': assertCanBuild(db, user); return createDraft(db, user, args.content, source, actor);
    case 'update_room_draft': assertCanBuild(db, user); return updateDraft(db, user, ownRoomRef(db, user, args.room), args.content, source, actor, { replace: !!args.replace });
    case 'get_room_status': return roomStatusForOwner(db, user, ownRoomRef(db, user, args.room));
    case 'get_room_draft': return getVersionForOwner(db, user, ownRoomRef(db, user, args.room), args.version);
    case 'add_room_object': {
      assertCanBuild(db, user);
      const st = getOrCreateDraftContent(db, user, args.room);
      const objs = st.content.room.objects ||= [];
      const spot = Number.isInteger(args.x) || Number.isInteger(args.y) ? { x: args.x, y: args.y, ...(args.wall ? { wall: args.wall } : {}) } : findFreeSpot(objs, args.type, args.wall);
      if (!spot) throw bad(`No free cell found on grid for "${args.type}"`);
      let n = 1, oid = `${args.type}_${n}`;
      while (objs.some(o => o.id === oid)) oid = `${args.type}_${++n}`;
      const obj = { id: oid, type: args.type, rotation: args.rotation ?? 0, ...spot };
      if (args.color) obj.color = args.color;
      if (args.label) obj.label = args.label;
      if (args.interaction) obj.interaction = args.interaction;
      if (args.url) obj.url = args.url;
      if (args.text) obj.text = args.text;
      objs.push(obj);
      const res = saveContent(db, user, st, source, actor);
      return { ...res, added: obj };
    }
    case 'move_or_rotate_object': {
      assertCanBuild(db, user);
      const st = getOrCreateDraftContent(db, user, args.room);
      const o = (st.content.room.objects || []).find(x => x.id === args.id);
      if (!o) throw notFound(`Object id "${args.id}" not found`);
      if (Number.isInteger(args.x)) o.x = args.x;
      if (Number.isInteger(args.y)) o.y = args.y;
      if (args.rotation !== undefined) o.rotation = args.rotation;
      if (args.color !== undefined) o.color = args.color;
      if (args.label !== undefined) o.label = args.label;
      const res = saveContent(db, user, st, source, actor);
      return { ...res, updated: o };
    }
    case 'remove_room_object': {
      assertCanBuild(db, user);
      const st = getOrCreateDraftContent(db, user, args.room);
      const before = (st.content.room.objects || []).length;
      st.content.room.objects = (st.content.room.objects || []).filter(o => o.id !== args.id);
      if (st.content.room.objects.length === before) throw notFound(`Object id "${args.id}" not found`);
      return saveContent(db, user, st, source, actor);
    }
    case 'clear_room_objects': {
      assertCanBuild(db, user);
      const st = getOrCreateDraftContent(db, user, args.room);
      const keepMf = args.keep_mainframe !== false;
      const mf = st.content.room.objects?.find(o => o.type === 'mainframe');
      st.content.room.objects = keepMf && mf ? [mf] : [];
      return saveContent(db, user, st, source, actor);
    }
    case 'apply_room_preset': {
      assertCanBuild(db, user);
      const p = MCP_PRESETS[args.preset];
      if (!p) throw bad(`Unknown preset "${args.preset}"`);
      const st = getOrCreateDraftContent(db, user, args.room);
      st.content.room = structuredClone(p);
      return { ...saveContent(db, user, st, source, actor), preset: args.preset };
    }
    case 'set_room_theme': {
      assertCanBuild(db, user);
      const st = getOrCreateDraftContent(db, user, args.room);
      st.content.room.theme ||= {};
      for (const k of ['floor', 'walls', 'accent', 'sign', 'screen']) if (args[k]) st.content.room.theme[k] = args[k];
      if (args.sign_text !== undefined) st.content.room.sign_text = args.sign_text;
      return saveContent(db, user, st, source, actor);
    }

    // Building Exterior & Publishing
    case 'customize_building_exterior': {
      assertCanBuild(db, user);
      const st = getOrCreateDraftContent(db, user, args.room);
      const ex = st.content.room.exterior ||= {};
      for (const k of ['style', 'roof', 'facade_color', 'trim_color', 'door_color', 'awning_color', 'glow_color', 'preview_floors', 'features']) {
        if (args[k] !== undefined) ex[k] = args[k];
      }
      return { ...saveContent(db, user, st, source, actor), exterior: ex };
    }
    case 'toggle_exterior_feature': {
      assertCanBuild(db, user);
      if (!EXTERIOR_FEATURES.includes(args.feature)) throw bad(`Invalid feature "${args.feature}"`);
      const st = getOrCreateDraftContent(db, user, args.room);
      const ex = st.content.room.exterior ||= {};
      const set = new Set(ex.features || []);
      const on = args.enabled === undefined ? !set.has(args.feature) : !!args.enabled;
      if (on) set.add(args.feature); else set.delete(args.feature);
      ex.features = [...set];
      return { ...saveContent(db, user, st, source, actor), features: ex.features };
    }
    case 'update_room_profile': {
      assertCanBuild(db, user);
      const st = getOrCreateDraftContent(db, user, args.room);
      const p = st.content.profile ||= {};
      for (const k of ['name', 'tagline', 'headline', 'story', 'category', 'location', 'price', 'primary_link', 'contact']) {
        if (args[k] !== undefined) p[k] = args[k];
      }
      return saveContent(db, user, st, source, actor);
    }
    case 'submit_for_review': assertCanBuild(db, user); return submitForReview(db, user, ownRoomRef(db, user, args.room), actor);
    case 'publish_own_room_now': assertCanBuild(db, user); return placeAndPublishRoom(db, user, ownRoomRef(db, user, args.room), { gx: args.gx, gy: args.gy, actor });
    case 'move_room_plot': assertCanBuild(db, user); return moveRoomPlot(db, user, ownRoomRef(db, user, args.room), args.gx, args.gy, actor);
    case 'upload_room_png': {
      assertCanBuild(db, user);
      const b64 = String(args.png_base64 || '').replace(/^data:image\/png;base64,/, '');
      if (b64.length > PNG_SPEC.max_bytes * 1.4) throw new HttpError(413, 'too_large', 'PNG is larger than 4 MB');
      return saveRoomPng(db, cfg, user, ownRoomRef(db, user, args.room), Buffer.from(b64, 'base64'), source, actor);
    }
    case 'vote_room': return castVote(db, user, args.slug, Number(args.value));

    // World, Cities & Districts
    case 'get_world_overview': {
      const w = publicWorld(db, user.id);
      return { total_rooms: w.rooms.length, owner_preview_count: w.my_preview?.length || 0, free_plots: freeAttachCells(db).slice(0, 12), islands: ISLAND_CATALOG.length, world_edits: w.world_edits };
    }
    case 'list_all_rooms': {
      const w = publicWorld(db, user.id);
      const q = (args.query || '').toLowerCase(), cat = (args.category || '').toLowerCase();
      const all = [...w.rooms, ...(w.my_preview || [])];
      return { rooms: all.filter(r => (!q || `${r.name} ${r.slug} ${r.content?.profile?.tagline || ''}`.toLowerCase().includes(q)) && (!cat || (r.content?.profile?.category || '').toLowerCase().includes(cat))).map(r => ({ slug: r.slug, name: r.name, category: r.content?.profile?.category, tagline: r.content?.profile?.tagline, gx: r.gx, gy: r.gy, tiles: r.votes?.tiles, votes: r.votes?.net, owner_preview: !!r.owner_preview })) };
    }
    case 'inspect_room_or_building': {
      try { return publicProfile(db, args.slug, user.id); } catch {
        const isl = ISLAND_CATALOG.find(i => i.id === args.slug);
        if (isl) return isl;
        throw notFound(`No room or district found for "${args.slug}"`);
      }
    }
    case 'list_islands_and_cities': {
      const custom = Object.fromEntries(worldEdits(db).districts.map(d => [d.id, d]));
      return { districts: ISLAND_CATALOG.map(d => ({ ...d, ...(custom[d.id] ? { custom_name: custom[d.id].name, custom_tagline: custom[d.id].tagline, accent: custom[d.id].accent } : {}) })) };
    }
    case 'update_city_district': {
      assertCanBuild(db, user);
      const baseD = ISLAND_CATALOG.find(d => d.id === args.district_id);
      if (!baseD) throw notFound(`Unknown district "${args.district_id}"`);
      const nextName = String(args.name || baseD.name).slice(0, 48);
      const nextTag = String(args.tagline || baseD.description).slice(0, 160);
      const nextAcc = args.accent && /^#[0-9a-fA-F]{6}$/.test(args.accent) ? args.accent.toUpperCase() : '#4FC9B8';
      db.prepare(`INSERT INTO world_districts (id, name, tagline, accent, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name, tagline=excluded.tagline, accent=excluded.accent, updated_by=excluded.updated_by, updated_at=excluded.updated_at`)
        .run(baseD.id, nextName, nextTag, nextAcc, user.id, now());
      logActivity(db, user.id, actor, 'world.district_updated', { district_id: baseD.id, name: nextName });
      return { ok: true, district: { id: baseD.id, name: nextName, tagline: nextTag, accent: nextAcc } };
    }
    case 'list_free_plots': return { free_plots: freeAttachCells(db).slice(0, Math.max(1, Math.min(40, Number(args.limit) || 15))) };
    case 'set_world_environment': {
      assertCanBuild(db, user);
      const env = { time_mode: args.time_mode || 'auto', weather: args.weather || 'auto', celebration: args.celebration || null };
      db.prepare(`INSERT INTO world_settings (key, value_json, updated_by, updated_at) VALUES ('environment', ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_by=excluded.updated_by, updated_at=excluded.updated_at`)
        .run(JSON.stringify(env), user.id, now());
      logActivity(db, user.id, actor, 'world.environment', env);
      return { ok: true, environment: env };
    }
    case 'broadcast_world_announcement': {
      assertCanBuild(db, user);
      const msg = String(args.message || '').trim().slice(0, 160);
      const ann = { message: msg, accent: args.accent || '#7EE04A', at: now() };
      db.prepare(`INSERT INTO world_settings (key, value_json, updated_by, updated_at) VALUES ('announcement', ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_by=excluded.updated_by, updated_at=excluded.updated_at`)
        .run(JSON.stringify(ann), user.id, now());
      logActivity(db, user.id, actor, 'world.announcement', ann);
      return { ok: true, announcement: ann };
    }

    // World Props, NPCs, Events & Guestbook
    case 'post_guestbook_message': {
      const room = getRoomBySlug(db, args.slug);
      if (!room?.approved_version_id) throw notFound('Public room not found');
      const body = String(args.message || '').trim().slice(0, 280);
      if (!body) throw bad('Message cannot be empty');
      db.prepare("INSERT INTO messages (room_id, user_id, kind, body) VALUES (?, ?, 'guestbook', ?)").run(room.room_id, user.id, body);
      return { ok: true, slug: args.slug, message: body };
    }
    case 'place_world_prop': {
      assertCanBuild(db, user);
      const id = `prop_${randomToken(6)}`;
      const x = Math.max(-500, Math.min(500, Number(args.x) || 0));
      const z = Math.max(-500, Math.min(500, Number(args.z) || 0));
      const sc = Math.max(0.4, Math.min(3, Number(args.scale) || 1));
      db.prepare('INSERT INTO world_props (id, kind, label, district, x, z, rotation, scale, color, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, args.kind, args.label ? String(args.label).slice(0, 48) : null, args.district || 'main', x, z, Number(args.rotation) || 0, sc, args.color || null, user.id);
      logActivity(db, user.id, actor, 'world.prop_placed', { id, kind: args.kind, x, z });
      return { ok: true, prop: { id, kind: args.kind, x, z, label: args.label || null } };
    }
    case 'update_world_prop': {
      assertCanBuild(db, user);
      const row = db.prepare('SELECT * FROM world_props WHERE id = ?').get(args.id);
      if (!row) throw notFound(`Prop "${args.id}" not found`);
      const x = args.x !== undefined ? Number(args.x) : row.x;
      const z = args.z !== undefined ? Number(args.z) : row.z;
      const label = args.label !== undefined ? String(args.label).slice(0, 48) : row.label;
      const color = args.color !== undefined ? args.color : row.color;
      const rot = args.rotation !== undefined ? Number(args.rotation) : row.rotation;
      const sc = args.scale !== undefined ? Math.max(0.4, Math.min(3, Number(args.scale))) : row.scale;
      db.prepare('UPDATE world_props SET x=?, z=?, label=?, color=?, rotation=?, scale=? WHERE id=?').run(x, z, label, color, rot, sc, row.id);
      return { ok: true, prop: { id: row.id, kind: row.kind, x, z, label, color, rotation: rot, scale: sc } };
    }
    case 'remove_world_prop': {
      assertCanBuild(db, user);
      const res = db.prepare('DELETE FROM world_props WHERE id = ?').run(args.id);
      if (!res.changes) throw notFound(`Prop "${args.id}" not found`);
      return { ok: true, removed: args.id };
    }
    case 'spawn_world_npc': {
      assertCanBuild(db, user);
      const id = `npc_${randomToken(6)}`;
      const nm = String(args.name || 'CITIZEN').toUpperCase().slice(0, 24);
      const role = String(args.role || 'guide').slice(0, 24);
      const x = Math.max(-450, Math.min(450, Number(args.x) || 0));
      const z = Math.max(-450, Math.min(450, Number(args.z) || 0));
      const line = String(args.line || 'Welcome to Vibe Tribe!').slice(0, 240);
      db.prepare('INSERT INTO world_npcs (id, name, role, district, x, z, line, accent, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, nm, role, args.district || 'main', x, z, line, args.accent || '#7EE04A', user.id);
      logActivity(db, user.id, actor, 'world.npc_spawned', { id, name: nm, x, z });
      return { ok: true, npc: { id, name: nm, role, x, z, line } };
    }
    case 'manage_city_event': {
      assertCanBuild(db, user);
      if (args.action === 'end') {
        const res = args.id ? db.prepare('UPDATE world_events SET active = 0 WHERE id = ?').run(args.id) : db.prepare('UPDATE world_events SET active = 0').run();
        return { ok: true, ended: res.changes };
      }
      const id = args.id || `ev_${randomToken(6)}`;
      const title = String(args.title || 'COMMUNITY MEETUP').toUpperCase().slice(0, 48);
      const desc = String(args.description || 'Everyone is invited to gather in the district!').slice(0, 200);
      db.prepare(`INSERT INTO world_events (id, title, description, district, x, z, reward_coins, active, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description, active=1`)
        .run(id, title, desc, args.district || 'main', Number(args.x) || 0, Number(args.z) || 0, Math.max(5, Math.min(500, Number(args.reward_coins) || 25)), user.id);
      return { ok: true, event: { id, title, description: desc, district: args.district || 'main' } };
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

  router.get('/api/mcp/tools', (ctx) => json(ctx.res, {
    count: TOOLS.length,
    tools: TOOLS.map(t => ({ name: t.name, title: t.title, description: t.description, readOnly: !!t.annotations?.readOnlyHint })),
  }));

  router.post('/mcp', async (ctx) => {
    const principal = principalFromBearer(db, ctx.req);
    if (!principal) return unauthorizedRes(ctx, 'Link your Vibe Tribe account (OAuth) or send your API key as "Authorization: Bearer vt_key_..."');
    if (principal.invalid) return unauthorizedRes(ctx, 'Token is invalid, expired or revoked');
    rateLimit(principal.rateKey, { capacity: 240, refillPerSec: 4 });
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
        serverInfo: { name: 'vibe-tribe', title: 'Vibe Tribe World & Studio Builder (40 Tools)', version: '0.2.0' },
        instructions: `Connected to Vibe Tribe with ${TOOLS.length} tools! You can inspect and edit rooms (apply_room_preset, add_room_object, move_or_rotate_object, set_room_theme), customize building exteriors (customize_building_exterior, toggle_exterior_feature), publish rooms onto the map (publish_own_room_now, move_room_plot), and edit cities/districts, weather/time, banners, 3D props, NPCs & live city events (update_city_district, place_world_prop, spawn_world_npc, manage_city_event). Start with whoami.`,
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
