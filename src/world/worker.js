// Üretim ve ağ örgüsü işçisi: ana iş parçacığını hiç bekletmez.
import { Gen, CH, H, inBounds, SIZE } from './gen.js';
import { meshChunk } from './mesh.js';
import { isCube } from './blocks.js';
let gen, chunks, edits; const K = (cx, cz) => cx * 1024 + cz;
function data(cx, cz) { const k = K(cx, cz); let d = chunks.get(k); if (!d) { d = cx < 0 || cz < 0 ? new Uint8Array(CH * CH * H) : gen.chunk(cx, cz); const e = edits.get(k); if (e) for (const [i, v] of e) d[i] = v; chunks.set(k, d); if (chunks.size > 900) for (const q of chunks.keys()) { if (chunks.size < 700) break; if (q !== k) chunks.delete(q); } } return d; }
const get = (x, y, z) => inBounds(x, z) ? data(x >> 4, z >> 4)[((x & 15) * CH + (z & 15)) * H + y] : 0;
const top = (x, z) => { if (!inBounds(x, z)) return -9; const d = data(x >> 4, z >> 4), o = ((x & 15) * CH + (z & 15)) * H; for (let y = H - 1; y >= 0; y--) if (isCube[d[o + y]]) return y; return -9; };
function edit(l) { for (const [x, y, z, v] of l) { const k = K(x >> 4, z >> 4), i = ((x & 15) * CH + (z & 15)) * H + y; let m = edits.get(k); if (!m) edits.set(k, m = new Map()); m.set(i, v); const d = chunks.get(k); if (d) d[i] = v; } }
function mesh(cx, cz, first) {
  const d = data(cx, cz), m = meshChunk(cx, cz, d, get, top), c = d.slice(); const tr = [c.buffer]; for (const q of [m.open, m.cave]) tr.push(q.p.buffer, q.d.buffer, q.e.buffer, q.i.buffer);
  postMessage({ t: 'chunk', cx, cz, data: c, open: m.open, cave: m.cave, specials: m.specials, lights: m.lights, props: first ? gen.props(cx, cz) : null }, tr);
}
onmessage = ({ data: m }) => {
  if (m.t === 'init') { gen = new Gen(m.seed); chunks = new Map(); edits = new Map(); edit(m.edits || []); postMessage({ t: 'ready' }); }
  else if (m.t === 'map') { const h = new Uint8Array(SIZE * SIZE), b = new Uint8Array(SIZE * SIZE); for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { const c = gen.column(x, z); h[z * SIZE + x] = c.h; b[z * SIZE + x] = c.lava ? 9 : c.site ? 8 : c.b; } postMessage({ t: 'map', h, b }, [h.buffer, b.buffer]); }
  else if (m.t === 'load') mesh(m.cx, m.cz, true);
  else if (m.t === 'edit') { edit(m.c); const s = new Set(); for (const [x, , z] of m.c) for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) s.add(K((x + a) >> 4, (z + b) >> 4)); for (const k of s) { const cx = Math.floor(k / 1024), cz = k % 1024; if (m.loaded.includes(k)) mesh(cx, cz, false); } }
};
