// Player progress in the web world: coins, side quests, achievements, unlocked items, discovered islands.
// Stored in THIS browser only (localStorage). Coins are a game currency: they cannot be bought and have no money value.
const KEY = 'vt.save.v2';
const blank = () => ({
  coins: 20, earned: 0, spent: 0,
  quests: {},               // id -> { state: 'active' | 'ready' | 'done', n }
  ach: {},                  // achievement id -> timestamp
  owned: [],                // shop item ids
  emotes: ['cheer', 'clap', 'point'],
  outfit: null,             // overrides on top of the member avatar / default outfit
  visited: [],              // district ids
  pickups: [],              // pickup ids already collected
  coinState: {},            // world coin index -> time taken (respawn after 8 min)
  events: {},               // event key -> 'seen' | 'rewarded'
  log: [],                  // phone messages, newest first
  stats: { rides: 0, doors: [], hosts: [], profiles: [], arcadeBest: 0, films: 0, photos: 0 },
  station: 'chill',
});
function load() {
  const b = blank();
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...b, ...s, stats: { ...b.stats, ...(s.stats || {}) } }; } catch { return b; }
}
export const save = load();
let timer = 0;
export function persist(now = false) { clearTimeout(timer); const w = () => localStorage.setItem(KEY, JSON.stringify(save)); if (now) w(); else timer = setTimeout(w, 250); }
addEventListener('beforeunload', () => persist(true));
export function resetProgress() { localStorage.removeItem(KEY); Object.assign(save, blank()); }

// ---------- wallet ----------
const coinFns = new Set();
export const onCoins = (fn) => coinFns.add(fn);
export function addCoins(n, why = '') { save.coins += n; if (n > 0) save.earned += n; persist(); coinFns.forEach(f => f(n, why)); }
export function spend(n) { if (save.coins < n) return false; save.coins -= n; save.spent += n; persist(); coinFns.forEach(f => f(-n, 'spent')); return true; }

// ---------- messages (phone) ----------
const logFns = new Set();
export const onLog = (fn) => logFns.add(fn);
export function message(from, text) { save.log.unshift({ from, text, at: Date.now(), read: false }); save.log.length = Math.min(save.log.length, 60); persist(); logFns.forEach(f => f()); }
export const unread = () => save.log.filter(m => !m.read).length;

// ---------- side quests (all characters and places are fictional) ----------
export const QUESTS = [
  { id: 'welcome', giver: 'guide', who: 'TOUR GUIDE', where: 'Tribe Square', title: 'Pocket money', goal: 'Collect 10 coins', need: 10, reward: 15,
    offer: 'Welcome to the islands! Coins are scattered all over the place. Grab ten and I will double… well, add fifteen.', mid: 'Keep looking: coins spin above benches, piers and rooftops.', ready: 'Ten coins! You are a natural. Here is your bonus.', after: 'Spend coins at Tribe Mart, or on rides. The phone (P) shows everything.' },
  { id: 'tour', giver: 'mayor', who: 'THE MAYOR', where: 'Town Hall', title: 'Island hopper', goal: 'Set foot on 4 different islands', need: 4, reward: 30,
    offer: 'Our archipelago spans fourteen islands now. Visit four of them and I will put your name in the town book.', mid: 'Bridges, ferries, portals, boats or swimming: every way counts.', ready: 'Four islands! The town book is updated.', after: 'Have you seen the air show at the Skyport? It runs every quarter of an hour.' },
  { id: 'ferry', giver: 'harbourmaster', who: 'HARBOUR MASTER', where: 'Harbour', title: 'All aboard', goal: 'Ride a ferry to another island', need: 1, reward: 15,
    offer: 'The ferries run all day between the islands. Take one anywhere and tell me how it went.', mid: 'The ferry stops have a yellow sign. Press F there.', ready: 'Sea legs! Here is your crew bonus.', after: 'Watch the big ships on the horizon: they never stop here, sadly.' },
  { id: 'lighthouse', giver: 'keeper', who: 'LIGHTHOUSE KEEPER', where: 'Lighthouse Point', title: 'Light keeper', goal: 'Climb to the lighthouse gallery', need: 1, reward: 20,
    offer: 'Two hundred steps to the top. Well, it feels like two hundred. Go up and look at the lamp.', mid: 'The door is right behind me. Inside, take the spiral stairs.', ready: 'You saw the lamp! At night its beams reach the far islets.', after: 'Come back at night: the beams sweep across the whole sea.' },
  { id: 'buoys', giver: 'lifeguard', who: 'LIFEGUARD', where: 'Sunset Beach', title: 'Buoy run', goal: 'Swim to the 3 buoys off Sunset Beach', need: 3, reward: 25,
    offer: 'See the three buoys out there? Swim to each one. A smoothie at the surf shack makes you faster.', mid: 'Touch each buoy. Jump out of the water with Space.', ready: 'Three buoys! You can join the swim club.', after: 'The boat race passes this beach every quarter of an hour.' },
  { id: 'flight', giver: 'pilot', who: 'CAPTAIN AVA', where: 'Tribe Skyport', title: 'Wings', goal: 'Take the scenic flight', need: 1, reward: 20,
    offer: 'My little prop plane has a free seat. The scenic flight circles every island. Want to come?', mid: 'The flight desk is next to me. Press F to board.', ready: 'Smooth landing! You were a great co-pilot.', after: 'The big airliners come and go every few minutes.' },
  { id: 'concert', giver: 'dj', who: 'DJ NOVA', where: 'Festival Isle', title: 'Front row', goal: 'Dance on Festival Isle (key 2)', need: 1, reward: 20,
    offer: 'A crowd needs a first dancer. Dance anywhere on Festival Isle. During the live concert it counts double.', mid: 'Press 2 to dance (or use the emote button).', ready: 'What moves! The crowd loved it.', after: 'The live concert starts at :03, :18, :33 and :48 every hour.' },
  { id: 'mushrooms', giver: 'ranger', who: 'PARK RANGER', where: 'Pine Ridge', title: 'Forest forager', goal: 'Find 6 mushrooms on Pine Ridge', need: 6, reward: 30,
    offer: 'Six red mushrooms grow around the ridge. Collect them before the deer find them.', mid: 'They grow on the slopes around the lookout tower.', ready: 'Six! The forest thanks you.', after: 'From the lookout tower you can see the whole archipelago.' },
  { id: 'pumpkins', giver: 'farmer', who: 'FARMER JUNE', where: 'Windmill Farm', title: 'Harvest help', goal: 'Pick 5 pumpkins at Windmill Farm', need: 5, reward: 30,
    offer: 'My back is aching. Could you pick the five big pumpkins by the field?', mid: 'They are south of the windmill, past the cabbages.', ready: 'Five pumpkins! Pie for everyone.', after: 'Try a balloon ride from the farm. The view is wonderful.' },
  { id: 'review', giver: 'clerk', who: 'HALL CLERK', where: 'Review Hall', title: 'Meet the builders', goal: 'Open 2 member profiles', need: 2, reward: 15,
    offer: 'Every building in the city belongs to a real member room that an admin approved. Look at two profiles.', mid: 'Talk to a host in front of a building, or click a room label.', ready: 'Now you know how the city grows.', after: 'Members can open a room from the account page.' },
  { id: 'launch', giver: 'astro', who: 'ASTRONAUT NOVA', where: 'Launch Cape', title: 'Ticket to orbit', goal: 'Launch TRIBE-1 from the rocket control room', need: 1, reward: 40,
    offer: 'TRIBE-1 is fuelled and waiting. Take the crew elevator up the tower, press LAUNCH, and fly the orbiter. The Moon, Saturn and Neptune all have work for you.', mid: 'The crew elevator is at the foot of the gantry. Inside: the big launch console (F).', ready: 'You flew it! Welcome to the astronaut corps.', after: 'Out there: moon samples, a ring trader called Zib and storms on Neptune. Watch your O2.' },
  { id: 'falls', giver: 'fallsguide', who: 'FALLS GUIDE', where: 'Cascade Cove', title: 'Top of the falls', goal: 'Climb the cliff stairs to the top of the waterfall', need: 1, reward: 20,
    offer: 'Fifty-six steps up the cliff and you stand where the river jumps. Then take the zipline down, if you dare.', mid: 'The stairs start at the east end of the cliff.', ready: 'What a view! The zipline is right there at the top.', after: 'Someone dropped a chest in the alcove behind the falls. Just saying.' },
  { id: 'coral', giver: 'coralmayor', who: 'MAYOR OF CORAL BAY', where: 'Coral Bay', title: 'Good neighbour', goal: 'Help 2 people in town (rough sleepers or a street scuffle)', need: 2, reward: 30,
    offer: 'Coral Bay is growing fast and not everyone has landed on their feet. Bring food to someone who needs it, or calm a street argument. Two good deeds, please.', mid: 'The diner packs free meals to go. The hostel hands out bed vouchers.', ready: 'People are talking about you. In a good way.', after: 'The pet shop is looking for a lost corgi called Biscuit.' },
  { id: 'maker', giver: 'builder', who: 'MASTER BUILDER', where: 'Maker Isle', title: 'Make your mark', goal: 'Place 5 things with the Maker toolkit (B)', need: 5, reward: 30,
    offer: 'This whole island is yours to shape. Press B to open the toolkit: dig, raise hills, paint paths, place houses, trees, people and dogs.', mid: 'Press B on Maker Isle. Left-click builds, right-drag turns the camera.', ready: 'Now that is an island! Keep building, it saves in your browser.', after: 'Ctrl+Z undoes, R rotates, [ and ] change the brush.' },
  { id: 'patrol', giver: 'chief', who: 'OFFICER KATE', where: 'Vibe PD Station', title: 'Neighborhood watch', goal: 'Visit Vibe PD & Ironrock Prison yard', need: 2, reward: 30,
    offer: 'Welcome to Vibe PD! Step inside our station briefing room to check the evidence locker, then inspect Ironrock Prison out south-east.', mid: 'Step inside Vibe PD Station (F) and visit Ironrock Prison Island.', ready: 'Clean patrol report! The archipelago stays safe.', after: 'You can also call 911 from your phone (P) if you ever need backup or an ambulance.' },
  { id: 'medic', giver: 'drmaya', who: 'DR. MAYA', where: 'Tribe Hospital', title: 'First aid response', goal: 'Inspect Tribe Hospital ER', need: 1, reward: 20,
    offer: 'Tribe General just stocked new triage monitors and defibrillators inside. Step into the hospital ER and run a quick check at the reception.', mid: 'Enter Tribe Hospital right behind me and inspect the reception desk.', ready: 'All ER wards checked! Take a medkit voucher on us.', after: 'Need paramedics anywhere on the islands? Open Emergency 911 on your phone (P).' },
  { id: 'warden', giver: 'warden', who: 'WARDEN VANCE', where: 'Ironrock Prison', title: 'Cellblock inspection', goal: 'Inspect Ironrock Prison Cellblock A', need: 1, reward: 35,
    offer: 'Ironrock keeps order with fair rules, hot meals, and a clean rec yard. Head inside Cellblock A, talk with our guards or inmates, and check the cell wing.', mid: 'Walk into the Ironrock Prison building inside the courtyard (F).', ready: 'Inspection signed off! Thanks for keeping Ironrock transparent.', after: 'Every inmate here speaks their mind if you take a moment to talk.' },
  { id: 'marina', giver: 'coachkai', who: 'JET SKI COACH KAI', where: 'Palm Marina', title: 'Coastal skipper', goal: 'Order a boat or jet ski near any shoreline (F)', need: 1, reward: 25,
    offer: 'Palm Marina sits right on the western strait. Stand by any beach or dock, press F when the boat charter prompt appears, and sail around!', mid: 'Walk close to the water edge and press F to call a vessel.', ready: 'Smooth sailing! You handle coastal waters like a pro.', after: 'You can open the Order app on your phone (P) any time for boats, helicopters, cars, or bikes.' },
  { id: 'passport', giver: 'townclerk', who: 'TOWN CLERK MIA', where: 'Town Hall (inside)', title: 'Square passport', goal: 'Get a stamp in all 6 Tribe Square buildings: use one thing inside each', need: 6, reward: 45,
    offer: 'Tribe Square has six houses with doors: Tribe Mart, Byte Café, Pixel Cinema, the Library, the Arcade and this Town Hall. Use something inside each one, a shelf, a cabinet, a book, the screen, and the stamp lands in your passport.', mid: 'Each building stamps once. Your phone (P) shows how many you have.', ready: 'Six stamps! You know the square better than most of the council.', after: 'Every member room in the city has an inside too. Knock on a few.' },
  { id: 'springs', giver: 'igna', who: 'DR. IGNA', where: 'Ember Peak', title: 'Warm welcome', goal: 'Step into the Ember Peak hot springs', need: 1, reward: 25,
    offer: 'The peak sleeps, but it still warms the water. Step into the hot springs behind me and tell me how it feels: we log every visitor.', mid: 'The turquoise pool is just past the rocks. Walk right in.', ready: 'Thirty-nine degrees, give or take. Thank you for the data point!', after: 'The plume over the crater is steam, not smoke. Mostly.' },
  { id: 'maze', giver: 'olu', who: 'HEAD GARDENER OLU', where: 'Lotus Gardens', title: 'Lost in the hedges', goal: 'Reach the golden orb in the centre of the hedge maze', need: 1, reward: 30,
    offer: 'I planted this maze myself, seven by seven. Everyone gets lost the first time. Find the golden orb in the middle.', mid: 'The entrance is right behind me. Keep one hand on the hedge if you get stuck.', ready: 'You found it! Most people give up and climb over. Not that they can.', after: 'The koi pond bridge is the best spot for photos.' },
  { id: 'coffee', giver: 'barista', who: 'BARISTA', where: 'Byte Café (inside)', title: 'Regular customer', goal: 'Buy 3 drinks at the Byte Café counter', need: 3, reward: 20,
    offer: 'Regulars get their name on the cup. Three drinks and you are one of them. Each one gives you a little boost, too.', mid: 'The counter is right behind me. Press F there.', ready: 'Your name is on the cup now. Literally.', after: 'Musician Lucy plays here every evening.' },
  { id: 'premiere', giver: 'usher', who: 'USHER', where: 'Pixel Cinema (inside)', title: 'Premiere night', goal: 'Watch the island film (menu ☰ → Island film)', need: 1, reward: 25,
    offer: 'Tonight we premiere a film about all fourteen islands, shot from the air. Open the menu (☰) and pick Island film.', mid: 'Menu ☰ at the top right, then 🎬 Island film.', ready: 'Did you see your own building from above? Here is your ticket refund.', after: 'The outro with the credits is in the menu too.' },
  { id: 'bookworm', giver: 'librarian', who: 'LIBRARIAN', where: 'Library (inside)', title: 'Bookworm', goal: 'Read 3 different shelves in the Library', need: 3, reward: 20,
    offer: 'A library is only quiet until someone opens a book. Read at three different shelves and you get a reader card.', mid: 'Walk up to a bookcase and press F.', ready: 'Three chapters! The Codex quiz will be easy now.', after: 'Scholar Finn knows the history of the Center Arch.' },
  { id: 'cabinets', giver: 'gamer', who: 'PRO GAMER REX', where: 'Arcade (inside)', title: 'Cabinet crawl', goal: 'Play 2 different arcade cabinets', need: 2, reward: 20,
    offer: 'Real gamers play every cabinet, not just their favourite. Try two of them.', mid: 'Press F at any glowing cabinet.', ready: 'Respect. You are on the wall of fame now.', after: 'The claw machine is rigged in your favour on Fridays. Probably.' },
  { id: 'starter', giver: 'shopkeeper', who: 'SHOPKEEPER', where: 'Tribe Mart (inside)', title: 'Small business', goal: 'Open 2 island businesses (💼 button or key I)', need: 2, reward: 40,
    offer: 'Want to earn coins while you explore? Open a lemonade stand at Sunset Beach, a kiosk at the harbour, anything. Two businesses and I will stock your shelves.', mid: 'Press I or the 💼 button to open the business list.', ready: 'Two businesses! Do not forget to empty the tills.', after: 'Managers bank the till for you, even while you are away.' },
  { id: 'tycoon', giver: 'deputy', who: 'DEPUTY MAYOR', where: 'Town Hall (inside)', title: 'Island tycoon', goal: 'Reach 🪙 15 per minute of business income', need: 1, reward: 80,
    offer: 'The council wants the islands to thrive. Grow your businesses until they earn fifteen coins a minute together.', mid: 'Upgrade your businesses. Level 10 doubles the income.', ready: 'Fifteen a minute! The council names you an island tycoon.', after: 'Level 25 doubles the income again.' },
];
export const questById = (id) => QUESTS.find(q => q.id === id);
export const questFor = (giver) => QUESTS.find(q => q.giver === giver);
export const qs = (id) => save.quests[id] || { state: 'new', n: 0 };
export function startQuest(id) { if (save.quests[id]) return; save.quests[id] = { state: 'active', n: 0 }; persist(); questFns.forEach(f => f(id, 'start')); }
const questFns = new Set();
export const onQuest = (fn) => questFns.add(fn);
/** Count progress. key de-duplicates (e.g. island id). Returns true when the quest becomes ready to hand in. */
export function progress(id, key = null, by = 1) {
  const s = save.quests[id]; if (!s || s.state !== 'active') return false;
  const q = questById(id);
  if (key != null) { s.keys ||= []; if (s.keys.includes(key)) return false; s.keys.push(key); s.n = s.keys.length; } else s.n = Math.min(q.need, s.n + by);
  if (s.n >= q.need) { s.state = 'ready'; message(q.who, `${q.title}: done! Come back to me at ${q.where} for your reward.`); }
  persist(); questFns.forEach(f => f(id, s.state === 'ready' ? 'ready' : 'progress'));
  return s.state === 'ready';
}
export function handIn(id) { const s = save.quests[id]; if (!s || s.state !== 'ready') return 0; const q = questById(id); s.state = 'done'; persist(); addCoins(q.reward, 'quest'); questFns.forEach(f => f(id, 'done')); return q.reward; }
export const activeQuests = () => QUESTS.filter(q => ['active', 'ready'].includes(save.quests[q.id]?.state));

// ---------- achievements ----------
export const ACH = [
  { id: 'first-steps', title: 'First steps', text: 'Enter the world', reward: 0 },
  { id: 'chatty', title: 'Chatty', text: 'Talk to 3 hosts', reward: 10 },
  { id: 'regular', title: 'Regular', text: 'Go inside 5 different buildings', reward: 15 },
  { id: 'globetrotter', title: 'Globetrotter', text: 'Visit all 8 islands', reward: 40 },
  { id: 'rider', title: 'Rider', text: 'Take 3 rides (ferry, flight, balloon, wheel)', reward: 15 },
  { id: 'wheel', title: 'Round and round', text: 'Ride the big wheel', reward: 5 },
  { id: 'balloon', title: 'Up, up', text: 'Take a balloon ride', reward: 10 },
  { id: 'event', title: 'Live!', text: 'Attend a live event', reward: 10 },
  { id: 'hundred', title: 'Coin hoarder', text: 'Earn 100 coins in total', reward: 20 },
  { id: 'arcade', title: 'High score', text: 'Score 20+ in Coin Catcher', reward: 10 },
  { id: 'film', title: 'Cinephile', text: 'Watch the film at Pixel Cinema', reward: 5 },
  { id: 'photo', title: 'Snapshot', text: 'Take a photo with the phone', reward: 5 },
  { id: 'flip', title: 'Acrobat', text: 'Double-jump (Space twice)', reward: 5 },
  { id: 'swim', title: 'Into the blue', text: 'Go for a swim', reward: 5 },
  { id: 'night', title: 'Night owl', text: 'Be outside at night', reward: 5 },
  { id: 'dresser', title: 'New look', text: 'Change your outfit', reward: 5 },
  { id: 'questor', title: 'Helping hand', text: 'Finish 5 side quests', reward: 30 },
  { id: 'astronaut', title: 'Astronaut', text: 'Reach orbit in TRIBE-1', reward: 25 },
  { id: 'spacefarer', title: 'Spacefarer', text: 'Finish all 9 space missions', reward: 100 },
  { id: 'ace', title: 'Saucer ace', text: 'Shoot down 10 alien saucers', reward: 30 },
  { id: 'firefighter', title: 'Firefighter', text: 'Put out a fire', reward: 15 },
  { id: 'highground', title: 'High ground', text: 'Pass a tsunami drill', reward: 10 },
  { id: 'diver', title: 'Deep diver', text: 'Dive under water (C)', reward: 5 },
  { id: 'explorer', title: 'Sea explorer', text: 'Make every underwater discovery', reward: 30 },
  { id: 'treasure', title: 'Treasure hunter', text: 'Find the sunken treasure', reward: 20 },
  { id: 'dogfriend', title: 'Dog friend', text: 'Pet 5 different dogs (G)', reward: 10 },
  { id: 'dogfinder', title: 'Lost & found', text: 'Bring Biscuit home', reward: 15 },
  { id: 'adopt', title: 'Best friend', text: 'Adopt a dog', reward: 10 },
  { id: 'fetch', title: 'Good throw', text: 'Play fetch 5 times (T)', reward: 10 },
  { id: 'heli', title: 'Rotorhead', text: 'Fly a helicopter', reward: 10 },
  { id: 'zipline', title: 'Zip!', text: 'Ride the waterfall zipline', reward: 5 },
  { id: 'peacemaker', title: 'Peacemaker', text: 'Calm 3 street scuffles', reward: 15 },
  { id: 'goodsamaritan', title: 'Good samaritan', text: 'Help every rough sleeper into a bed', reward: 30 },
  { id: 'maker', title: 'Maker', text: 'Place something on Maker Isle', reward: 5 },
  { id: 'architect', title: 'Architect', text: 'Have 25 objects on Maker Isle', reward: 25 },
  { id: 'atlas', title: 'Sky traveller', text: 'Travel with the Atlas map', reward: 5 },
];
const achFns = new Set();
export const onAch = (fn) => achFns.add(fn);
export function unlock(id) { if (save.ach[id]) return false; const a = ACH.find(x => x.id === id); if (!a) return false; save.ach[id] = Date.now(); persist(); if (a.reward) addCoins(a.reward, 'achievement'); achFns.forEach(f => f(a)); return true; }

// ---------- shop (coins only) ----------
// Outfit pieces map onto character.js options; emotes onto character emotes.
export const SHOP = [
  { id: 'hat-cap', cat: 'Hats', name: 'Snapback cap', price: 15, set: { hat: 'cap' } },
  { id: 'hat-beanie', cat: 'Hats', name: 'Beanie', price: 15, set: { hat: 'beanie' } },
  { id: 'hat-bucket', cat: 'Hats', name: 'Bucket hat', price: 20, set: { hat: 'bucket' } },
  { id: 'hat-straw', cat: 'Hats', name: 'Straw hat', price: 20, set: { hat: 'straw' } },
  { id: 'hat-beret', cat: 'Hats', name: 'Beret', price: 25, set: { hat: 'beret' } },
  { id: 'hat-cowboy', cat: 'Hats', name: 'Cowboy hat', price: 35, set: { hat: 'cowboy' } },
  { id: 'hat-tophat', cat: 'Hats', name: 'Top hat', price: 45, set: { hat: 'tophat' } },
  { id: 'hat-captain', cat: 'Hats', name: 'Captain hat', price: 40, set: { hat: 'captain' } },
  { id: 'hat-antenna', cat: 'Hats', name: 'Antenna headband', price: 50, set: { hat: 'antenna' } },
  { id: 'hat-crown', cat: 'Hats', name: 'Golden crown', price: 120, set: { hat: 'crown' } },
  { id: 'hat-halo', cat: 'Hats', name: 'Halo', price: 150, set: { hat: 'halo' } },
  { id: 'gl-round', cat: 'Glasses', name: 'Round glasses', price: 15, set: { glasses: 'round' } },
  { id: 'gl-shades', cat: 'Glasses', name: 'Sunglasses', price: 25, set: { glasses: 'shades' } },
  { id: 'gl-star', cat: 'Glasses', name: 'Star glasses', price: 40, set: { glasses: 'star' } },
  { id: 'top-hoodie', cat: 'Tops', name: 'Hoodie', price: 25, set: { top: 'hoodie' } },
  { id: 'top-jacket', cat: 'Tops', name: 'Field jacket', price: 30, set: { top: 'jacket' } },
  { id: 'top-sweater', cat: 'Tops', name: 'Knit sweater', price: 30, set: { top: 'sweater' } },
  { id: 'top-shirt', cat: 'Tops', name: 'Island shirt', price: 25, set: { top: 'shirt' } },
  { id: 'top-suit', cat: 'Tops', name: 'Sharp suit', price: 60, set: { top: 'suit' } },
  { id: 'top-overalls', cat: 'Tops', name: 'Overalls', price: 30, set: { top: 'overalls' } },
  { id: 'bot-jeans', cat: 'Bottoms', name: 'Jeans', price: 15, set: { bottom: 'jeans' } },
  { id: 'bot-shorts', cat: 'Bottoms', name: 'Shorts', price: 15, set: { bottom: 'shorts' } },
  { id: 'bot-skirt', cat: 'Bottoms', name: 'Skirt', price: 20, set: { bottom: 'skirt' } },
  { id: 'bot-trousers', cat: 'Bottoms', name: 'Trousers', price: 20, set: { bottom: 'trousers' } },
  { id: 'neck-scarf', cat: 'Extras', name: 'Scarf', price: 15, set: { neck: 'scarf' } },
  { id: 'bag-shoulder', cat: 'Extras', name: 'Shoulder bag', price: 20, set: { bag: 'shoulder' } },
  { id: 'shoes-boots', cat: 'Extras', name: 'Boots', price: 20, set: { shoes: 'boots' } },
  { id: 'emote-dance', cat: 'Emotes', name: 'Dance', price: 0, emote: 'dance' },
  { id: 'emote-laugh', cat: 'Emotes', name: 'Laugh', price: 10, emote: 'laugh' },
  { id: 'emote-bow', cat: 'Emotes', name: 'Bow', price: 10, emote: 'bow' },
  { id: 'emote-think', cat: 'Emotes', name: 'Think', price: 10, emote: 'think' },
  { id: 'emote-shrug', cat: 'Emotes', name: 'Shrug', price: 10, emote: 'shrug' },
  { id: 'emote-spin', cat: 'Emotes', name: 'Spin', price: 25, emote: 'spin' },
  { id: 'hat-pilot', cat: 'Hats', name: 'Pilot cap', price: 30, set: { hat: 'pilot' } },
  { id: 'hat-chef', cat: 'Hats', name: 'Chef hat', price: 25, set: { hat: 'chef' } },
  { id: 'hat-ranger', cat: 'Hats', name: 'Ranger hat', price: 25, set: { hat: 'ranger' } },
  { id: 'top-apron', cat: 'Tops', name: 'Apron', price: 15, set: { top: 'apron' } },
  { id: 'hold-camera', cat: 'Extras', name: 'Camera (held)', price: 20, set: { hold: 'camera' } },
  { id: 'hold-guitar', cat: 'Extras', name: 'Guitar (held)', price: 45, set: { hold: 'guitar' } },
  { id: 'hold-umbrella', cat: 'Extras', name: 'Umbrella (held)', price: 15, set: { hold: 'umbrella' } },
  { id: 'hold-balloon', cat: 'Extras', name: 'Party balloon (held)', price: 10, set: { hold: 'balloon' } },
  { id: 'hold-coffee', cat: 'Extras', name: 'Coffee to go (held)', price: 5, set: { hold: 'coffee' } },
];
export const owns = (id) => save.owned.includes(id) || SHOP.find(s => s.id === id)?.price === 0;
export function buy(id) {
  const it = SHOP.find(s => s.id === id); if (!it || owns(id)) return 'owned';
  if (!spend(it.price)) return 'poor';
  save.owned.push(id); if (it.emote && !save.emotes.includes(it.emote)) save.emotes.push(it.emote); persist(); return 'ok';
}
export const EMOTE_KEYS = ['cheer', 'dance', 'clap', 'laugh', 'bow', 'point', 'think', 'shrug', 'spin'];
export const hasEmote = (e) => save.emotes.includes(e) || (e === 'dance');
