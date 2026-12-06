// The downloadable room brief (PDF) handed to a member's AI agent.
import { PdfDoc, textWidth } from './pdf.mjs';
import { FOOTPRINT, CAMERA, LIGHTING, PALETTE, CATALOG, PNG_SPEC, ART_GUIDELINES, exampleRoom } from './template.mjs';

const INK = '#1B2430', MUTED = '#5A6673', MINT = '#CFF3E6', TEAL = '#2E9E8F', CREAM = '#F7F3EA', GOLD = '#E4B24A', LINE = '#C9D3D0';
const M = 48; // page margin

function header(p, n, total, title, kicker) {
  p.rect(0, 0, p.W, 92, { fill: MINT });
  p.text(M, 34, 'VIBE TRIBE  ·  ROOM BRIEF', { size: 9, font: 'bold', color: TEAL });
  p.text(p.W - M, 34, `${n} / ${total}`, { size: 9, color: MUTED, align: 'right' });
  p.text(M, 62, kicker.toUpperCase(), { size: 9, font: 'bold', color: MUTED });
  p.text(M, 82, title, { size: 20, font: 'bold', color: INK });
}
function footer(p, ctx) {
  p.line(M, p.H - 40, p.W - M, p.H - 40, LINE, 0.6);
  p.text(M, p.H - 26, `Generated ${ctx.generatedAt} for ${ctx.member} · ${ctx.baseUrl}`, { size: 8, color: MUTED });
}
function h2(p, x, y, s) { p.text(x, y, s, { size: 12.5, font: 'bold', color: INK }); return y + 18; }
function bullets(p, x, y, items, w, size = 10) {
  for (const it of items) { p.text(x, y, '•', { size, color: TEAL }); y = p.para(x + 12, y, it, w - 12, { size }); y += 3; }
  return y;
}
// isometric projection helper: grid (gx, gy, z) -> page coords
function iso(ox, oy, s) { return (gx, gy, z = 0) => [ox + (gx - gy) * s, oy + (gx + gy) * s / 2 - z * s]; }

export function buildRoomBrief({ member = 'member', roomSlug = null, baseUrl = 'http://localhost:8787', generatedAt = new Date().toISOString().slice(0, 10) } = {}) {
  const doc = new PdfDoc({ title: 'Vibe Tribe Room Brief', author: 'Vibe Tribe' });
  const ctx = { member, baseUrl, generatedAt };
  const TOTAL = 6;

  // 1 — Cover / how to use ----------------------------------------------------
  let p = doc.addPage();
  p.rect(0, 0, p.W, 300, { fill: MINT });
  const pr = iso(p.W - 120, 150, 7);
  for (let i = 0; i <= 12; i++) { p.line(...pr(i, 0), ...pr(i, 12), TEAL, 0.5); p.line(...pr(0, i), ...pr(12, i), TEAL, 0.5); }
  p.poly([pr(0, 0, 0), pr(12, 0, 0), pr(12, 0, 4.4), pr(0, 0, 4.4)], { fill: CREAM, stroke: INK, width: 0.8 });
  p.poly([pr(0, 0, 0), pr(0, 12, 0), pr(0, 12, 4.4), pr(0, 0, 4.4)], { fill: '#EFE6D2', stroke: INK, width: 0.8 });
  p.text(M, 70, 'VIBE TRIBE', { size: 11, font: 'bold', color: TEAL });
  p.text(M, 112, 'Room Brief', { size: 38, font: 'bold', color: INK });
  p.text(M, 140, 'for AI agents and room builders', { size: 15, color: MUTED });
  p.para(M, 178, 'Build a world where any business can open a room. This brief fixes the shared footprint, camera, and lighting so every member room lines up with its neighbours. You choose the textures, furniture, and branding inside it.', 290, { size: 11 });
  let y = 340;
  y = h2(p, M, y, 'Prepared for');
  p.text(M, y, member, { size: 11, font: 'bold' }); y += 15;
  p.text(M, y, roomSlug ? `Room: ${roomSlug}  ·  public link after approval: ${baseUrl}/vibe/p/${roomSlug}` : 'No room yet. Your agent creates it as a private draft.', { size: 10, color: MUTED }); y += 30;
  y = h2(p, M, y, 'Three ways to send your room (each creates a PRIVATE DRAFT)');
  const routes = [
    ['MCP', `Add the server ${baseUrl}/mcp to your agent (Claude Code, Codex, Gemini CLI, or any MCP client) and link your account when the browser opens. Then ask: "Build my Vibe Tribe room."`],
    ['API key', `Create a key on ${baseUrl}/account, then POST JSON to ${baseUrl}/api/v1/rooms with the header "Authorization: Bearer <key>".`],
    ['PDF + PNG', `Give this PDF to your agent. Ask for a transparent 1024 x 1024 PNG that follows page 6, then upload it on ${baseUrl}/account.`],
  ];
  for (const [t, d] of routes) { p.rect(M, y - 12, 70, 20, { fill: TEAL, radius: 4 }); p.text(M + 35, y + 2, t, { size: 10, font: 'bold', color: '#FFFFFF', align: 'center' }); y = p.para(M + 84, y, d, p.W - 2 * M - 84, { size: 10 }); y += 10; }
  y += 6;
  y = h2(p, M, y, 'Rules every route follows');
  y = bullets(p, M, y, [
    'Membership and the one-time $10 listing payment (simulated in this demo) must be complete.',
    'Routes unlock after a real MCP or API-key connection: your agent must make at least one authenticated call.',
    'Everything your agent sends stays a private draft. An admin previews it on desktop and phone, then approves or sends it back with a note.',
    'Later edits go through the same review. Visitors keep seeing the last approved version until then.',
    'Approved rooms attach to a free edge of the plaza or of an approved neighbour.',
  ], p.W - 2 * M);
  footer(p, ctx);
  p.text(p.W - M, 34, `1 / ${TOTAL}`, { size: 9, color: MUTED, align: 'right' });

  // 2 — Footprint & dimensions ------------------------------------------------
  p = doc.addPage(); header(p, 2, TOTAL, 'The shared footprint', 'Footprint · room dimensions');
  const g = iso(p.W / 2, 200, 17);
  // floor cells
  for (let x = 0; x < 12; x++) for (let yy = 0; yy < 12; yy++) {
    const entrance = FOOTPRINT.keep_clear_cells.some(([cx, cy]) => cx === x && cy === yy);
    p.poly([g(x, yy), g(x + 1, yy), g(x + 1, yy + 1), g(x, yy + 1)], { fill: entrance ? '#FCE3C4' : ((x + yy) % 2 ? '#F3EBDA' : CREAM), stroke: LINE, width: 0.4 });
  }
  // walls
  p.poly([g(0, 0, 0), g(12, 0, 0), g(12, 0, 4), g(0, 0, 4)], { fill: '#E8F7F1', stroke: INK, width: 1 });
  p.poly([g(0, 0, 0), g(0, 12, 0), g(0, 12, 4), g(0, 0, 4)], { fill: '#D9F0E8', stroke: INK, width: 1 });
  p.poly([g(0, 0), g(12, 0), g(12, 12), g(0, 12)], { stroke: INK, width: 1.4 });
  // slab
  p.poly([g(0, 12), g(12, 12), [g(12, 12)[0], g(12, 12)[1] + 8], [g(0, 12)[0], g(0, 12)[1] + 8]], { fill: '#BFB6A4', stroke: INK, width: 0.8 });
  p.poly([g(12, 0), g(12, 12), [g(12, 12)[0], g(12, 12)[1] + 8], [g(12, 0)[0], g(12, 0)[1] + 8]], { fill: '#A99F8C', stroke: INK, width: 0.8 });
  for (let i = 0; i < 12; i += 1) { const a = g(i + 0.5, -0.6); p.text(a[0], a[1], String(i), { size: 7, color: MUTED, align: 'center' }); const b = g(-0.7, i + 0.5); p.text(b[0], b[1], String(i), { size: 7, color: MUTED, align: 'center' }); }
  let a = g(12, 0); p.text(a[0] + 6, a[1] + 26, 'x →', { size: 9, font: 'bold', color: TEAL });
  p.text(a[0] - 60, a[1] - 74, 'north wall', { size: 9, font: 'bold', color: TEAL, align: 'center' });
  a = g(0, 12); p.text(a[0] - 6, a[1] + 26, '← y', { size: 9, font: 'bold', color: TEAL, align: 'right' });
  p.text(a[0] + 60, a[1] - 74, 'west wall', { size: 9, font: 'bold', color: TEAL, align: 'center' });
  a = g(6, 12.6); p.text(a[0] - 40, a[1] + 22, 'ENTRANCE (keep clear)', { size: 9, font: 'bold', color: '#C9731E', align: 'center' });
  // mainframe example
  const mf = [9, 1];
  p.poly([g(mf[0], mf[1], 0), g(mf[0] + 2, mf[1], 0), g(mf[0] + 2, mf[1] + 2, 0), g(mf[0], mf[1] + 2, 0)], { fill: '#72C6BD', stroke: INK, width: 0.8 });
  a = g(mf[0] + 1, mf[1] + 1); p.text(a[0], a[1] + 3, 'mainframe', { size: 7, font: 'bold', color: INK, align: 'center' });
  y = 590;
  y = h2(p, M, y, 'Dimensions');
  const dims = [
    ['Floor grid', `${FOOTPRINT.cells.x} × ${FOOTPRINT.cells.y} cells. 1 cell = ${FOOTPRINT.cell_size_m} m in the 3D world (100 Unreal units).`],
    ['Room size', `${FOOTPRINT.cells.x} m × ${FOOTPRINT.cells.y} m. Back walls ${FOOTPRINT.wall_height_m} m high (north and west). Front walls stay open for the camera.`],
    ['Origin', 'Cell (0,0) is the back corner where the north and west walls meet. x grows to the right along the north wall, y grows to the left along the west wall.'],
    ['Entrance', 'Door gap in the south edge. Cells (5,10) (6,10) (5,11) (6,11) must stay free of floor objects.'],
    ['Map tile', 'One room = one map tile. Tiles share edges with the plaza (Tribe Center, a 2 × 2 tile square) or with approved neighbours.'],
  ];
  for (const [k, v] of dims) { p.text(M, y, k, { size: 10, font: 'bold' }); y = p.para(M + 90, y, v, p.W - 2 * M - 90, { size: 10 }); y += 4; }
  footer(p, ctx);

  // 3 — Camera, projection & lighting ----------------------------------------
  p = doc.addPage(); header(p, 3, TOTAL, 'Camera, projection and lighting', 'Fixed for every room');
  // 2:1 diagram
  const ox = M + 10, oy = 170;
  p.poly([[ox, oy + 60], [ox + 120, oy], [ox + 240, oy + 60], [ox + 120, oy + 120]], { fill: CREAM, stroke: INK, width: 1.2 });
  p.line(ox + 120, oy + 60, ox + 240, oy + 60, GOLD, 1, [3, 2]); p.line(ox + 240, oy + 60, ox + 240, oy, GOLD, 1, [3, 2]);
  p.text(ox + 180, oy + 74, '2 px across', { size: 9, font: 'bold', color: '#B07F1B', align: 'center' });
  p.text(ox + 246, oy + 34, '1 px up', { size: 9, font: 'bold', color: '#B07F1B' });
  p.text(ox, oy + 150, 'Dimetric 2:1 ("pixel isometric"): floor edges run', { size: 9.5, color: MUTED });
  p.text(ox, oy + 163, '2 pixels across for every 1 pixel up.', { size: 9.5, color: MUTED });
  // light diagram
  const lx = 360, ly = 150;
  p.rect(lx, ly, 160, 140, { fill: '#F4FBF8', stroke: LINE, radius: 8 });
  p.save().fill('#FFE8A8'); p.ops.push(`${lx + 28} ${p.Y(ly + 28)} m ${lx + 46} ${p.Y(ly + 28)} l ${lx + 37} ${p.Y(ly + 12)} l h f`); p.restore();
  p.rect(lx + 18, ly + 18, 22, 22, { fill: '#FFD45E', radius: 11 });
  p.line(lx + 44, ly + 44, lx + 84, ly + 84, GOLD, 2); p.poly([[lx + 84, ly + 84], [lx + 74, ly + 82], [lx + 82, ly + 74]], { fill: GOLD });
  p.poly([[lx + 80, ly + 92], [lx + 120, ly + 112], [lx + 138, ly + 120], [lx + 98, ly + 100]], { fill: '#566675' });
  p.rect(lx + 76, ly + 76, 26, 26, { fill: '#EFE6D2', stroke: INK, width: 0.8 });
  p.text(lx + 80, ly + 132, 'key light upper-left', { size: 8.5, color: MUTED, align: 'center' });
  y = 360;
  y = h2(p, M, y, 'Camera');
  y = bullets(p, M, y, [`Projection: ${CAMERA.projection}. Orthographic, yaw ${CAMERA.yaw_deg}°, pitch ${CAMERA.pitch_deg}°.`, CAMERA.pixel_ratio + '.', CAMERA.note], p.W - 2 * M);
  y += 6; y = h2(p, M, y, 'Lighting');
  y = bullets(p, M, y, [`Key: ${LIGHTING.key_light}.`, `Fill: ${LIGHTING.fill}.`, `Shadows: ${LIGHTING.shadows}.`, `Emissive: ${LIGHTING.emissive}`], p.W - 2 * M);
  y += 8; y = h2(p, M, y, 'World palette');
  let sx = M;
  for (const [group, cols] of Object.entries(PALETTE)) {
    p.text(sx, y, group.replace('_', ' ').toUpperCase(), { size: 7.5, font: 'bold', color: MUTED });
    let yy = y + 8;
    for (const [name, c] of Object.entries(cols)) { p.rect(sx, yy, 14, 14, { fill: c, stroke: LINE, width: 0.5, radius: 2 }); p.text(sx + 19, yy + 10.5, `${name.replace('_', ' ')} ${c}`, { size: 7.5 }); yy += 19; }
    sx += 100;
  }
  footer(p, ctx);

  // 4 — Branding & object catalog --------------------------------------------
  p = doc.addPage(); header(p, 4, TOTAL, 'Branding and furniture', 'What the owner decides');
  y = 120;
  y = h2(p, M, y, 'Art direction');
  y = p.para(M, y, ART_GUIDELINES.style, p.W - 2 * M, { size: 10 }); y += 6;
  const colW = (p.W - 2 * M - 20) / 2;
  let y1 = h2(p, M, y, 'Do'); y1 = bullets(p, M, y1, ART_GUIDELINES.do, colW, 9.5);
  let y2 = h2(p, M + colW + 20, y, "Don't"); y2 = bullets(p, M + colW + 20, y2, ART_GUIDELINES.dont, colW, 9.5);
  y = Math.max(y1, y2) + 8;
  y = h2(p, M, y, 'Branding slots');
  y = bullets(p, M, y, ['theme.floor / walls / accent / sign / screen: #RRGGBB colours.', 'sign_text: up to 24 characters, shown on wall signs (e.g. "ON AIR").', 'Object color and label: per-object accent and a short caption on screens.', 'Interactions: open_profile (mainframe), open_link, show_text, play_animation.'], p.W - 2 * M, 9.5);
  y += 6; y = h2(p, M, y, 'Object catalog (footprint in cells: width × depth)');
  const entries = Object.entries(CATALOG);
  const cols = 3, cw = (p.W - 2 * M) / cols, rows = Math.ceil(entries.length / cols);
  entries.forEach(([k, v], i) => {
    const cx = M + Math.floor(i / rows) * cw, cy = y + (i % rows) * 12.5;
    p.text(cx, cy, k, { size: 8, font: 'mono', color: INK });
    p.text(cx + 92, cy, v.layer === 'wall' ? `wall ${v.w}` : `${v.w}×${v.d}${v.layer === 'rug' ? ' rug' : ''}`, { size: 8, color: MUTED });
  });
  footer(p, ctx);

  // 5 — Example JSON ----------------------------------------------------------
  p = doc.addPage(); header(p, 5, TOTAL, 'Example room JSON', 'Send this shape over MCP or the API');
  // Compact layout: one line per field, one line per array item.
  const ex = exampleRoom();
  const lines = ['{', `  "schema": "${ex.schema}",`, '  "profile": {'];
  const pk = Object.entries(ex.profile);
  pk.forEach(([k, v], i) => {
    const end = i < pk.length - 1 ? ',' : '';
    if (Array.isArray(v)) { lines.push(`    "${k}": [`); v.forEach((it, j) => lines.push(`      ${JSON.stringify(it)}${j < v.length - 1 ? ',' : ''}`)); lines.push(`    ]${end}`); }
    else lines.push(`    "${k}": ${JSON.stringify(v)}${end}`);
  });
  lines.push('  },', '  "room": {', `    "theme": ${JSON.stringify(ex.room.theme)},`, `    "sign_text": ${JSON.stringify(ex.room.sign_text)},`, '    "objects": [');
  ex.room.objects.forEach((o, j) => lines.push(`      ${JSON.stringify(o)}${j < ex.room.objects.length - 1 ? ',' : ''}`));
  lines.push('    ]', '  }', '}');
  y = 116;
  // Long lines wrap with a hanging indent so nothing is cut off.
  const wrapped = [];
  const maxW = p.W - 2 * M;
  for (const ln of lines) {
    let s = ln;
    const indent = ' '.repeat(ln.length - ln.trimStart().length + 4);
    while (textWidth(s, 7.4, 'mono') > maxW) {
      let cut = Math.floor(maxW / (0.6 * 7.4));
      const sp = s.lastIndexOf(',', cut); if (sp > 20) cut = sp + 1;
      wrapped.push(s.slice(0, cut)); s = indent + s.slice(cut).trimStart();
    }
    wrapped.push(s);
  }
  p.rect(M - 8, y - 12, p.W - 2 * M + 16, wrapped.length * 9.4 + 14, { fill: '#F4F6F5', stroke: LINE, radius: 6 });
  for (const s of wrapped) { p.text(M, y, s, { size: 7.4, font: 'mono', color: INK }); y += 9.4; }
  y += 12;
  p.para(M, y, `Full machine-readable template: GET ${baseUrl}/api/v1/template (no auth) or the MCP tool get_room_template. Validation errors list each problem with its JSON path.`, p.W - 2 * M, { size: 9.5, color: MUTED });
  footer(p, ctx);

  // 6 — Transparent PNG spec --------------------------------------------------
  p = doc.addPage(); header(p, 6, TOTAL, 'Transparent PNG specification', 'PDF + image route');
  const S = 0.27, cx0 = M, cy0 = 116; // 1024 px -> 276 pt
  p.rect(cx0, cy0, 1024 * S, 1024 * S, { fill: '#FFFFFF', stroke: INK, width: 1 });
  for (let i = 0; i < 1024; i += 64) for (let j = 0; j < 1024; j += 64) if (((i + j) / 64) % 2) p.rect(cx0 + i * S, cy0 + j * S, 64 * S, 64 * S, { fill: '#EEF1F0' });
  const mg = PNG_SPEC.clear_margin_px * S;
  p.rect(cx0 + mg, cy0 + mg, (1024 - 64) * S, (1024 - 64) * S, { stroke: '#D9534F', width: 0.8 });
  const D = PNG_SPEC.floor_diamond, P = ([x, yy]) => [cx0 + x * S, cy0 + yy * S];
  p.poly([P(D.left), P(D.bottom), [P(D.bottom)[0], P(D.bottom)[1] + 24 * S], [P(D.left)[0], P(D.left)[1] + 24 * S]], { fill: '#BFB6A4', stroke: INK, width: 0.6 });
  p.poly([P(D.right), P(D.bottom), [P(D.bottom)[0], P(D.bottom)[1] + 24 * S], [P(D.right)[0], P(D.right)[1] + 24 * S]], { fill: '#A99F8C', stroke: INK, width: 0.6 });
  p.poly([P(D.top), P(D.right), P(D.bottom), P(D.left)], { fill: CREAM, stroke: TEAL, width: 1.4 });
  for (const [name, pt] of Object.entries(D)) {
    const q = P(pt); p.rect(q[0] - 2, q[1] - 2, 4, 4, { fill: TEAL });
    const lbl = `${name} (${pt[0]}, ${pt[1]})`;
    if (name === 'left') p.text(q[0] + 2, q[1] - 8, lbl, { size: 7.5, font: 'bold', color: INK });
    else if (name === 'right') p.text(q[0] - 2, q[1] - 8, lbl, { size: 7.5, font: 'bold', color: INK, align: 'right' });
    else p.text(q[0], q[1] + (name === 'top' ? -6 : 16), lbl, { size: 7.5, font: 'bold', color: INK, align: 'center' });
  }
  p.text(cx0 + 512 * S, cy0 + 300 * S, 'walls and props may rise here', { size: 8, color: MUTED, align: 'center' });
  p.text(cx0 + mg + 2, cy0 + mg - 3, '32 px clear margin', { size: 7, color: '#D9534F' });
  p.text(cx0, cy0 + 1024 * S + 14, '1024 × 1024 canvas, transparent background (checker = alpha 0)', { size: 8.5, color: MUTED });
  let ry = cy0;
  const rx = cx0 + 1024 * S + 22, rw = p.W - M - rx;
  ry = h2(p, rx, ry + 6, 'Requirements');
  ry = bullets(p, rx, ry, [
    'PNG with an alpha channel: 8-bit RGBA preferred (grey+alpha and palette+tRNS are also accepted). Not interlaced.',
    'Exactly 1024 × 1024 px, or 2048 × 2048 px at 2× (all coordinates double).',
    `At most ${PNG_SPEC.max_bytes / 1048576} MB.`,
    ...PNG_SPEC.rules,
  ], rw, 9);
  y = Math.max(ry, cy0 + 1024 * S + 30) + 10;
  y = h2(p, M, y, 'What the server checks on upload');
  y = bullets(p, M, y, [
    'Valid PNG signature, chunk CRCs, IHDR, and IEND. The image is decoded and every pixel\'s alpha is read.',
    'Size and dimensions as above. All four corners transparent. At least 20% of pixels fully transparent and at least 12% with content.',
    'Under 0.2% of margin pixels non-transparent. Under 1% of the area below the floor diamond plus slab non-transparent.',
    'Ownership: the upload attaches to your own room as a new private draft version. It never touches the live version.',
  ], p.W - 2 * M, 9.5);
  y += 4; y = h2(p, M, y, 'Upload');
  bullets(p, M, y, [`Web: ${baseUrl}/account → Room → Upload transparent PNG.`, `API: POST ${baseUrl}/api/v1/rooms/<room>/image with the header "Content-Type: image/png" and the raw bytes as the body.`, 'MCP: tool upload_room_png with base64 data.'], p.W - 2 * M, 9.5);
  footer(p, ctx);

  return doc.toBuffer();
}
