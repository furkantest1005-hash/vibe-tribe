// The shared room template every member room must follow (served to agents via MCP, REST and the PDF brief).
export const SCHEMA_ID = 'vibetribe.room/1';

export const FOOTPRINT = {
  shape: 'square',
  cells: { x: 12, y: 12 },          // floor grid, 1 cell = 1 m in the 3D world (100 Unreal units)
  cell_size_m: 1,
  wall_height_m: 4,
  walls: ['north', 'west'],          // the two back walls visible from the fixed camera
  entrance: { wall: 'south', from_cell: 5, to_cell: 6 }, // door gap the player walks through; keep cells (5..6, 10..11) free
  keep_clear_cells: [[5, 10], [6, 10], [5, 11], [6, 11]],
};

export const CAMERA = {
  projection: 'isometric (dimetric 2:1)',
  pixel_ratio: 'floor edges run 2 px across for every 1 px up',
  yaw_deg: 45, pitch_deg: 30, orthographic: true,
  note: 'Fixed for every member room so neighbours line up on the world map.',
};

export const LIGHTING = {
  key_light: 'upper left as seen by the fixed camera (high, from the west side), warm white #FFF4E0',
  fill: 'soft sky fill from the right, mint #CFF5EA at 35%',
  shadows: 'soft, falling toward the lower right, about 45% opacity',
  emissive: 'screens and signs may glow. Keep the glow inside the footprint.',
};

export const PALETTE = {
  world: { mint: '#CFF3E6', turquoise: '#4FC9B8', cyan: '#BDEFF0', sky: '#A9DCF2' },
  architecture: { warm_white: '#F7F3EA', cream: '#EFE6D2', light_grey: '#D5D8D6', stone: '#BFB6A4', wood: '#C9935F' },
  accents: { purple: '#7A5AE0', lavender: '#B9A7F2', green: '#5DBB63', orange: '#F29A4A', gold: '#E4B24A' },
  ui: { canvas: '#10151D', outline: '#F4F1E9', signs: '#F2C06B', screens: '#72C6BD', shadow: '#566675' },
};

// Object catalog: footprint in cells (w along x, d along y), layer and which interactions are allowed.
export const CATALOG = {
  mainframe:      { w: 2, d: 2, layer: 'floor', h: 2.2, label: 'Mainframe (opens your profile, required)', required: true },
  desk:           { w: 2, d: 1, layer: 'floor', h: 0.8, label: 'Desk' },
  monitor_desk:   { w: 2, d: 1, layer: 'floor', h: 1.3, label: 'Desk with monitors' },
  chair:          { w: 1, d: 1, layer: 'floor', h: 1.0, label: 'Chair' },
  armchair:       { w: 1, d: 1, layer: 'floor', h: 1.0, label: 'Armchair' },
  sofa:           { w: 3, d: 1, layer: 'floor', h: 0.9, label: 'Sofa' },
  bean_bag:       { w: 1, d: 1, layer: 'floor', h: 0.6, label: 'Bean bag' },
  coffee_table:   { w: 2, d: 1, layer: 'floor', h: 0.4, label: 'Coffee table' },
  table:          { w: 2, d: 2, layer: 'floor', h: 0.75, label: 'Table' },
  meeting_table:  { w: 3, d: 2, layer: 'floor', h: 0.75, label: 'Meeting table' },
  counter:        { w: 3, d: 1, layer: 'floor', h: 1.1, label: 'Counter / reception desk' },
  bookshelf:      { w: 2, d: 1, layer: 'floor', h: 2.2, label: 'Bookshelf' },
  shelf:          { w: 2, d: 1, layer: 'floor', h: 1.6, label: 'Open shelf' },
  server_rack:    { w: 1, d: 1, layer: 'floor', h: 2.1, label: 'Server rack' },
  camera_tripod:  { w: 1, d: 1, layer: 'floor', h: 1.6, label: 'Camera on tripod' },
  ring_light:     { w: 1, d: 1, layer: 'floor', h: 1.8, label: 'Ring light' },
  microphone:     { w: 1, d: 1, layer: 'floor', h: 1.5, label: 'Microphone stand' },
  plant:          { w: 1, d: 1, layer: 'floor', h: 0.9, label: 'Plant' },
  tall_plant:     { w: 1, d: 1, layer: 'floor', h: 1.9, label: 'Tall plant' },
  lamp:           { w: 1, d: 1, layer: 'floor', h: 1.7, label: 'Floor lamp' },
  sculpture:      { w: 1, d: 1, layer: 'floor', h: 1.6, label: 'Sculpture on plinth' },
  column:         { w: 1, d: 1, layer: 'floor', h: 4.0, label: 'Column' },
  treadmill:      { w: 2, d: 1, layer: 'floor', h: 1.4, label: 'Treadmill' },
  weights_rack:   { w: 2, d: 1, layer: 'floor', h: 1.2, label: 'Weights rack' },
  water_station:  { w: 1, d: 1, layer: 'floor', h: 1.4, label: 'Water station' },
  stage:          { w: 4, d: 3, layer: 'rug',   h: 0.4, label: 'Stage platform (furniture can stand on it)' },
  podium:         { w: 1, d: 1, layer: 'floor', h: 1.2, label: 'Podium' },
  easel:          { w: 1, d: 1, layer: 'floor', h: 1.8, label: 'Easel / display stand' },
  trophy_case:    { w: 2, d: 1, layer: 'floor', h: 1.9, label: 'Trophy case' },
  whiteboard:     { w: 2, d: 1, layer: 'floor', h: 1.9, label: 'Whiteboard' },
  arcade:         { w: 1, d: 1, layer: 'floor', h: 1.8, label: 'Arcade cabinet' },
  kiosk:          { w: 1, d: 1, layer: 'floor', h: 1.5, label: 'Info kiosk' },
  open_book:      { w: 2, d: 2, layer: 'floor', h: 1.1, label: 'Giant open book on stand' },
  phone_sculpture:{ w: 2, d: 2, layer: 'floor', h: 1.8, label: 'Phone sculpture' },
  timer_display:  { w: 2, d: 1, layer: 'floor', h: 1.6, label: 'Timer display' },
  rug:            { w: 3, d: 3, layer: 'rug',   h: 0.02, label: 'Rug (sits under furniture)' },
  screen_wall:    { w: 3, d: 0, layer: 'wall',  h: 1.8, label: 'Wall screen' },
  poster:         { w: 1, d: 0, layer: 'wall',  h: 1.2, label: 'Poster / framed print' },
  sign:           { w: 2, d: 0, layer: 'wall',  h: 0.8, label: 'Wall sign (uses sign_text)' },
  window:         { w: 2, d: 0, layer: 'wall',  h: 1.6, label: 'Window' },
  shelf_wall:     { w: 2, d: 0, layer: 'wall',  h: 0.6, label: 'Wall shelf' },
};

export const INTERACTIONS = ['none', 'open_profile', 'open_link', 'show_text', 'play_animation'];

export const EXTERIOR_STYLES = ['auto', 'studio', 'workshop', 'agency', 'gallery', 'library', 'tower', 'clubhouse', 'aframe', 'gym', 'hangar', 'clocktower', 'kiosk'];
export const EXTERIOR_ROOFS = ['auto', 'flat', 'pitched', 'terrace', 'garden', 'dome', 'glass'];
export const EXTERIOR_FEATURES = ['awning', 'balcony', 'rooftop_garden', 'neon_sign', 'planters', 'bunting', 'patio_tables', 'solar_panels', 'flag', 'fountain', 'bike_rack', 'string_lights'];

export const PNG_SPEC = {
  formats: ['PNG with alpha channel (RGBA, grey+alpha, or palette with tRNS)'],
  sizes: [{ w: 1024, h: 1024, scale: 1 }, { w: 2048, h: 2048, scale: 2 }],
  max_bytes: 4 * 1024 * 1024,
  // Coordinates at 1x. At 2x, multiply everything by 2.
  floor_diamond: { top: [512, 512], right: [960, 736], bottom: [512, 960], left: [64, 736] },
  slab_thickness_px: 24,
  clear_margin_px: 32,
  rules: [
    'Background must be fully transparent (alpha 0).',
    'The floor diamond must sit exactly on the template vertices so neighbouring rooms line up.',
    'Keep a 32 px fully transparent margin on every edge of the canvas.',
    'Nothing may extend below the floor diamond except the 24 px slab edge.',
    'Walls and props may rise above the diamond up to the clear margin at the top.',
    'Light comes from the upper left. Shadows fall to the lower right.',
    'Show a mainframe with a visible screen. Visitors tap it to open your profile.',
  ],
};

export const ART_GUIDELINES = {
  style: 'Stylised low/mid-poly miniature. Clean shapes, soft light, friendly colours, thin dark outlines allowed. Not photoreal, no neon overload.',
  palette: PALETTE,
  camera: CAMERA,
  lighting: LIGHTING,
  do: [
    'Tell the business story with 3–6 hero props and leave walkways free.',
    'Use the brand colour as an accent (signs, screens, one furniture piece), not on every surface.',
    'Keep text short and legible: sign_text max 24 characters.',
    'Include exactly one mainframe. It opens the public profile.',
  ],
  dont: [
    'No copyrighted characters, logos you do not own, or third-party brand marks.',
    'Do not block the entrance cells (5..6, 10..11).',
    'Do not place objects outside the 12 × 12 grid or overlapping each other.',
    'No real payment or personal data in room content.',
  ],
};

export function exampleRoom() {
  return {
    schema: SCHEMA_ID,
    profile: {
      name: 'Example Studio',
      tagline: 'Live builds, start to finish.',
      headline: 'Watch an app go from first prompt to launch.',
      category: 'Creator',
      location: 'Online',
      story: 'Short paragraph: who you are, what you make and why it matters to visitors.',
      audience: 'Who this is for.',
      problem: 'What problem you solve.',
      price: 'Free / from $X / contact for pricing',
      metric: { label: 'Subscribers', value: '1,234', as_of: '2026-12-03' },
      primary_link: { label: 'Watch the channel', url: 'https://example.com' },
      contact: { label: 'Contact', url: 'mailto:hello@example.com' },
      featured: [{ title: 'Live build replays', description: 'Watch a build from scratch.', url: 'https://example.com/replays' }],
      updates: [{ date: '2026-12-01', text: 'We opened our room in Vibe Tribe.' }],
    },
    room: {
      theme: { floor: '#EFE6D2', walls: '#F7F3EA', accent: '#7A5AE0', sign: '#F2C06B', screen: '#72C6BD' },
      sign_text: 'ON AIR',
      objects: [
        { id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' },
        { id: 'rug', type: 'rug', x: 3, y: 4, rotation: 0, color: '#B9A7F2' },
        { id: 'cam', type: 'camera_tripod', x: 4, y: 5, rotation: 90 },
        { id: 'light', type: 'ring_light', x: 6, y: 3, rotation: 0 },
        { id: 'desk', type: 'monitor_desk', x: 1, y: 1, rotation: 0 },
        { id: 'chair', type: 'chair', x: 1, y: 2, rotation: 180 },
        { id: 'tv', type: 'screen_wall', wall: 'north', x: 4, rotation: 0, label: '▶ PLAY', interaction: 'open_link', url: 'https://example.com/replays' },
        { id: 'sign', type: 'sign', wall: 'west', y: 5, rotation: 0 },
        { id: 'p1', type: 'tall_plant', x: 0, y: 10, rotation: 0 },
      ],
    },
  };
}

export function roomTemplate() {
  return {
    schema: SCHEMA_ID,
    footprint: FOOTPRINT,
    camera: CAMERA,
    lighting: LIGHTING,
    catalog: Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, { footprint_cells: [v.w, v.d], layer: v.layer, height_m: v.h, label: v.label, ...(v.required ? { required: true } : {}) }])),
    interactions: INTERACTIONS,
    placement_rules: [
      'Floor objects: integer x,y = top-left cell. Footprint must stay inside 0..11 on both axes.',
      'rotation is 0, 90, 180 or 270. At 90 and 270 the footprint width and depth swap.',
      'Floor objects may not overlap each other. Rugs may sit under floor objects but not overlap other rugs.',
      'Wall objects: set wall "north" (uses x) or "west" (uses y). They may not overlap on the same wall.',
      'Entrance cells (5,10) (6,10) (5,11) (6,11) must stay free of floor objects.',
      'Exactly one mainframe. Up to 40 objects in total.',
    ],
    example: exampleRoom(),
  };
}
