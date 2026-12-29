// Harita verisi: yükseklik ve biyom tablosundan renkli kabartma üretir. Küçük harita ve 3D harita ortak kullanır.
import { REALMS, REALM, SEA, SIZE } from '../world/gen.js';
const COL = [[104, 164, 74], [226, 178, 100], [226, 240, 248], [92, 66, 58], [84, 134, 98], [150, 206, 128], [46, 96, 94], [0, 0, 0], [196, 180, 146], [255, 122, 40]];
const cache = new WeakMap();
export function mapData(world, r) {
  let c = cache.get(world); if (!c) cache.set(world, c = []); if (c[r]) return c[r]; const R = REALMS[r]; if (r === 0) { if (!world.map) return null; return c[0] = { r, w: SIZE, d: SIZE, h: world.map.h, b: world.map.b, ox: 0 }; }
  const h = new Uint8Array(R.w * R.d), b = new Uint8Array(R.w * R.d); for (let z = 0; z < R.d; z++) for (let x = 0; x < R.w; x++) { const q = world.gen.column(x + r * REALM, z); h[z * R.w + x] = q.h; b[z * R.w + x] = q.site ? 8 : q.b; } return c[r] = { r, w: R.w, d: R.d, h, b, ox: r * REALM };
}
export function paint(m, scale = 1) {
  const W = m.w * scale, D = m.d * scale, cv = document.createElement('canvas'); cv.width = W; cv.height = D; const x = cv.getContext('2d'), im = x.createImageData(W, D), o = im.data, H = (a, b) => m.h[Math.min(m.d - 1, Math.max(0, b)) * m.w + Math.min(m.w - 1, Math.max(0, a))];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const a = i / scale | 0, b = j / scale | 0, h = H(a, b), k = m.b[b * m.w + a], q = (j * W + i) * 4; let c = COL[k] || COL[0], s; if (!h && m.r) { o[q + 3] = 0; continue; }
    if (m.r === 0 && h < SEA + 1 && k !== 9) { const d = Math.min(1, (SEA + 1 - h) / 9); c = [70 - 56 * d, 200 - 110 * d, 204 - 80 * d]; s = 1; } else { s = 1 + (H(a - 1, b - 1) - h) * -.085 + (H(a - 1, b) - h) * -.05 + (h - 26) * .012; s = Math.max(.55, Math.min(1.35, s)); if (m.r === 0 && h === SEA + 1) c = [232, 210, 160]; } const n = 1 + ((((i * 73856093) ^ (j * 19349663)) >>> 7) % 100 - 50) / 900;
    o[q] = c[0] * s * n; o[q + 1] = c[1] * s * n; o[q + 2] = c[2] * s * n; o[q + 3] = 255;
  } x.putImageData(im, 0, 0); return cv;
}
