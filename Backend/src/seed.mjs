// Seeds the plaza, the ten demo rooms from the challenge brief (marked as sample profiles) and test accounts.
// Profile copy only restates what the challenge brief says about each project; no statistics are invented.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hashPassword } from './auth.mjs';
import { validateRoom } from './validate.mjs';
import { DATA_DIR } from './db.mjs';

// Grid positions follow the brief's square layout: plaza = 2×2 at (0..1, 0..1). Eight rooms touch the plaza,
// YipLabs.be joins the lower edge (next to TOMMYYIPXYZ and B2G Pomodoro), Vestige sits above breezedeploy and VITAL.
export const SEED_ROOMS = [
  {
    slug: 'colateral', gx: -1, gy: 1, website: 'https://colateralai.com',
    profile: { name: 'CoLateral', tagline: 'A shared canvas for AI-built tools.', headline: 'One canvas for everything your AI tools build.', category: 'AI tools', location: 'Ontario, Canada', story: 'A project can end up scattered across notes, files and chats. CoLateral brings them onto one shared canvas for AI-built tools.', primary_link: { label: 'Explore the tools', url: 'https://colateralai.com' } },
    room: { theme: { floor: '#E9E6F5', walls: '#F7F5FB', accent: '#7A5AE0', sign: '#B9A7F2', screen: '#72C6BD' }, sign_text: 'CO·LAB', objects: [
      { id: 'mf', type: 'mainframe', x: 9, y: 0, interaction: 'open_profile' }, { id: 'wall', type: 'screen_wall', wall: 'north', x: 3, label: 'AI CANVAS' },
      { id: 'mt', type: 'meeting_table', x: 4, y: 4 }, { id: 'c1', type: 'chair', x: 3, y: 4 }, { id: 'c2', type: 'chair', x: 3, y: 5, rotation: 0 }, { id: 'c3', type: 'chair', x: 7, y: 4 }, { id: 'c4', type: 'chair', x: 7, y: 5 },
      { id: 'd1', type: 'monitor_desk', x: 0, y: 1, rotation: 90 }, { id: 'd2', type: 'monitor_desk', x: 0, y: 4, rotation: 90 }, { id: 'ch1', type: 'chair', x: 1, y: 1 }, { id: 'ch2', type: 'chair', x: 1, y: 4 },
      { id: 'sr1', type: 'server_rack', x: 11, y: 3 }, { id: 'sr2', type: 'server_rack', x: 11, y: 4 }, { id: 'sr3', type: 'server_rack', x: 11, y: 5 },
      { id: 'wb', type: 'whiteboard', x: 8, y: 8 }, { id: 'p1', type: 'tall_plant', x: 0, y: 9 }, { id: 'p2', type: 'plant', x: 11, y: 9 }, { id: 'rug', type: 'rug', x: 4, y: 7, color: '#B9A7F2' },
    ] },
  },
  {
    slug: 'breezedeploy', gx: -1, gy: 0, website: 'https://breezedeploy.dev',
    profile: { name: 'breezedeploy', tagline: 'Deploy a web app from a chat command.', headline: 'Say what to deploy. Get a live URL back.', category: 'Developer tools', story: 'breezedeploy turns deploying a web app into a chat command: say what to ship and get a link back.', primary_link: { label: 'Deploy an app', url: 'https://breezedeploy.dev' } },
    room: { theme: { floor: '#DDEFF5', walls: '#F2FAFC', accent: '#3C8DDB', sign: '#5DBB63', screen: '#72C6BD' }, sign_text: 'DEPLOY', objects: [
      { id: 'mf', type: 'mainframe', x: 5, y: 1, interaction: 'open_profile' }, { id: 'launch', type: 'counter', x: 4, y: 5, label: 'LAUNCH CONSOLE', interaction: 'play_animation' },
      { id: 'scr', type: 'screen_wall', wall: 'north', x: 0, label: 'BUILD LOG' }, { id: 'scr2', type: 'screen_wall', wall: 'west', y: 3, label: 'CLOUD MAP' },
      { id: 'r1', type: 'server_rack', x: 10, y: 0 }, { id: 'r2', type: 'server_rack', x: 11, y: 0 }, { id: 'r3', type: 'server_rack', x: 10, y: 2 }, { id: 'r4', type: 'server_rack', x: 11, y: 2 }, { id: 'r5', type: 'server_rack', x: 11, y: 4 },
      { id: 'd1', type: 'monitor_desk', x: 1, y: 7 }, { id: 'ch', type: 'chair', x: 1, y: 8 }, { id: 'k', type: 'kiosk', x: 9, y: 8, label: 'STATUS' }, { id: 'p', type: 'plant', x: 0, y: 11 },
    ] },
  },
  {
    slug: 'tommyyipxyz', gx: 1, gy: 2, website: 'https://youtube.com/@TOMMYYIPXYZ',
    profile: { name: 'TOMMYYIPXYZ', tagline: 'Watch Tommy build with AI live on YouTube.', headline: 'Watch a build from first prompt to working app.', category: 'YouTube creator', location: 'Belgium', story: 'Live AI builds on YouTube, including the fixes that short tutorials skip.', primary_link: { label: 'Watch the channel', url: 'https://youtube.com/@TOMMYYIPXYZ' }, featured: [{ title: 'Live build replays', description: 'Watch a build from scratch.', url: 'https://youtube.com/@TOMMYYIPXYZ' }, { title: 'DollarVibeClub', description: 'Meet the builder community.', url: 'https://dollarvibeclub.com' }] },
    room: { theme: { floor: '#2A2F3A', walls: '#3A4150', accent: '#E5484D', sign: '#F2C06B', screen: '#72C6BD' }, sign_text: 'ON AIR', objects: [
      { id: 'mf', type: 'mainframe', x: 10, y: 1, interaction: 'open_profile' }, { id: 'play', type: 'screen_wall', wall: 'north', x: 2, label: '▶ PLAY', interaction: 'open_link', url: 'https://youtube.com/@TOMMYYIPXYZ' },
      { id: 'onair', type: 'sign', wall: 'west', y: 1 }, { id: 'desk', type: 'monitor_desk', x: 3, y: 3 }, { id: 'ch', type: 'chair', x: 3, y: 4 }, { id: 'mic', type: 'microphone', x: 5, y: 4 },
      { id: 'cam', type: 'camera_tripod', x: 4, y: 7, rotation: 180 }, { id: 'rl1', type: 'ring_light', x: 2, y: 7 }, { id: 'rl2', type: 'ring_light', x: 7, y: 6 },
      { id: 'edit', type: 'monitor_desk', x: 0, y: 4, rotation: 90, label: 'EDIT BAY' }, { id: 'sofa', type: 'sofa', x: 8, y: 8 }, { id: 'rug', type: 'rug', x: 2, y: 2, color: '#E5484D' }, { id: 'p', type: 'tall_plant', x: 11, y: 11 },
    ] },
  },
  {
    slug: 'vital', gx: 0, gy: -1, website: 'https://vital-web-sigma.vercel.app',
    profile: { name: 'VITAL', tagline: 'Track workouts, food and water together.', headline: 'Workouts, food and water in one tracker.', category: 'Health & fitness', story: 'VITAL tracks workouts, food and water together in one place.', primary_link: { label: 'Open VITAL', url: 'https://vital-web-sigma.vercel.app' } },
    room: { theme: { floor: '#E3F4E4', walls: '#F5FBF4', accent: '#5DBB63', sign: '#5DBB63', screen: '#9BE3A2' }, sign_text: 'VITAL', objects: [
      { id: 'mf', type: 'mainframe', x: 10, y: 9, interaction: 'open_profile' }, { id: 'dash', type: 'screen_wall', wall: 'north', x: 4, label: 'ACTIVITY' },
      { id: 't1', type: 'treadmill', x: 0, y: 1, rotation: 90 }, { id: 't2', type: 'treadmill', x: 0, y: 4, rotation: 90 }, { id: 'w1', type: 'weights_rack', x: 3, y: 0 }, { id: 'w2', type: 'weights_rack', x: 9, y: 0 },
      { id: 'water', type: 'water_station', x: 11, y: 4, label: 'HYDRATE' }, { id: 'nut', type: 'counter', x: 7, y: 6, label: 'NUTRITION' }, { id: 'mat', type: 'rug', x: 3, y: 3, color: '#9BE3A2' },
      { id: 'p1', type: 'plant', x: 11, y: 6 }, { id: 'p2', type: 'tall_plant', x: 0, y: 9 }, { id: 'b', type: 'bean_bag', x: 2, y: 8 },
    ] },
  },
  {
    slug: 'dollarvibeclub', gx: 2, gy: 0, website: 'https://dollarvibeclub.com',
    profile: { name: 'DollarVibeClub', tagline: 'A virtual square for the Vibe Club community.', headline: 'The square where the Vibe Club meets.', category: 'Community', story: 'DollarVibeClub is a virtual square for the Vibe Club community. It is a separate destination from Tommy\'s YouTube channel.', primary_link: { label: 'Visit the club', url: 'https://dollarvibeclub.com' } },
    room: { theme: { floor: '#F4ECD8', walls: '#FBF7EC', accent: '#E4B24A', sign: '#E4B24A', screen: '#72C6BD' }, sign_text: '$VIBE CLUB', objects: [
      { id: 'mf', type: 'mainframe', x: 0, y: 8, interaction: 'open_profile' }, { id: 'stage', type: 'stage', x: 4, y: 0 }, { id: 'pod', type: 'podium', x: 5, y: 1 },
      { id: 'board', type: 'screen_wall', wall: 'west', y: 1, label: 'MEMBER BOARD' }, { id: 'trophy', type: 'trophy_case', x: 9, y: 0 }, { id: 'gold', type: 'sculpture', x: 5, y: 5, color: '#E4B24A', label: 'GOLDEN $' },
      { id: 's1', type: 'sofa', x: 2, y: 7 }, { id: 's2', type: 'sofa', x: 8, y: 7 }, { id: 'k', type: 'kiosk', x: 11, y: 4, label: 'EVENTS' }, { id: 'rug', type: 'rug', x: 4, y: 4, color: '#E4B24A' }, { id: 'p', type: 'tall_plant', x: 11, y: 11 },
    ] },
  },
  {
    slug: 'b2g-pomodoro', gx: 2, gy: 1, website: 'https://b2gpomodoro.me',
    profile: { name: 'B2G Pomodoro', tagline: 'A focus timer set in painted scenery.', headline: 'Focus for 25 minutes inside a painted scene.', category: 'Productivity', story: 'B2G Pomodoro is a focus timer set in painted scenery.', primary_link: { label: 'Start a focus session', url: 'https://b2gpomodoro.me' } },
    room: { theme: { floor: '#EFE2CC', walls: '#FAF4E8', accent: '#F29A4A', sign: '#F29A4A', screen: '#F7D9B8' }, sign_text: 'FOCUS 25', objects: [
      { id: 'mf', type: 'mainframe', x: 10, y: 8, interaction: 'open_profile' }, { id: 'timer', type: 'timer_display', x: 5, y: 2, label: '25:00', interaction: 'play_animation' },
      { id: 'desk', type: 'desk', x: 5, y: 5 }, { id: 'chair', type: 'armchair', x: 5, y: 6 }, { id: 'win1', type: 'window', wall: 'north', x: 1 }, { id: 'win2', type: 'window', wall: 'north', x: 8 }, { id: 'paint', type: 'poster', wall: 'west', y: 4, label: 'PAINTED HILLS' },
      { id: 'p1', type: 'tall_plant', x: 0, y: 0 }, { id: 'p2', type: 'plant', x: 1, y: 6 }, { id: 'p3', type: 'plant', x: 9, y: 3 }, { id: 'p4', type: 'tall_plant', x: 11, y: 0 }, { id: 'shelf', type: 'bookshelf', x: 0, y: 2, rotation: 90 }, { id: 'rug', type: 'rug', x: 4, y: 4, color: '#F7D9B8' }, { id: 'lamp', type: 'lamp', x: 8, y: 6 },
    ] },
  },
  {
    slug: 'novafront', gx: 1, gy: -1, website: 'https://novafront.cc',
    profile: { name: 'NovaFront', tagline: 'Portfolio sites and bookings for freelancers.', headline: 'A portfolio and a booking page, ready for clients.', category: 'Freelance tools', story: 'NovaFront builds portfolio sites and bookings for freelancers.', primary_link: { label: 'See portfolios', url: 'https://novafront.cc' } },
    room: { theme: { floor: '#E6EEF8', walls: '#F6F9FD', accent: '#4F7DF3', sign: '#4F7DF3', screen: '#BFD3FF' }, sign_text: 'NOVAFRONT', objects: [
      { id: 'mf', type: 'mainframe', x: 0, y: 0, interaction: 'open_profile' }, { id: 'pf1', type: 'screen_wall', wall: 'north', x: 3, label: 'PORTFOLIO' }, { id: 'pf2', type: 'screen_wall', wall: 'north', x: 7, label: 'SITE PREVIEW' },
      { id: 'cal', type: 'screen_wall', wall: 'west', y: 4, label: 'BOOKINGS' }, { id: 'easel', type: 'easel', x: 4, y: 3 }, { id: 'easel2', type: 'easel', x: 7, y: 3 }, { id: 'desk', type: 'monitor_desk', x: 8, y: 6, label: 'DESIGN DESK' }, { id: 'ch', type: 'chair', x: 8, y: 7 },
      { id: 'pres', type: 'coffee_table', x: 3, y: 7 }, { id: 'a1', type: 'armchair', x: 2, y: 7 }, { id: 'a2', type: 'armchair', x: 5, y: 7 }, { id: 'p', type: 'tall_plant', x: 11, y: 11 },
    ] },
  },
  {
    slug: 'hey-quad', gx: 0, gy: 2, website: 'https://heyquad.com',
    profile: { name: 'Hey Quad', tagline: 'Business phones with an AI receptionist.', headline: 'An AI receptionist that answers your business line.', category: 'Communications', story: 'Hey Quad provides business phones with an AI receptionist.', primary_link: { label: 'Meet the receptionist', url: 'https://heyquad.com' } },
    room: { theme: { floor: '#E4F1F1', walls: '#F4FAFA', accent: '#1FA6A0', sign: '#1FA6A0', screen: '#72C6BD' }, sign_text: 'HEY QUAD', objects: [
      { id: 'mf', type: 'mainframe', x: 10, y: 0, interaction: 'open_profile' }, { id: 'desk', type: 'counter', x: 4, y: 6, label: 'RECEPTION' }, { id: 'phone', type: 'phone_sculpture', x: 5, y: 2, interaction: 'play_animation' },
      { id: 'calls', type: 'screen_wall', wall: 'north', x: 1, label: 'INCOMING' }, { id: 'wave', type: 'screen_wall', wall: 'west', y: 3, label: 'AUDIO' }, { id: 'ch1', type: 'armchair', x: 1, y: 8 }, { id: 'ch2', type: 'armchair', x: 2, y: 8 },
      { id: 'tbl', type: 'coffee_table', x: 1, y: 9 }, { id: 'k', type: 'kiosk', x: 9, y: 5, label: 'AI DESK' }, { id: 'p', type: 'tall_plant', x: 11, y: 11 }, { id: 'p2', type: 'plant', x: 0, y: 0 },
    ] },
  },
  {
    slug: 'yiplabs-be', gx: 2, gy: 2, website: 'https://yiplabs.be',
    profile: { name: 'YipLabs.be', tagline: 'Hunter builds custom WordPress websites.', headline: 'Custom WordPress websites, built by Hunter.', category: 'Web development', story: 'At YipLabs.be, Hunter builds custom WordPress websites.', primary_link: { label: 'See the work', url: 'https://yiplabs.be' } },
    room: { theme: { floor: '#E9EDF2', walls: '#F7F8FA', accent: '#21759B', sign: '#21759B', screen: '#9CCBE3' }, sign_text: 'YIPLABS', objects: [
      { id: 'mf', type: 'mainframe', x: 10, y: 9, interaction: 'open_profile' }, { id: 'ws', type: 'monitor_desk', x: 3, y: 1, label: 'WORKSTATION' }, { id: 'ch', type: 'chair', x: 3, y: 2 },
      { id: 'big', type: 'screen_wall', wall: 'north', x: 7, label: 'WP SITES' }, { id: 'sites', type: 'screen_wall', wall: 'west', y: 2, label: 'PROJECTS' }, { id: 'srv', type: 'server_rack', x: 11, y: 0 },
      { id: 'tools', type: 'shelf', x: 0, y: 6, rotation: 90 }, { id: 'tools2', type: 'shelf_wall', wall: 'west', y: 7 }, { id: 'desk2', type: 'desk', x: 6, y: 5 }, { id: 'ch2', type: 'chair', x: 6, y: 6 }, { id: 'p', type: 'plant', x: 0, y: 11 },
    ] },
  },
  {
    slug: 'vestige', gx: -1, gy: -1, website: 'https://learnvestige.app',
    profile: { name: 'Vestige', tagline: 'Read or hear stories of history and myth.', headline: 'Stories of history and myth, to read or hear.', category: 'Education', story: 'Vestige lets you read or hear stories of history and myth.', primary_link: { label: 'Open the library', url: 'https://learnvestige.app' } },
    room: { theme: { floor: '#E8DCC6', walls: '#F3EBDC', accent: '#8C6A3F', sign: '#E4B24A', screen: '#F2C06B' }, sign_text: 'VESTIGE', objects: [
      { id: 'mf', type: 'mainframe', x: 10, y: 9, interaction: 'open_profile' }, { id: 'book', type: 'open_book', x: 5, y: 4, interaction: 'open_link', url: 'https://learnvestige.app' },
      { id: 'b1', type: 'bookshelf', x: 1, y: 0 }, { id: 'b2', type: 'bookshelf', x: 3, y: 0 }, { id: 'b3', type: 'bookshelf', x: 7, y: 0 }, { id: 'b4', type: 'bookshelf', x: 9, y: 0 }, { id: 'b5', type: 'bookshelf', x: 0, y: 3, rotation: 90 }, { id: 'b6', type: 'bookshelf', x: 0, y: 6, rotation: 90 },
      { id: 'col1', type: 'column', x: 3, y: 3 }, { id: 'col2', type: 'column', x: 8, y: 3 }, { id: 'col3', type: 'column', x: 3, y: 8 }, { id: 'col4', type: 'column', x: 8, y: 8 },
      { id: 'st1', type: 'sculpture', x: 11, y: 3, label: 'ATHENA' }, { id: 'tbl', type: 'table', x: 9, y: 5 }, { id: 'scroll', type: 'table', x: 1, y: 9, label: 'SCROLLS' },
    ] },
  },
];

export function seed(db, { quiet = false } = {}) {
  if (db.prepare('SELECT COUNT(*) AS n FROM businesses').get().n > 0) return null;
  const accountsFile = path.join(DATA_DIR, 'test-accounts.json');
  const pw = () => crypto.randomBytes(9).toString('base64url');
  const accounts = [
    { username: 'admin', email: 'admin@vibetribe.test', display_name: 'Vibe Tribe Admin', role: 'admin', ready: true },
    { username: 'tommy', email: 'tommy@vibetribe.test', display_name: 'Tommy (judge)', role: 'admin', ready: true },
    { username: 'judge1', email: 'judge1@vibetribe.test', display_name: 'Judge One', role: 'member', ready: true },
    { username: 'judge2', email: 'judge2@vibetribe.test', display_name: 'Judge Two', role: 'member', ready: true },
    { username: 'newmember', email: 'newmember@vibetribe.test', display_name: 'Fresh Member', role: 'member', ready: false },
  ].map(a => ({ ...a, password: process.env[`VT_PW_${a.username.toUpperCase()}`] || pw() }));

  db.exec('BEGIN');
  try {
    const insU = db.prepare('INSERT INTO users (username, email, display_name, password_hash, role) VALUES (?, ?, ?, ?, ?)');
    for (const a of accounts) {
      const id = Number(insU.run(a.username, a.email, a.display_name, hashPassword(a.password), a.role).lastInsertRowid);
      if (a.ready) {
        db.prepare('INSERT INTO memberships (user_id) VALUES (?)').run(id);
        db.prepare("INSERT INTO listing_payments (user_id, amount_cents, reference, status) VALUES (?, 1000, ?, 'succeeded')").run(id, 'demo_seed_' + crypto.randomBytes(6).toString('hex'));
      }
    }
    for (const [gx, gy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) db.prepare("INSERT INTO world_locations (kind, gx, gy) VALUES ('plaza', ?, ?)").run(gx, gy);
    for (const r of SEED_ROOMS) {
      const { ok, errors, content } = validateRoom({ profile: r.profile, room: r.room }, { forSubmit: true });
      if (!ok) throw new Error(`seed room ${r.slug} invalid: ${errors.join('; ')}`);
      const b = db.prepare('INSERT INTO businesses (slug, name, website, is_seed) VALUES (?, ?, ?, 1)').run(r.slug, r.profile.name, r.website);
      const loc = db.prepare("INSERT INTO world_locations (kind, gx, gy) VALUES ('room', ?, ?)").run(r.gx, r.gy);
      const room = db.prepare('INSERT INTO rooms (business_id, location_id) VALUES (?, ?)').run(b.lastInsertRowid, loc.lastInsertRowid);
      const v = db.prepare("INSERT INTO room_versions (room_id, number, status, source, content_json) VALUES (?, 1, 'approved', 'seed', ?)").run(room.lastInsertRowid, JSON.stringify(content));
      db.prepare('UPDATE rooms SET approved_version_id = ? WHERE id = ?').run(v.lastInsertRowid, room.lastInsertRowid);
      db.prepare('INSERT INTO vote_baselines (room_id, net) VALUES (?, 0)').run(room.lastInsertRowid);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(accountsFile, JSON.stringify({ note: 'Local test accounts created on first start. Do not reuse these passwords anywhere else.', accounts: accounts.map(({ username, email, password, role, ready }) => ({ username, email, password, role, membership_and_payment_done: ready })) }, null, 2));
  if (!quiet) console.log(`[seed] 10 demo rooms + ${accounts.length} test accounts. Credentials: ${accountsFile}`);
  return accounts;
}
