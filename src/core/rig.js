// İskelet: her kemik kendi parçasını taşır, hepsi tek çizim çağrısında birleşir.
import * as THREE from 'three';
import { Sculpt, cloneMat, DEPTH } from './sculpt.js';
import { damp, angDiff } from './util.js';
const ID = new THREE.Matrix4();
export class Rig {
  constructor(seed = 1) { this.s = new Sculpt(seed); this.root = new THREE.Group(); this.bones = []; this.b = {}; this.rest = {}; this.scale = 1; }
  bone(name, parent, x, y, z, f) {
    const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); this.bones.push(b); this.b[name] = b; this.rest[name] = b.position.clone(); (parent ? this.b[parent] : this.root).add(b);
    this.s.b = this.bones.length - 1; f?.(this.s); return b;
  }
  build() {
    const g = this.s.geo(), n = this.s.bi.length, ix = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { ix[i * 4] = this.s.bi[i]; w[i * 4] = 255; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(ix, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true)); this.mat = cloneMat(); this.u = this.mat.userData.u;
    const m = this.mesh = new THREE.SkinnedMesh(g, this.mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = DEPTH(); this.root.add(m); this.root.updateMatrixWorld(true);
    m.bind(new THREE.Skeleton(this.bones, this.bones.map(() => ID.clone())), ID.clone()); this.s = null; return this;
  }
  // hedef duruşa yumuşak geçiş: P = { kemik: [rx, ry, rz, px?, py?, pz?] }
  pose(P, k, dt) {
    for (const n in this.b) { const b = this.b[n], t = P[n], r = b.rotation, q = this.rest[n]; const f = k >= 99 ? 1 : 1 - Math.exp(-k * dt); r.x += ((t?.[0] || 0) - r.x) * f; r.y += ((t?.[1] || 0) - r.y) * f; r.z += ((t?.[2] || 0) - r.z) * f; b.position.x += (q.x + (t?.[3] || 0) - b.position.x) * f; b.position.y += (q.y + (t?.[4] || 0) - b.position.y) * f; b.position.z += (q.z + (t?.[5] || 0) - b.position.z) * f; }
  }
  flash(r, g, b, a) { this.u.uFlash.value.set(r, g, b, a); }
  tick(dt) { const f = this.u.uFlash.value; if (f.w > 0) f.w = Math.max(0, f.w - dt * 5); }
  face(yaw, k, dt) { const r = this.root.rotation; r.y += angDiff(r.y, yaw) * (1 - Math.exp(-k * dt)); }
  dispose() { this.root.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.skeleton.dispose(); this.mat.dispose(); }
}
export { damp };
