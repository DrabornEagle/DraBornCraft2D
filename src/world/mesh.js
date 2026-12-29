// Chunk -> köşe verisi. Yüzler: 0:+x 1:-x 2:+y 3:-y 4:+z 5:-z
import { CH, H } from './gen.js';
import { BLOCKS, isCube } from './blocks.js';
const N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// u,v eksenleri: yüz normali = u × v olacak şekilde
export const UV = [[[0, 0, -1], [0, 1, 0]], [[0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]]];
const CORN = UV.map(([u, v], f) => { const n = N[f]; return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [0, 1, 2].map(i => (n[i] > 0 ? 1 : 0) + (u[i] > 0 ? a : u[i] < 0 ? 1 - a : 0) + (v[i] > 0 ? b : v[i] < 0 ? 1 - b : 0))); });

export class Buf {
  constructor(n = 4096) { this.p = new Uint8Array(n * 4); this.d = new Uint8Array(n * 4); this.e = new Uint8Array(n * 4); this.i = []; this.n = 0; }
  grow() { for (const k of 'pde') { const o = this[k]; this[k] = new Uint8Array(o.length * 2); this[k].set(o); } }
  quad(f, x, y, z, id, capped, ao, sky, edges, glow) {
    if ((this.n + 4) * 4 > this.p.length) this.grow(); const b = BLOCKS[id], n0 = this.n, cap = f === 2 ? (b.cap !== 255 ? b.cap : b.side) : b.side;
    for (let k = 0; k < 4; k++) {
      const o = this.n++ * 4, c = CORN[f][k]; this.p[o] = x + c[0]; this.p[o + 1] = y + c[1]; this.p[o + 2] = z + c[2]; this.p[o + 3] = f;
      this.d[o] = cap; this.d[o + 1] = capped && f !== 2 && f !== 3 ? b.cap : 255; this.d[o + 2] = edges; this.d[o + 3] = glow;
      this.e[o] = ao[k] * 85; this.e[o + 1] = sky[k] * 255; this.e[o + 2] = k === 1 || k === 2 ? 255 : 0; this.e[o + 3] = k > 1 ? 255 : 0;
    }
    if (ao[0] + ao[2] > ao[1] + ao[3]) this.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3); else this.i.push(n0 + 1, n0 + 2, n0 + 3, n0 + 1, n0 + 3, n0);
  }
  out() { const n = this.n * 4; return { p: this.p.slice(0, n), d: this.d.slice(0, n), e: this.e.slice(0, n), i: this.n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), n: this.n }; }
}
const ao4 = [0, 0, 0, 0], sk4 = [0, 0, 0, 0];

// get(x,y,z) dünya koordinatı; top(x,z) sütunun en üst katı bloğu
export function meshChunk(cx, cz, data, get, top) {
  const open = new Buf(6000), cave = new Buf(3000), X = cx * CH, Z = cz * CH, W = CH + 2, D = new Uint8Array(W * W * (H + 2)), T = new Int16Array((CH + 6) * (CH + 6));
  const di = (x, y, z) => ((x + 1) * W + z + 1) * (H + 2) + y + 1;
  for (let x = -1; x <= CH; x++) for (let z = -1; z <= CH; z++) for (let y = 0; y < H; y++) D[di(x, y, z)] = x >= 0 && z >= 0 && x < CH && z < CH ? data[(x * CH + z) * H + y] : get(X + x, y, Z + z);
  for (let x = -3; x < CH + 3; x++) for (let z = -3; z < CH + 3; z++) T[(x + 3) * (CH + 6) + z + 3] = top(X + x, Z + z);
  const tp = (x, z) => T[(x + 3) * (CH + 6) + z + 3];
  // gök ışığı: çevredeki sütunların açıklığından yumuşak yaklaşım
  const skyAt = (x, y, z) => { let s = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const d = tp(Math.max(-3, Math.min(CH + 2, x + a)), Math.max(-3, Math.min(CH + 2, z + b))) - y; s += d < 0 ? 1 : Math.max(0, .35 - d * .07); } return Math.min(1, s / 25 * 1.25); };
  const s = (x, y, z) => isCube[D[di(x, y, z)]];
  const specials = [], lights = new Map();
  for (let x = 0; x < CH; x++) for (let z = 0; z < CH; z++) {
    const o = (x * CH + z) * H, tt = tp(x, z);
    for (let y = 0; y < H; y++) {
      const id = data[o + y]; if (!id) continue; if (!isCube[id]) { specials.push(X + x, y, Z + z, id); continue; }
      const b = BLOCKS[id], covered = b.cap !== 255 && !(y + 1 < H && s(x, y + 1, z));
      for (let f = 0; f < 6; f++) {
        const n = N[f], ax = x + n[0], ay = y + n[1], az = z + n[2]; if (ay < 0 || (ay < H && s(ax, ay, az))) continue;
        const [u, v] = UV[f]; let edges = 0; const g = (i, j) => s(ax + u[0] * i + v[0] * j, Math.min(H - 1, ay + u[1] * i + v[1] * j), az + u[2] * i + v[2] * j) ? 1 : 0;
        const q = (i, j) => s(x + u[0] * i + v[0] * j, Math.max(0, Math.min(H - 1, y + u[1] * i + v[1] * j)), z + u[2] * i + v[2] * j);
        if (!q(1, 0)) edges |= 1; if (!q(-1, 0)) edges |= 2; if (!q(0, 1)) edges |= 4; if (!q(0, -1)) edges |= 8;
        const r = g(1, 0), l = g(-1, 0), t = g(0, 1), d = g(0, -1), a = (p, w, c) => p && w ? 0 : 3 - p - w - c;
        ao4[0] = a(l, d, g(-1, -1)); ao4[1] = a(r, d, g(1, -1)); ao4[2] = a(r, t, g(1, 1)); ao4[3] = a(l, t, g(-1, 1));
        const deep = ay < tt - 1; const sky = deep || ay < tt + 6 ? skyAt(ax, ay, az) : 1; sk4[0] = sk4[1] = sk4[2] = sk4[3] = sky;
        if (b.light) lights.set((ax >> 1) * 4096 + (az >> 1) * 64 + (ay >> 1), [X + ax + .5, ay + .5, Z + az + .5, id]);
        (deep && sky < .3 && ay < tt - 5 ? cave : open).quad(f, x, y, z, id, covered, ao4, sk4, edges, b.light * 255);
      }
    }
  }
  return { open: open.out(), cave: cave.out(), specials, lights: [...lights.values()] };
}

// 2D kesit yüzeyi: şeridin önündeki dünya gizlenince toprağın içi görünür
export function meshSlice(x0, w, lane, get, top) {
  const b = new Buf(6000), ps = (x, y, z) => isCube[get(x, y, z)], dist = new Float32Array((w + 2) * (H + 2)).fill(9), I = (x, y) => (x + 1) * (H + 2) + y + 1;
  for (let x = -1; x <= w; x++) { dist[I(x, H)] = 0; for (let y = 0; y < H; y++) if (!ps(x0 + x, y, lane)) dist[I(x, y)] = 0; }
  for (let p = 0; p < 2; p++) { for (let x = 0; x < w; x++) for (let y = 0; y < H; y++) dist[I(x, y)] = Math.min(dist[I(x, y)], dist[I(x - 1, y)] + 1, dist[I(x, y - 1)] + 1); for (let x = w - 1; x >= 0; x--) for (let y = H - 1; y >= 0; y--) dist[I(x, y)] = Math.min(dist[I(x, y)], dist[I(x + 1, y)] + 1, dist[I(x, y + 1)] + 1); }
  for (let x = 0; x < w; x++) { const X = x0 + x, t = top(X, lane); for (let y = 0; y <= t; y++) {
    const id = get(X, y, lane); if (!isCube[id] || !ps(X, y, lane + 1)) continue; const B = BLOCKS[id], q = (i, j) => ps(X + i, y + j, lane);
    let e = 0; if (!q(1, 0)) e |= 1; if (!q(-1, 0)) e |= 2; if (!q(0, 1)) e |= 4; if (y && !q(0, -1)) e |= 8;
    const L = (i, j) => { const d = (dist[I(x, y)] + dist[I(x + i, y)] + dist[I(x, y + j)] + dist[I(x + i, y + j)]) / 4, dp = Math.max(0, t - y - j * .5); return Math.max(.0, 1 - d * .16) * Math.max(.0, 1 - dp * .10); }; const A = (i, j) => { const d = (dist[I(x, y)] + dist[I(x + i, y)] + dist[I(x, y + j)] + dist[I(x + i, y + j)]) / 4; return Math.max(.6, 3 - d * .5); };
    for (const [k, i, j] of [[0, -1, -1], [1, 1, -1], [2, 1, 1], [3, -1, 1]]) { sk4[k] = L(i, j); ao4[k] = A(i, j); }
    b.quad(4, x, y, 0, id, B.cap !== 255 && !q(0, 1), ao4, sk4, e, B.light * 255);
  } }
  return b.out();
}
