import { encodeRgbaPng } from '../src/png.mjs';

/** A spec-compliant 1024×1024 room: cream floor diamond, slab, two back walls, a teal "mainframe" block. */
export function goodRoomPng() {
  const W = 1024, H = 1024, px = new Uint8Array(W * H * 4);
  const set = (x, y, r, g, b) => { const i = (y * W + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = Math.abs(x - 512) / 448, dy = Math.abs(y - 736) / 224;
    if (dx + dy <= 1) set(x, y, 239, 230, 210);                                   // floor
    else if (y > 736 && x > 64 && x < 960 && y <= 736 + 224 * (1 - dx) + 20) set(x, y, 191, 182, 164); // slab
    // back-left wall: above the upper-left floor edge from (64,736) to (512,512), 360px high
    else if (x >= 64 && x <= 512 && y < 736 - (x - 64) / 2 && y > 736 - (x - 64) / 2 - 360) set(x, y, 247, 243, 234);
    else if (x > 512 && x <= 960 && y < 512 + (x - 512) / 2 && y > 512 + (x - 512) / 2 - 360) set(x, y, 232, 247, 241);
    if (x > 600 && x < 700 && y > 560 && y < 700) set(x, y, 114, 198, 189);           // mainframe
  }
  return encodeRgbaPng(W, H, px);
}

export function opaquePng(w = 1024, h = 1024) {
  const px = new Uint8Array(w * h * 4).fill(255);
  return encodeRgbaPng(w, h, px);
}

export function edgeTouchingPng() {
  const W = 1024, H = 1024, px = new Uint8Array(W * H * 4);
  for (let y = 300; y < 960; y++) for (let x = 0; x < 1024; x++) { const i = (y * W + x) * 4; px[i] = 200; px[i + 3] = 255; }
  return encodeRgbaPng(W, H, px);
}
