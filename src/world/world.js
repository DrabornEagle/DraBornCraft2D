// Ana iş parçacığındaki dünya: chunk yükleme, bitki örnekleme, kesit yüzeyi, ışık kaynakları.
import * as THREE from 'three';
import { Gen, CH, H, SEA, SIZE, REALM, PROPS, cellKey, inBounds, realmOf } from './gen.js';
import { BLOCKS, isSolid, isCube, B } from './blocks.js';
import { meshSlice } from './mesh.js';
import { terrainMaterial, terrainGeometry, depthMat, U, NL } from './material.js';
import { buildModel, MODELS } from './models.js';
import { entityMat, DEPTH } from '../core/sculpt.js';
import GenWorker from './worker.js?worker&inline';
const K = (cx, cz) => cx * 1024 + cz, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
const geoCache = new Map(); const modelGeo = k => { let g = geoCache.get(k); if (!g) geoCache.set(k, g = buildModel(k)); return g; };

export class World {
  constructor(scene, tex, o = {}) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.mat = terrainMaterial(tex); this.depth = depthMat({ key: 'ter' });
    this.radius = o.radius || 4; this.grass = o.grass ?? 1; this.chunks = new Map(); this.pending = new Set(); this.removed = new Map(); this.inst = new Map(); this.dirty = new Set(); this.edits = new Map(); this.objects = new Map(); this.ready = false; this.slice = null; this.sliceDirty = true; this.sx = -1e9; this.sl = -1;
    this.worker = new GenWorker(); this.worker.onmessage = e => this.on(e.data); this.onmap = null;
  }
  init(seed, edits = [], removed = []) {
    this.seed = seed; this.gen = new Gen(seed); this.sites = this.gen.sites; for (const [x, y, z, v] of edits) this.edits.set(cellKey(x, y, z), v); for (const [k, t] of removed) this.removed.set(k, t);
    this.worker.postMessage({ t: 'init', seed, edits }); this.worker.postMessage({ t: 'map' }); return new Promise(r => { this._ready = r; });
  }
  on(m) {
    if (m.t === 'ready') { this.ready = true; this._ready?.(); return; }
    if (m.t === 'map') { this.map = m; const t = new THREE.DataTexture(m.h, SIZE, SIZE, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.hTex = t; this.onmap?.(m); return; }
    const k = K(m.cx, m.cz); this.pending.delete(k); let c = this.chunks.get(k); if (!c) { c = { cx: m.cx, cz: m.cz, props: [], g: new THREE.Group() }; c.g.position.set(m.cx * CH, 0, m.cz * CH); this.chunks.set(k, c); this.group.add(c.g); }
    c.data = m.data; if (this.late?.length) this.late = this.late.filter(e => { if (K(e[0] >> 4, e[2] >> 4) !== k) return true; c.data[((e[0] & 15) * CH + (e[2] & 15)) * H + e[1]] = e[3]; return false; });
    if (m.props) { c.props = m.props; for (const p of c.props) this.dirty.add(p.k); } c.lights = m.lights;
    for (const n of ['open', 'cave']) { if (c[n]) { c[n].geometry.dispose(); c.g.remove(c[n]); c[n] = null; } if (m[n].n) { const q = c[n] = new THREE.Mesh(terrainGeometry(m[n]), this.mat); q.castShadow = n === 'open'; q.receiveShadow = true; q.customDepthMaterial = this.depth; if (n === 'cave') q.visible = U.uFold.value > 0 || !!this.under; c.g.add(q); } }
    const old = c.objs || []; for (const o of old) { this.objects.delete(o.key); this.dirty.add('o' + o.id); } c.objs = []; for (let i = 0; i < m.specials.length; i += 4) { const [x, y, z, id] = m.specials.slice(i, i + 4), o = { x, y, z, id, key: cellKey(x, y, z) }; c.objs.push(o); this.objects.set(o.key, o); this.dirty.add('o' + id); }
    this.sliceDirty = true; this.onchunk?.(c);
  }
  update(x, z, dt) {
    if (!this.ready) return; const cx = Math.floor(x / CH), cz = Math.floor(z / CH), R = this.radius, moved = cx !== this.cx || cz !== this.cz || realmOf(x) !== this.realm; this.cx = cx; this.cz = cz; this.realm = realmOf(x); this.t = (this.t || 0) + dt;
    if (moved || this.t > .5) { this.t = 0; const want = []; for (let a = -R - 1; a <= R + 1; a++) for (let b = -R - 1; b <= R; b++) { const qx = cx + a, qz = cz + b; if (qx < 0 || qz < 0 || !(inBounds(qx * CH, qz * CH))) continue; const k = K(qx, qz), q = b + .5, d = a * a + q * q; if (d <= R * R + 2 && !this.chunks.has(k) && !this.pending.has(k)) want.push([d, qx, qz, k]); }
      want.sort((a, b) => a[0] - b[0]); for (const [, a, b, k] of want.slice(0, 40)) { this.pending.add(k); this.worker.postMessage({ t: 'load', cx: a, cz: b }); }
      for (const [k, c] of this.chunks) if (Math.max(Math.abs(c.cx - cx) - 1, Math.abs(c.cz - cz)) > R + 1) this.drop(k, c); }
    this.tp = (this.tp || 0) + dt; if (this.dirty.size && this.tp > .12) { this.tp = 0; let n = 0; for (const k of this.dirty) { this.rebuild(k); this.dirty.delete(k); if (++n > 9) break; } }
  }
  get loaded() { return this.chunks.size >= 9 && this.pending.size < 6; }
  drop(k, c) { for (const n of ['open', 'cave']) c[n]?.geometry.dispose(); this.group.remove(c.g); this.chunks.delete(k); for (const p of c.props) this.dirty.add(p.k); for (const o of c.objs || []) { this.objects.delete(o.key); this.dirty.add('o' + o.id); } }
  rebuild(kind) {
    if (!MODELS[kind]) return; const isO = /^o\d/.test(kind), L = []; const deco = PROPS[kind]?.deco;
    if (isO) { const id = +kind.slice(1); for (const c of this.chunks.values()) for (const o of c.objs || []) if (o.id === id) L.push(o); } else for (const c of this.chunks.values()) for (const p of c.props) if (p.k === kind && !this.removed.has(p.key) && (!deco || this.grass >= 1 || (p.key % 100) / 100 < this.grass)) L.push(p);
    let m = this.inst.get(kind); if (!m || m.instanceMatrix.count < L.length) { if (m) { this.group.remove(m); m.dispose(); } m = new THREE.InstancedMesh(modelGeo(kind), entityMat(), Math.max(16, Math.ceil(L.length * 1.5))); m.frustumCulled = false; m.castShadow = !deco; m.receiveShadow = true; m.customDepthMaterial = DEPTH(); this.inst.set(kind, m); this.group.add(m); }
    m.count = L.length; for (let i = 0; i < L.length; i++) { const p = L[i]; if (isO) M.compose(P.set(p.x + .5, p.y, p.z + .5), Q.identity(), S.set(1, 1, 1)); else M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.r), S.setScalar(p.s)); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; m.visible = L.length > 0;
  }
  // --- blok sorguları
  get(x, y, z) { if (y < 0) return B.bedrock; if (y >= H || !inBounds(x, z)) return 0; const c = this.chunks.get(K(x >> 4, z >> 4)); return c ? c.data[((x & 15) * CH + (z & 15)) * H + y] : 0; }
  has(x, z) { return this.chunks.has(K(Math.floor(x) >> 4, Math.floor(z) >> 4)); }
  solid(x, y, z) { return isSolid[this.get(Math.floor(x), Math.floor(y), Math.floor(z))]; }
  top(x, z) { x = Math.floor(x); z = Math.floor(z); const c = this.chunks.get(K(x >> 4, z >> 4)); if (!c) return inBounds(x, z) ? this.gen?.column(x, z).h ?? 0 : -9; const o = ((x & 15) * CH + (z & 15)) * H; for (let y = H - 1; y >= 0; y--) if (isCube[c.data[o + y]]) return y; return -9; }
  groundBelow(x, y, z) { x = Math.floor(x); z = Math.floor(z); for (let q = Math.floor(y); q >= 0; q--) if (isSolid[this.get(x, q, z)]) return q + 1; return -99; }
  covered(x, y, z) { for (let q = Math.floor(y + 2); q < Math.min(H, y + 14); q++) if (isCube[this.get(Math.floor(x), q, Math.floor(z))]) return true; return false; }
  water(x, y, z) { if (x >= REALM || y >= SEA + .82 || x < 0) return false; x = Math.floor(x); z = Math.floor(z); if (!inBounds(x, z)) return true; return this.gen.column(x, z).h < SEA && !this.solid(x, y, z); }
  set(list) { // [[x,y,z,id]]
    const post = []; for (const e of list) { const [x, y, z, v] = e; if (y < 1 || y >= H || !inBounds(x, z)) continue; this.edits.set(cellKey(x, y, z), v); const c = this.chunks.get(K(x >> 4, z >> 4)); if (c) c.data[((x & 15) * CH + (z & 15)) * H + y] = v; else if (this.pending.has(K(x >> 4, z >> 4))) (this.late ||= []).push(e); post.push(e); }
    if (post.length) { this.worker.postMessage({ t: 'edit', c: post, loaded: [...this.chunks.keys()] }); this.sliceDirty = true; }
  }
  removeProp(key, until) { this.removed.set(key, until); const p = this.findProp(key); if (p) this.dirty.add(p.k); this.tp = 9; }
  restoreProp(key) { this.removed.delete(key); const p = this.findProp(key); if (p) this.dirty.add(p.k); }
  findProp(key) { const x = Math.floor(key / 32768), z = Math.floor(key % 32768 / 64), c = this.chunks.get(K(x >> 4, z >> 4)); return c?.props.find(p => p.key === key); }
  near(x, z, r, f) { const out = []; for (let a = (x - r) >> 4; a <= (x + r) >> 4; a++) for (let b = (z - r) >> 4; b <= (z + r) >> 4; b++) { const c = this.chunks.get(K(a, b)); if (c) for (const p of c.props) if (!PROPS[p.k].deco && !this.removed.has(p.key) && (p.x - x) ** 2 + (p.z - z) ** 2 < r * r && (!f || f(p))) out.push(p); } return out; }
  // --- 2D kesit
  updateSlice(x, lane, fold) {
    for (const c of this.chunks.values()) if (c.cave) c.cave.visible = fold > 0; if (fold <= 0) { if (this.slice) this.slice.visible = false; return; }
    const W = 104; if (this.sliceDirty || Math.abs(x - this.sx) > 14 || lane !== this.sl) { const x0 = Math.max(0, Math.floor(x) - W / 2); const b = meshSlice(x0, W, lane, (a, y, z) => this.get(a, y, z), (a, z) => this.top(a, z)); if (this.slice) { this.slice.geometry.dispose(); this.group.remove(this.slice); this.slice = null; }
      if (b.n) { const g = terrainGeometry(b); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(W / 2, 32, 1), 70); this.slice = new THREE.Mesh(g, this.mat); this.slice.receiveShadow = false; this.slice.position.set(x0, 0, lane); this.group.add(this.slice); } this.sx = x; this.sl = lane; this.sliceDirty = false; }
    if (this.slice) this.slice.visible = fold > .3;
  }
  // --- ışıklar: en yakın kaynaklar shader listesine
  lights(px, py, pz, extra) {
    const L = []; for (const e of extra) L.push([e.p ?? -50, e.x, e.y, e.z, e.r, e.c]); const add = (x, y, z, id, r) => { const d = (x - px) ** 2 + (y - py) ** 2 * .7 + (z - pz) ** 2; if (d < 900) L.push([d, x, y, z, r, BLOCKS[id].lc]); };
    for (const c of this.chunks.values()) { if (Math.abs(c.cx * 16 + 8 - px) > 40 || Math.abs(c.cz * 16 + 8 - pz) > 40) continue; for (const o of c.objs || []) if (BLOCKS[o.id].light) add(o.x + .5, o.y + .8, o.z + .5, o.id, BLOCKS[o.id].r || 7); const l = c.lights || []; for (const q of l) add(q[0], q[1], q[2], q[3], 5.5); }
    L.sort((a, b) => a[0] - b[0]); const n = Math.min(NL, L.length), t = U.uTime.value; for (let i = 0; i < n; i++) { const l = L[i], f = l[0] < -49 ? 1 : .9 + .1 * Math.sin(t * 9 + l[1] * 7) * Math.sin(t * 5.3 + l[3]); U.uL.value[i].set(l[1], l[2], l[3], l[4]); U.uLC.value[i].set(l[5][0], l[5][1], l[5][2]).multiplyScalar(2.1 * f); } U.uLN.value = n;
  }
  dispose() { this.worker.terminate(); for (const [k, c] of [...this.chunks]) this.drop(k, c); this.scene.remove(this.group); for (const m of this.inst.values()) m.dispose(); this.slice?.geometry.dispose(); this.hTex?.dispose(); this.mat.dispose(); }
}
