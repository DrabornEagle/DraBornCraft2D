// Launcher arka planı oyunun kendisidir: gerçek dünyada boss boss gezer, her durakta dünya katlanır.
import * as THREE from 'three';
import { World } from '../world/world.js';
import { FX } from '../game/fx.js';
import { Boss, BOSSES } from '../game/boss.js';
import { Avatar } from '../game/avatar.js';
import { U } from '../world/material.js';
import { lerp, damp } from '../core/util.js';
const TOUR = ['gokyutan', 'kok', 'ayaz', 'sarmal', 'medusya', 'magmor'];
export class Attract {
  constructor(stage, tex, look) {
    this.stage = stage; this.tex = tex; this.look = look; this.fx = new FX(stage.scene, null); this.t = 0; this.i = -1; this.mode = 'tour'; this.others = new Map(); this.net = { online: false }; this.ui = {}; this.me = { x: 0, y: 0, z: 0, lane: 0, vx: 0, vz: 0, dead: true, id: 'x' }; this.isHost = true; this.shots = { fire() {} }; this.mobs = { make() {} }; this.sfx = () => {}; this.diff = 0; this.force = null; this.fade = 1; this.offx = 0; this.zoomT = 1;
  }
  get side() { return this.stage.foldT === 1; }
  everyone() { return [this.cam || this.me]; }
  flatZ(z) { return lerp(z, this.me.lane + .5, this.stage.fold); }
  hurt() {} hitMob() {} siteAt(x, z) { return this.world.sites.find(s => s.r && Math.hypot(s.x - x, s.z - z) < s.r + 1); }
  async start() { const S = this.stage; this.world = new World(S.scene, this.tex, { radius: Math.min(3, S.q.radius), grass: S.q.grass }); this.world.onmap = () => { S.wU.tH.value = this.world.hTex; }; await this.world.init(20262); if (this.world.hTex) S.wU.tH.value = this.world.hTex; this.av = new Avatar(S.scene, this.look, null); S.setFold(0); S.fold = 0; S.p = 1; this.next(); }
  site(k) { return this.world.sites.find(s => k === 'gokyutan' ? s.type === 'spawn' : s.boss === k); }
  next() { if (this.boss) { this.boss.finish(false, true); this.boss = null; } this.i = (this.i + 1) % TOUR.length; const k = TOUR[this.i], s = this.site(k), S = this.stage, z = k === 'gokyutan' ? 5 : 8; this.s = s; Object.assign(this.me, { x: s.x + 1, z: s.z + z, y: s.y + 1, lane: s.z + z }); this.want = k; this.st = 0; this.f = [0, 0]; S.first = true; if (this.mode === 'tour') { S.foldT = this.i % 2; S.fold = S.foldT; S.p = 1; } this.dur = 15; }
  setLook(l, armor) { if (this.av) { this.av.set(l, armor || null); } this.look = l; }
  setMode(m) { if (m === this.mode) return; this.mode = m; const S = this.stage; if (m === 'hero') { this.fade = 0; this.boss?.finish(false, true); this.boss = null; if (S.foldT !== 1 && !S.folding) S.setFold(1); this.av.play('wave'); } }
  pose(n) { this.av?.play(n); }
  update(dt) {
    const w = this.world, S = this.stage, m = this.me; if (!w || !this.s) return; this.t += dt; const near = w.has(m.x, m.z) && w.loaded; if (near && !this.ready) { this.ready = true; } if (near) { this.st += dt; m.y = w.top(m.x, m.z) + 1; }
    if (near && !this.boss && this.mode === 'tour' && this.st > .1) { const k = this.want, s = this.s; this.boss = new Boss(this, k, s.x + (k === 'gokyutan' ? -3 : .5), s.y + 1, s.z + (k === 'gokyutan' ? -5 : .5), 1); this.boss.think = () => { this.boss.shield = false; }; this.boss.intro = .4; if (this.boss.dv) { this.boss.ph = 2; } this.boss.lane = () => 0; this.cam = { x: m.x + 3, y: m.y, z: m.z + 6, dead: false, id: 'c' }; }
    const hero = this.mode === 'hero'; if (!hero) { this.fade = near ? 0 : 1; if (this.st > this.dur - .5) this.fade = 1; if (this.st > this.dur) this.next(); if (this.st > 6.5 && !this.f[0]) { this.f[0] = 1; S.setFold(S.foldT ? 0 : 1); } } else if (near) this.fade = 0;
    const a = this.av; a.x = m.x; a.y = m.y; a.z = m.z; a.yaw = hero ? damp(a.yaw, this.spin || .25, 6, dt) : (this.side ? .9 : 2.6); a.st.hold = false; a.update(dt, this.side, m.lane, S.fold); if (!hero && near && Math.random() < dt * .12 && !a.act) a.play(['wave', 'cheer'][Math.random() * 2 | 0]);
    this.boss?.update(dt); w.update(m.x, m.z, dt); w.updateSlice(m.x, m.lane, S.fold); const ex = [{ x: m.x, y: m.y + 2, z: m.z + 1.2, r: 8, c: hero ? [.75, .68, .6] : [.35, .33, .3] }]; if (this.boss && !hero) this.boss.lights(ex); w.lights(m.x, m.y + 1, m.z, ex);
    S.zoom = damp(S.zoom, hero ? (this.close ? .16 : .25) : this.zoomT, S.first ? 99 : 3, dt); const k = S.vh * S.cam.aspect, b = this.boss; S.update(dt, { x: m.x + k * (hero ? this.offx : this.offx * .5) + (hero ? 0 : Math.sin(this.t * .1) * 1.5), y: m.y + (hero ? (this.close ? -.75 : -1.15) - (S.cam.aspect < 1 ? S.vh * .2 : 0) : 0), z: m.z, lane: m.lane, facing: 0, tod: hero ? .42 : [.72, .4, .5, .3, .8, .7][this.i], biome: w.gen.column(Math.floor(m.x), Math.floor(m.z)).b, realm: 0, boss: !hero && b ? { x: b.x, z: b.z, zoom: b.dv ? .95 : .4, up: b.dv ? 3 : 0 } : null, fade: this.fade }); U.uHero.value.set(m.x, m.y, m.z); this.fx.update(dt, S);
  }
  stop() { this.boss?.finish(false, true); this.boss = null; this.av?.dispose(); this.fx.dispose(); this.world?.dispose(); this.world = null; this.stage.zoom = 1; this.stage.first = true; }
}
export { BOSSES, THREE };
