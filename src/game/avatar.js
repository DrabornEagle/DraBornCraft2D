// Oyuncu görünüşü: gövde, eldeki eşya, hareket zamanlaması, isim levhası. Hem kendin hem arkadaşların için.
import * as THREE from 'three';
import { buildHero, animHero } from './hero.js';
import { heldMesh } from './itemModels.js';
import { ITEMS } from './items.js';
import { lerp, damp } from '../core/util.js';
export const ACT = { slash1: .32, slash2: .32, slam: .52, chop: .4, bow: .5, cast: .42, eat: .9, place: .24, fold: 1.15, wave: 2.4, cheer: 2.4, dance: 6 };
export class Avatar {
  constructor(scene, look, armor, name) { this.scene = scene; this.g = new THREE.Group(); scene.add(this.g); this.x = this.y = this.z = 0; this.yaw = 0; this.spd = this.vy = 0; this.st = {}; this.act = null; this.set(look, armor); if (name) this.plate(name); }
  set(look, armor) { if (this.R) this.R.dispose(); this.look = look; this.armor = armor; this.R = buildHero(look, armor); this.g.add(this.R.root); const h = this.held; this.held = undefined; this.hold(h); }
  hold(id) { if (id === this.held) return; this.held = id; if (this.hm) this.hm.removeFromParent(); this.hm = null; const it = id && ITEMS[id]; if (!it) return; const m = this.hm = heldMesh(id), g = new THREE.Group(); g.add(m); this.hm = g; const left = it.t === 'bow'; this.R.b[left ? 'handL' : 'handR'].add(g); if (/tool|weapon|staff/.test(it.t)) { g.rotation.x = Math.PI / 2 - .15; g.position.set(0, 0, .02); } else if (left) { g.rotation.set(Math.PI / 2, 0, 0); } else { g.position.set(0, -.08, .1); g.rotation.y = .5; } }
  play(n, dur) { this.act = { n, t: 0, dur: dur || ACT[n] || .4 }; }
  plate(name) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = 96; x.font = '700 46px "Sofia Sans Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 9; x.strokeStyle = 'rgba(5,14,14,.85)'; x.strokeText(name, 256, 50); x.fillStyle = '#eafff6'; x.fillText(name, 256, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(3.9, .73, 1); s.renderOrder = 40; this.g.add(s); }
  update(dt, side, lane, fold) {
    const a = this.act; if (a) { a.t += dt; if (a.t >= a.dur) this.act = null; } const st = this.st; st.spd = this.spd; st.vy = this.vy; st.act = this.act?.n; st.at = this.act ? this.act.t / this.act.dur : 0; st.hold = !!this.held;
    this.R.face(this.yaw, 16, dt); animHero(this.R, st, dt); const vz = side && Math.abs(this.z - lane - .5) < 7 ? lerp(this.z, lane + .5, fold) : this.z; this.g.position.set(this.x, this.y + (this.stepY || 0), vz);
    if (st.roll) { this.rr = (this.rr || 0) + dt * 14; this.R.root.rotation.order = 'YXZ'; this.R.root.rotation.x = this.rr; this.R.root.position.y = .55 - Math.cos(this.rr) * .55; } else if (this.rr) { this.rr = 0; this.R.root.rotation.x = 0; this.R.root.position.y = 0; }
    if (this.label) this.label.position.y = 2.25; this.g.visible = !this.hide;
  }
  // ağdan gelen duruma yumuşak geçiş
  net(s, dt) { const k = Math.min(1, dt * 11); if (Math.hypot(s.x - this.x, s.z - this.z) > 9) { this.x = s.x; this.y = s.y; this.z = s.z; } this.x += (s.x - this.x) * k; this.y += (s.y - this.y) * Math.min(1, dt * 14); this.z += (s.z - this.z) * k; this.yaw = s.yaw; this.spd = damp(this.spd, s.spd, 12, dt); this.vy = s.vy; }
  dispose() { this.R.dispose(); this.g.removeFromParent(); this.label?.material.map.dispose(); this.label?.material.dispose(); }
}
