// Minimal PDF 1.4 writer: base-14 fonts, vector paths, Flate-compressed page streams. No dependencies.
import zlib from 'node:zlib';

const HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const FONTS = { regular: 'F1', bold: 'F2', mono: 'F3' };

// Map to WinAnsiEncoding bytes; characters outside it get readable ASCII stand-ins.
const SUBST = { '→': '->', '←': '<-', '↑': '^', '↓': 'v', '▶': '>', '►': '>', '✓': 'v', '✗': 'x', '…': '...', '≤': '<=', '≥': '>=', '≈': '~', '−': '-' };
const WINANSI = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '•': 0x95, '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '™': 0x99 };
function encode(str) {
  let out = '';
  for (const ch of String(str)) {
    if (SUBST[ch]) { out += SUBST[ch]; continue; }
    const c = ch.codePointAt(0);
    if (WINANSI[ch]) out += String.fromCharCode(WINANSI[ch]);
    else if (c < 256) out += ch;
    else out += '?';
  }
  return out;
}
const esc = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

export function textWidth(str, size, font = 'regular') {
  if (font === 'mono') return encode(str).length * 0.6 * size;
  let w = 0;
  for (const ch of encode(str)) { const c = ch.charCodeAt(0); w += (c >= 32 && c <= 126 ? HELV[c - 32] : 556); }
  return w / 1000 * size * (font === 'bold' ? 1.06 : 1);
}

const hex = h => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => v.toFixed(3)).join(' '); };

export class PdfDoc {
  constructor({ width = 595.28, height = 841.89, title = 'Document', author = '' } = {}) {
    this.W = width; this.H = height; this.pages = []; this.title = title; this.author = author;
  }
  addPage() { const p = new PdfPage(this.W, this.H); this.pages.push(p); return p; }
  toBuffer() {
    const objs = [];
    const add = body => { objs.push(body); return objs.length; };
    const catalogId = add(null), pagesId = add(null);
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const f3 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
    const gsIds = {};
    const pageIds = [];
    for (const p of this.pages) {
      for (const a of p.alphas) if (!gsIds[a]) gsIds[a] = add(`<< /Type /ExtGState /ca ${a} /CA ${a} >>`);
    }
    const gsDict = Object.entries(gsIds).map(([a, id]) => `/GS${String(a).replace('.', '_')} ${id} 0 R`).join(' ');
    for (const p of this.pages) {
      const data = zlib.deflateSync(Buffer.from(p.ops.join('\n'), 'latin1'));
      const cs = add({ stream: data, dict: `<< /Length ${data.length} /Filter /FlateDecode >>` });
      const annots = p.links.map(l => add(`<< /Type /Annot /Subtype /Link /Rect [${l.rect.map(v => v.toFixed(2)).join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${esc(encode(l.url))}) >> >>`));
      pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${this.W} ${this.H}] /Contents ${cs} 0 R /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R >> /ExtGState << ${gsDict} >> >>${annots.length ? ` /Annots [${annots.map(a => `${a} 0 R`).join(' ')}]` : ''} >>`));
    }
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map(i => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    const infoId = add(`<< /Title (${esc(encode(this.title))}) /Author (${esc(encode(this.author))}) /Producer (Vibe Tribe brief generator) /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z) >>`);
    const parts = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
    const offsets = [];
    let pos = parts[0].length;
    objs.forEach((o, i) => {
      let chunk;
      if (o && o.stream) chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n${o.dict}\nstream\n`, 'latin1'), o.stream, Buffer.from('\nendstream\nendobj\n', 'latin1')]);
      else chunk = Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1');
      offsets.push(pos); pos += chunk.length; parts.push(chunk);
    });
    const xref = [`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`, ...offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
    parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${pos}\n%%EOF\n`, 'latin1'));
    return Buffer.concat(parts);
  }
}

class PdfPage {
  constructor(W, H) { this.W = W; this.H = H; this.ops = []; this.links = []; this.alphas = new Set(); }
  Y(y) { return this.H - y; }
  fill(color) { this.ops.push(`${hex(color)} rg`); return this; }
  stroke(color, width = 1) { this.ops.push(`${hex(color)} RG ${width} w`); return this; }
  alpha(a) { this.alphas.add(a); this.ops.push(`/GS${String(a).replace('.', '_')} gs`); return this; }
  save() { this.ops.push('q'); return this; }
  restore() { this.ops.push('Q'); return this; }
  rect(x, y, w, h, { fill, stroke, width = 1, radius = 0 } = {}) {
    this.save();
    if (fill) this.fill(fill);
    if (stroke) this.stroke(stroke, width);
    if (radius) {
      const r = radius, X = x, Yt = this.Y(y), k = 0.5523 * r;
      this.ops.push(`${X + r} ${Yt} m ${X + w - r} ${Yt} l ${X + w - r + k} ${Yt} ${X + w} ${Yt - r + k} ${X + w} ${Yt - r} c ${X + w} ${Yt - h + r} l ${X + w} ${Yt - h + r - k} ${X + w - r + k} ${Yt - h} ${X + w - r} ${Yt - h} c ${X + r} ${Yt - h} l ${X + r - k} ${Yt - h} ${X} ${Yt - h + r - k} ${X} ${Yt - h + r} c ${X} ${Yt - r} l ${X} ${Yt - r + k} ${X + r - k} ${Yt} ${X + r} ${Yt} c h`);
    } else this.ops.push(`${x} ${this.Y(y + h)} ${w} ${h} re`);
    this.ops.push(fill && stroke ? 'B' : fill ? 'f' : 'S');
    return this.restore();
  }
  line(x1, y1, x2, y2, color = '#000000', width = 1, dash) {
    this.save().stroke(color, width);
    if (dash) this.ops.push(`[${dash.join(' ')}] 0 d`);
    this.ops.push(`${x1} ${this.Y(y1)} m ${x2} ${this.Y(y2)} l S`);
    return this.restore();
  }
  poly(points, { fill, stroke, width = 1, dash } = {}) {
    this.save();
    if (fill) this.fill(fill);
    if (stroke) this.stroke(stroke, width);
    if (dash) this.ops.push(`[${dash.join(' ')}] 0 d`);
    this.ops.push(points.map(([x, y], i) => `${x.toFixed(2)} ${this.Y(y).toFixed(2)} ${i ? 'l' : 'm'}`).join(' ') + ' h');
    this.ops.push(fill && stroke ? 'B' : fill ? 'f' : 'S');
    return this.restore();
  }
  text(x, y, str, { size = 11, font = 'regular', color = '#111111', align = 'left' } = {}) {
    const s = encode(str);
    let dx = 0;
    if (align !== 'left') { const w = textWidth(str, size, font); dx = align === 'center' ? -w / 2 : -w; }
    this.ops.push(`BT /${FONTS[font]} ${size} Tf ${hex(color)} rg ${(x + dx).toFixed(2)} ${this.Y(y).toFixed(2)} Td (${esc(s)}) Tj ET`);
    return this;
  }
  /** Word-wrapped paragraph. Returns the y below the last line. */
  para(x, y, str, maxW, { size = 10.5, font = 'regular', color = '#222222', leading = 1.4 } = {}) {
    for (const rawLine of String(str).split('\n')) {
      const words = rawLine.split(/\s+/);
      let line = '';
      for (const w of words) {
        const t = line ? `${line} ${w}` : w;
        if (textWidth(t, size, font) > maxW && line) { this.text(x, y, line, { size, font, color }); y += size * leading; line = w; }
        else line = t;
      }
      this.text(x, y, line, { size, font, color }); y += size * leading;
    }
    return y;
  }
  link(x, y, w, h, url) { this.links.push({ rect: [x, this.Y(y + h), x + w, this.Y(y)], url }); return this; }
}
