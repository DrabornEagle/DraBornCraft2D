// Yontucu: bütün modeller (karakter, yaratık, boss, ağaç, eşya) burada koddan yontulur ve tek ağa birleşir.
import * as THREE from 'three';
import { patch, depthMat } from '../world/material.js';
import { rng, TAU } from './util.js';
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), SC = new THREE.Vector3(), C = new THREE.Color(), C2 = new THREE.Color(), NM = new THREE.Matrix3();

const hv = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const n3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), l = (p, q, t) => p + (q - p) * t; return l(l(l(hv(X, Y, Z), hv(X + 1, Y, Z), a), l(hv(X, Y + 1, Z), hv(X + 1, Y + 1, Z), a), b), l(l(hv(X, Y, Z + 1), hv(X + 1, Y, Z + 1), a), l(hv(X, Y + 1, Z + 1), hv(X + 1, Y + 1, Z + 1), a), b), c) - .5; };

export class Sculpt {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.m = []; this.u = []; this.w = []; this.i = []; this.bi = []; this.b = 0; this.r = rng(seed); this.stack = []; this.base = new THREE.Matrix4(); }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.stack.push(this.base.clone()); this.base.multiply(M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), SC.set(s, s, s))); return this; }
  pop() { this.base = this.stack.pop(); return this; }
  add(g, col, x = 0, y = 0, z = 0, o = {}) {
    const { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, em = 0, ro = .75, me = 0, c2, noise = 0, nf = 2.2, flat = 0, wind = 0, uv, sphN } = o;
    if (noise) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const l = V.length() || 1, d = 1 + n3(V.x * nf + 9, V.y * nf + 5, V.z * nf + 3) * noise * 2; p.setXYZ(i, V.x * d, V.y * d, V.z * d); } if (!flat) g.computeVertexNormals(); }
    if (flat) { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)).premultiply(this.base); NM.getNormalMatrix(m);
    const p = g.attributes.position, n = g.attributes.normal, off = this.p.length / 3; g.computeBoundingBox(); const y0 = g.boundingBox.min.y, yh = g.boundingBox.max.y - y0 || 1; C.set(col); C2.set(c2 ?? col); const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i); const t = (V.y - y0) / yh; V.applyMatrix4(m); this.p.push(V.x, V.y, V.z); if (sphN) V2.set(V.x - sphN[0], V.y - sphN[1], V.z - sphN[2]).normalize(); else V2.fromBufferAttribute(n, i).applyMatrix3(NM).normalize(); this.n.push(V2.x, V2.y, V2.z);
      const s = 1 - t; this.c.push(C.r * s + C2.r * t, C.g * s + C2.g * t, C.b * s + C2.b * t); this.m.push(em, ro, me); this.w.push(typeof wind === 'function' ? wind(t, V) : wind); this.bi.push(this.b);
      if (uv) this.u.push(uv[0] + u.getX(i) * uv[2], uv[1] + u.getY(i) * uv[2]); else this.u.push(.004, .004);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(off + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.i.push(off + i);
    if (sx * sy * sz < 0) { const a = this.i, k = g.index ? g.index.count : p.count; for (let i = a.length - k; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]; }
    return this;
  }
  sphere(r, col, x, y, z, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg || (r > .3 ? 14 : 8), o.seg2 || (r > .3 ? 10 : 6)), col, x, y, z, o); }
  ico(r, col, x, y, z, o = {}) { let g = new THREE.IcosahedronGeometry(r, o.d ?? 2); if (!o.flat) { g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = weld(g); g.computeVertexNormals(); } return this.add(g, col, x, y, z, o); }
  box(w, h, d, col, x, y, z, o = {}) { return this.add(rbox(w, h, d, o.b ?? Math.min(w, h, d) * .18), col, x, y, z, o); }
  cyl(r1, r2, h, col, x, y, z, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r2, h, o.seg || 12, o.hs || 1, o.openEnded), col, x, y, z, o); }
  cone(r, h, col, x, y, z, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.seg || 10, o.hs || 1), col, x, y, z, o); }
  caps(r, h, col, x, y, z, o = {}) { return this.add(new THREE.CapsuleGeometry(r, h, o.cs || 4, o.seg || 10), col, x, y, z, o); }
  torus(r, t, col, x, y, z, o = {}) { return this.add(new THREE.TorusGeometry(r, t, o.s2 || 8, o.seg || 28, o.arc || TAU), col, x, y, z, o); }
  lathe(pts, col, x, y, z, o = {}) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), o.seg || 20), col, x, y, z, o); }
  crystal(r, h, col, x, y, z, o = {}) { return this.lathe([[0, 0], [r * .72, 0], [r, h * .22], [r * .82, h * .68], [0, h]], col, x, y, z, { seg: o.seg || 6, flat: 1, em: .5, ro: .12, ...o }); }
  // konik, kıvrımlı boru: kök, dokunaç, boynuz, dal
  tube(pts, r0, r1, col, o = {}) {
    const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n = o.n || 10, k = o.seg || 7, g = new THREE.TubeGeometry(cv, n, 1, k), p = g.attributes.position;
    for (let i = 0; i <= n; i++) { const c = cv.getPointAt(i / n), t = i / n, r = (r0 + (r1 - r0) * t) * (o.prof ? o.prof(t) : 1); for (let j = 0; j <= k; j++) { const q = i * (k + 1) + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * r, c.y + (p.getY(q) - c.y) * r, c.z + (p.getZ(q) - c.z) * r); } }
    g.computeVertexNormals(); const base = this.c.length; this.add(g, col, 0, 0, 0, o); if (o.c2) { C.set(col); C2.set(o.c2); for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) { const q = base + (i * (k + 1) + j) * 3, t = i / n; if (this.c.length > q) { this.c[q] = C.r + (C2.r - C.r) * t; this.c[q + 1] = C.g + (C2.g - C.g) * t; this.c[q + 2] = C.b + (C2.b - C.b) * t; } } } return this;
  }
  card(w, h, uvi, col, x, y, z, o = {}) { const g = new THREE.PlaneGeometry(w, h, 1, o.hs || 1); if (o.up !== false) g.translate(0, h / 2, 0); return this.add(g, col, x, y, z, { ro: .8, ...o, uv: ATLAS[uvi] }); }
  // kabarık yaprak kümesi: küre normalli kartlar
  puff(x, y, z, r, n, size, uvi, c0, c1, o = {}) {
    for (let i = 0; i < n; i++) { const t = 1 - 2 * (i + .5) / n, a = i * 2.399963 + this.r() * .8, q = Math.sqrt(1 - t * t), k = r * (.72 + this.r() * .3), dx = Math.cos(a) * q, dy = t, dz = Math.sin(a) * q; const s = size * (.8 + this.r() * .45);
      E.set(-Math.asin(dy) + (this.r() - .5) * .9, Math.atan2(dx, dz) + (this.r() - .5) * .9, this.r() * TAU, 'YXZ'); Q.setFromEuler(E); const e = new THREE.Euler().setFromQuaternion(Q); C.set(c0).lerp(C2.set(c1), Math.min(1, Math.max(0, .5 + dy * .5 + (this.r() - .5) * .35)));
      this.card(s, s, uvi, C.getHex(), x + dx * k * (o.ex || 1), y + dy * k * (o.ey || .85), z + dz * k * (o.ex || 1), { up: false, rx: e.x, ry: e.y, rz: e.z, sphN: [x, y - r * .35, z], wind: o.wind ?? .5, em: o.em || 0 }); } return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aM', f(this.m, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('aWd', f(this.w, 1));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
  mesh(mat = entityMat()) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = DEPTH(); return m; }
}
function weld(g) { const p = g.attributes.position, map = new Map(), v = [], idx = []; for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; let j = map.get(k); if (j === undefined) { j = v.length / 3; map.set(k, j); v.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); o.setIndex(idx); o.computeVertexNormals(); return o; }
export function rbox(w, h, d, b) { // yuvarlatılmış kutu
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal; const hx = w / 2 - b, hy = h / 2 - b, hz = d / 2 - b;
  const sn = (v, l, i) => { const k = Math.round((v / l + .5) * 3); return k === 0 ? -l / 2 : k === 1 ? -i : k === 2 ? i : l / 2; };
  for (let i = 0; i < p.count; i++) { let x = sn(p.getX(i), w, hx), y = sn(p.getY(i), h, hy), z = sn(p.getZ(i), d, hz); const cx = Math.max(-hx, Math.min(hx, x)), cy = Math.max(-hy, Math.min(hy, y)), cz = Math.max(-hz, Math.min(hz, z)); V.set(x - cx, y - cy, z - cz); const l = V.length(); if (l > 1e-6) { V.multiplyScalar(1 / l); n.setXYZ(i, V.x, V.y, V.z); p.setXYZ(i, cx + V.x * b, cy + V.y * b, cz + V.z * b); } }
  return g;
}

// ---- yaprak atlası: 0 geniş yaprak, 1 iğne, 2 ot tutamı, 3 palmiye, 4 çiçek, 5 eğrelti, 6 kamış, 7 sis
export const ATLAS = [[.26, .01, .23], [.51, .01, .23], [.76, .01, .23], [.01, .26, .23], [.26, .26, .23], [.51, .26, .23], [.76, .26, .23], [.01, .51, .23]];
let atlasTex;
export function atlas() {
  if (atlasTex) return atlasTex; const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), r = rng(7), T = S / 4;
  x.fillStyle = '#fff'; x.fillRect(0, S - T, T, T);
  const cell = (i, f) => { const [u, v] = ATLAS[i]; x.save(); x.beginPath(); x.rect(u * S, S - (v + .23) * S, .23 * S, .23 * S); x.clip(); x.translate((u + .115) * S, S - (v + .115) * S); x.scale(.23 * S / 2, .23 * S / 2); f(); x.restore(); };
  const leaf = (px, py, a, l, w, s) => { x.save(); x.translate(px, py); x.rotate(a); const g = x.createLinearGradient(0, 0, 0, -l); g.addColorStop(0, `rgb(${s * .55},${s * .55},${s * .55})`); g.addColorStop(1, `rgb(${s},${s},${s})`); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(w, -l * .45, 0, -l); x.quadraticCurveTo(-w, -l * .45, 0, 0); x.fill(); x.strokeStyle = `rgba(255,255,255,.28)`; x.lineWidth = .012; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -l * .9); x.stroke(); x.restore(); };
  cell(0, () => { for (let i = 0; i < 64; i++) { const a = r() * TAU, d = Math.sqrt(r()) * .62; leaf(Math.cos(a) * d, Math.sin(a) * d, a + Math.PI / 2 + (r() - .5) * 1.4, .3 + r() * .14, .13 + r() * .06, 150 + r() * 105); } });
  cell(1, () => { for (let i = 0; i < 15; i++) { const a = -Math.PI / 2 + (i / 14 - .5) * 2.6, ex = Math.cos(a) * .95, ey = Math.sin(a) * .95 + .5; for (let k = 0; k < 22; k++) { const t = k / 22, px = ex * t, py = .5 + (ey - .5) * t; for (const s of [-1, 1]) { x.strokeStyle = `rgb(${120 + r() * 135 | 0},${120 + r() * 135 | 0},${130 + r() * 125 | 0})`; x.lineWidth = .028; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a + s * .8) * .17, py + Math.sin(a + s * .8) * .17); x.stroke(); } } } });
  const blades = (n, w, sp, h) => { for (let i = 0; i < n; i++) { const b = (r() - .5) * sp, t = b * 1.5 + (r() - .5) * .5, hh = h * (.55 + r() * .45), s = 135 + r() * 120, g = x.createLinearGradient(0, 1, 0, 1 - hh); g.addColorStop(0, `rgb(${s * .4},${s * .45},${s * .4})`); g.addColorStop(1, `rgb(${s},${s},${s})`); x.fillStyle = g; x.beginPath(); x.moveTo(b - w, 1); x.quadraticCurveTo(b + (t - b) * .2 - w * .5, 1 - hh * .6, t, 1 - hh); x.quadraticCurveTo(b + (t - b) * .2 + w, 1 - hh * .6, b + w, 1); x.fill(); } };
  cell(2, () => blades(26, .045, 1.2, 1.8)); cell(6, () => { blades(12, .03, 1, 1.95); for (let i = 0; i < 5; i++) { x.fillStyle = '#c98'; x.beginPath(); x.ellipse(-.6 + i * .3, -.55 + r() * .4, .045, .2, 0, 0, TAU); x.fill(); } });
  cell(3, () => { x.lineWidth = .05; x.strokeStyle = '#998'; x.beginPath(); x.moveTo(0, 1); x.lineTo(0, -.95); x.stroke(); for (let i = 0; i < 26; i++) { const t = i / 26, y = .85 - t * 1.75, l = Math.sin(Math.min(1, t * 1.15 + .12) * Math.PI) * .8 + .12; for (const s of [-1, 1]) leaf(0, y, s * (1.15 - t * .5), l, .055, 160 + r() * 90); } });
  cell(4, () => { for (let f = 0; f < 5; f++) { const px = (f - 2) * .36, py = -.45 + r() * .7; x.strokeStyle = '#4d7a3a'; x.lineWidth = .035; x.beginPath(); x.moveTo(px * .5, 1); x.quadraticCurveTo(px * .6, .3, px, py); x.stroke(); for (let k = 0; k < 7; k++) { x.save(); x.translate(px, py); x.rotate(k / 7 * TAU); x.fillStyle = k % 2 ? '#fff' : '#e2e2e2'; x.beginPath(); x.ellipse(0, -.13, .075, .14, 0, 0, TAU); x.fill(); x.restore(); } x.fillStyle = '#ffd75e'; x.beginPath(); x.arc(px, py, .06, 0, TAU); x.fill(); } });
  cell(5, () => { for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i / 6 - .5) * 2.4; for (let k = 2; k < 15; k++) { const t = k / 15, px = Math.cos(a) * t * 1.05, py = .95 + Math.sin(a) * t * 1.5 + t * t * .3; for (const s of [-1, 1]) leaf(px, py, a + Math.PI / 2 + s * 1.1, .26 * (1 - t * .6), .07, 130 + r() * 125); } } });
  cell(7, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); });
  // saydam alanlara yakın rengi yay: mip'lerde koyu kenar olmasın
  const im = x.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) d[i] = d[i + 1] = d[i + 2] = 170; x.putImageData(im, 0, 0);
  atlasTex = new THREE.CanvasTexture(c); atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = 4; atlasTex.premultiplyAlpha = false; return atlasTex;
}
const WIND = `if(aWd > 0.){ vec3 bw = dW.xyz; float ph = bw.x*.55 + bw.z*.4; float g = sin(uTime*1.7+ph)*.5 + sin(uTime*3.9+ph*2.3+aWd*3.)*.22; dW.x += g*aWd*.16*uWind; dW.z += cos(uTime*1.3+ph)*aWd*.08*uWind; float hd = length(bw.xz-uHero.xz); if(hd < 1.1 && bw.y < uHero.y + 1.2 && bw.y > uHero.y - .3){ vec2 pd = normalize(bw.xz-uHero.xz+.001); dW.xz += pd*(1.1-hd)*.5*aWd; } }`;
let E0; const mats = {};
export function entityMat(key = '') {
  if (!key && E0) return E0; if (key && mats[key]) return mats[key];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas(), alphaTest: .42, side: THREE.DoubleSide }); const u = { uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uGlow: { value: 1 }, uSkyV: { value: 1 }, uDis: { value: 0 } }; m.userData.u = u; m.alphaToCoverage = false;
  patch(m, { key: 'ent', vpars: 'attribute vec3 aM; attribute float aWd; uniform float uWind; varying vec3 vM; varying float vFol;', vert: 'vM = aM; vFol = aWd;', vworld: WIND,
    fpars: 'varying vec3 vM; varying float vFol; uniform vec4 uFlash; uniform float uGlow, uSkyV, uDis;',
    map: 'if(uDis > 0. && dbcH(floor(vW.xy*9.)+floor(vW.z*9.)) < uDis) discard;', rough: 'roughnessFactor = vM.y;', normal: 'if(vFol > 0.) normal = normalize(vNormal);',
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vM.x * 1.55 * uGlow; totalEmissiveRadiance += uFlash.rgb * uFlash.a;',
    sky: 'sk = uSkyV;', after: `if(vFol > 0.){ reflectedLight.directDiffuse += diffuseColor.rgb * .10 * sk * uAmb; } float rm = pow(1. - max(0., dot(normalize(vViewPosition), normal)), 3.); reflectedLight.indirectDiffuse += diffuseColor.rgb * rm * uSkyC * .55 * step(vFol, 0.);`,
    hook: s => { s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vM.z;'); } });
  m.customProgramCacheKey = () => 'dbcent'; if (key) mats[key] = m; else E0 = m; return m;
}
export const cloneMat = () => { const m = entityMat('tmp' + (cloneMat.n = (cloneMat.n || 0) + 1)); delete mats['tmp' + cloneMat.n]; return m; };
let D0; export const DEPTH = () => D0 || (D0 = depthMat({ key: 'ent', map: atlas(), vpars: 'attribute float aWd; uniform vec3 uHero;', vworld: WIND }));
export const group = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };
