// Transparent-PNG validator. Decodes the PNG itself (zlib + unfiltering) so alpha is checked pixel by pixel,
// not just by looking at the header.
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { PNG_SPEC } from './template.mjs';

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function parsePng(buf) {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(SIG)) throw new Error('Not a PNG file (bad signature)');
  let off = 8; const chunks = []; const idat = [];
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString('latin1', off + 4, off + 8);
    if (off + 12 + len > buf.length) throw new Error(`Truncated ${type} chunk`);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (crc32(buf.subarray(off + 4, off + 8 + len)) !== buf.readUInt32BE(off + 8 + len)) throw new Error(`CRC mismatch in ${type} chunk (corrupted file)`);
    chunks.push({ type, data });
    if (type === 'IDAT') idat.push(data);
    off += 12 + len;
    if (type === 'IEND') break;
  }
  const ihdr = chunks.find(c => c.type === 'IHDR');
  if (!ihdr || chunks[0].type !== 'IHDR') throw new Error('Missing IHDR');
  if (!chunks.some(c => c.type === 'IEND')) throw new Error('Missing IEND (truncated file)');
  const h = ihdr.data;
  const info = { width: h.readUInt32BE(0), height: h.readUInt32BE(4), bitDepth: h[8], colorType: h[9], interlace: h[12] };
  return { info, chunks, idat: Buffer.concat(idat) };
}

/** Decode to an 8-bit alpha plane (Uint8Array, width*height). Supports colour types 0,2,3,4,6 at depth 8 (and 16 for 4/6). */
export function decodeAlpha(png) {
  const { width: W, height: H, bitDepth, colorType, interlace } = png.info;
  if (interlace) throw new Error('Interlaced PNGs are not supported. Export without interlacing (Adam7 off).');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`Unknown colour type ${colorType}`);
  if (!(bitDepth === 8 || (bitDepth === 16 && (colorType === 4 || colorType === 6)))) throw new Error(`Bit depth ${bitDepth} with colour type ${colorType} is not supported. Export 8-bit RGBA.`);
  const bpp = channels * (bitDepth / 8);
  const stride = W * bpp;
  if (W * H > 2048 * 2048) throw new Error('Image too large to analyse');
  const raw = zlib.inflateSync(png.idat);
  if (raw.length < H * (stride + 1)) throw new Error('Image data is shorter than the header says');
  const out = Buffer.alloc(H * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < H; y++) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (f !== 0) throw new Error(`Bad filter type ${f} on row ${y}`);
      cur[i] = v & 0xff;
    }
    prev = cur;
  }
  const alpha = new Uint8Array(W * H);
  if (colorType === 6 || colorType === 4) {
    const aOff = (channels - 1) * (bitDepth / 8);
    for (let p = 0; p < W * H; p++) alpha[p] = out[p * bpp + aOff];
  } else {
    const trns = png.chunks.find(c => c.type === 'tRNS');
    if (!trns) return null; // no transparency information at all
    if (colorType === 3) {
      for (let p = 0; p < W * H; p++) { const idx = out[p]; alpha[p] = idx < trns.data.length ? trns.data[idx] : 255; }
    } else if (colorType === 0) {
      const key = trns.data.readUInt16BE(0) & 0xff;
      for (let p = 0; p < W * H; p++) alpha[p] = out[p] === key ? 0 : 255;
    } else {
      const k = [trns.data.readUInt16BE(0) & 0xff, trns.data.readUInt16BE(2) & 0xff, trns.data.readUInt16BE(4) & 0xff];
      for (let p = 0; p < W * H; p++) alpha[p] = out[p * 3] === k[0] && out[p * 3 + 1] === k[1] && out[p * 3 + 2] === k[2] ? 0 : 255;
    }
  }
  return alpha;
}

// Is (x,y) below the floor diamond's lower edges + slab (i.e. in the region that must stay empty)?
function belowDiamond(x, y, s) {
  const d = PNG_SPEC.floor_diamond, slab = PNG_SPEC.slab_thickness_px * s;
  const [lx, ly] = d.left.map(v => v * s), [bx, by] = d.bottom.map(v => v * s), [rx, ry] = d.right.map(v => v * s);
  if (x <= bx) { const edgeY = ly + (by - ly) * ((x - lx) / (bx - lx)); return y > edgeY + slab + 2 * s; }
  const edgeY = by + (ry - by) * ((x - bx) / (rx - bx)); return y > edgeY + slab + 2 * s;
}

/** Full validation. Returns { ok, errors, warnings, report }. */
export function validateRoomPng(buf) {
  const errors = [], warnings = [];
  const report = { bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  if (buf.length > PNG_SPEC.max_bytes) errors.push(`File is ${(buf.length / 1048576).toFixed(2)} MB. The limit is ${PNG_SPEC.max_bytes / 1048576} MB.`);
  let png;
  try { png = parsePng(buf); } catch (e) { return { ok: false, errors: [e.message], warnings, report }; }
  Object.assign(report, png.info);
  const size = PNG_SPEC.sizes.find(s => s.w === png.info.width && s.h === png.info.height);
  if (!size) { errors.push(`Canvas is ${png.info.width}×${png.info.height}. Use 1024×1024 (or 2048×2048 at 2×).`); return { ok: false, errors, warnings, report }; }
  report.scale = size.scale;
  let alpha;
  try { alpha = decodeAlpha(png); } catch (e) { errors.push(e.message); return { ok: false, errors, warnings, report }; }
  if (!alpha) { errors.push('The PNG has no alpha channel. Export RGBA with a transparent background.'); return { ok: false, errors, warnings, report }; }
  const W = png.info.width, H = png.info.height, s = size.scale, m = PNG_SPEC.clear_margin_px * s;
  let transparent = 0, opaque = 0, partial = 0, marginHits = 0, belowHits = 0, marginPx = 0, belowPx = 0;
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = alpha[y * W + x];
    if (a === 0) transparent++; else if (a === 255) opaque++; else partial++;
    if (a > 0) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
    const inMargin = x < m || y < m || x >= W - m || y >= H - m;
    if (inMargin) { marginPx++; if (a > 8) marginHits++; }
    else if (belowDiamond(x, y, s)) { belowPx++; if (a > 8) belowHits++; }
  }
  const total = W * H;
  Object.assign(report, {
    transparent_pct: +(100 * transparent / total).toFixed(2), opaque_pct: +(100 * opaque / total).toFixed(2), partial_pct: +(100 * partial / total).toFixed(2),
    content_bbox: maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
    margin_violations_pct: +(100 * marginHits / marginPx).toFixed(3), below_floor_violations_pct: belowPx ? +(100 * belowHits / belowPx).toFixed(3) : 0,
  });
  const corners = [0, W - 1, (H - 1) * W, H * W - 1].map(i => alpha[i]);
  if (corners.some(a => a !== 0)) errors.push('The corners are not transparent. The background must be fully transparent.');
  if (transparent / total < 0.2) errors.push(`Only ${report.transparent_pct}% of pixels are transparent. The area outside the room must be clear.`);
  if ((opaque + partial) / total < 0.12) errors.push(`Only ${(100 * (opaque + partial) / total).toFixed(1)}% of the canvas has content. Draw the room on the floor diamond.`);
  if (marginHits / marginPx > 0.002) errors.push(`Content touches the ${PNG_SPEC.clear_margin_px}px clear margin (${report.margin_violations_pct}% of margin pixels). Keep the edges clear.`);
  if (belowPx && belowHits / belowPx > 0.01) errors.push(`Content extends below the floor diamond (${report.below_floor_violations_pct}% of that area). Align the floor to the template.`);
  if (report.content_bbox) {
    const b = report.content_bbox, cx = (b.x + b.w / 2) / s;
    if (Math.abs(cx - 512) > 96) warnings.push(`Content is off-centre (centre x≈${cx.toFixed(0)}px at 1×, expected ≈512).`);
    if ((b.y + b.h) / s < 900) warnings.push('The floor diamond seems to end above y=900 (1×). Check that the floor sits on the template.');
  }
  return { ok: errors.length === 0, errors, warnings, report };
}

// --- tiny PNG encoder (used to generate test fixtures and the template overlay) ---
export function encodeRgbaPng(W, H, rgba) {
  const raw = Buffer.alloc(H * (W * 4 + 1));
  for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1); }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'latin1'), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Template overlay: the floor diamond outline on a transparent 1024×1024 canvas (handed to agents with the brief). */
export function templateOverlayPng(fill = false) {
  const W = 1024, H = 1024, px = new Uint8Array(W * H * 4);
  const d = PNG_SPEC.floor_diamond;
  const inside = (x, y) => Math.abs(x - 512) / 448 + Math.abs(y - 736) / 224 <= 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const v = Math.abs(x - 512) / 448 + Math.abs(y - 736) / 224;
    if (fill && inside(x, y)) { px[i] = 239; px[i + 1] = 230; px[i + 2] = 210; px[i + 3] = 255; }
    else if (Math.abs(v - 1) < 0.006) { px[i] = 79; px[i + 1] = 201; px[i + 2] = 184; px[i + 3] = 255; }
    // slab
    else if (fill && !inside(x, y) && y > 736 && y <= 736 + 224 * (1 - Math.abs(x - 512) / 448) + 24 && x > 64 && x < 960) { px[i] = 191; px[i + 1] = 182; px[i + 2] = 164; px[i + 3] = 255; }
  }
  void d;
  return encodeRgbaPng(W, H, px);
}
