// Yaratık sistemi: oda sahibi benzetir, herkes çizer. Hasarı kurban kendi ekranında hesaplar.
import { MOBS, buildMob, animMob } from './creatures.js';
import { move } from './physics.js';
import { BIOMES, REALM, realmOf } from '../world/gen.js';
import { clamp, damp, lerp, angDiff } from '../core/util.js';
const KS = Object.keys(MOBS); let UID = 1;
export class Mobs {
  constructor(g) { this.g = g; this.m = new Map(); this.tick = 0; this.spawnT = 2; }
  make(k, x, y, z, id = UID++ + '') { const d = MOBS[k], g = this.g, R = buildMob(k, g.me.look); const m = { id, k, d, x, y, z, vx: 0, vy: 0, vz: 0, r: d.r, h: d.h, hp: d.hp, yaw: Math.random() * 6, R, st: 'idle', t: Math.random() * 3, act: null, cd: 1 + Math.random(), vis: 0, tx: x, ty: y, tz: z, tyaw: 0 }; g.stage.scene.add(R.root); R.u.uDis.value = 1; this.m.set(id, m); return m; }
  kill(m) { m.R.dispose(); this.m.delete(m.id); }
  clear() { for (const m of [...this.m.values()]) this.kill(m); }
  count(x, z, r) { let n = 0; for (const m of this.m.values()) if (Math.hypot(m.x - x, m.z - z) < r) n++; return n; }
  // --- doğma: yalnız oda sahibinde
  spawn(dt) {
    this.spawnT -= dt; if (this.spawnT > 0) return; this.spawnT = 1.1; const g = this.g, w = g.world; if (g.boss) return;
    for (const p of g.everyone()) {
      if (p.dead || this.count(p.x, p.z, 40) >= (g.night ? 10 : 7) || !w.has(p.x, p.z)) continue; const under = w.covered(p.x, p.y, p.z) && p.x < REALM, a = Math.random() * 6.28, q = 15 + Math.random() * 11; let x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q, y; if (under || realmOf(p.x) === 1) { x = p.x + (Math.random() < .5 ? -1 : 1) * (11 + Math.random() * 9); z = Math.floor(p.z) + .5; } if (!w.has(x, z)) continue; let pool = [];
      if (under) { y = null; for (let o = 0; o < 9; o++) for (const s of [1, -1]) { const Y = Math.floor(p.y) + o * s; if (y === null && w.solid(x, Y - 1, z) && !w.solid(x, Y, z) && !w.solid(x, Y + 1, z)) y = Y; } if (y === null || y > w.top(x, z)) continue; for (const k of KS) if (MOBS[k].cave) pool.push([k, MOBS[k].cave]); }
      else { y = w.top(x, z) + 1; if (y < 2 || w.water(x, y, z)) continue; const b = w.gen.column(x, z).b; if (g.world.sites.some(s => s.type === 'spawn' && Math.hypot(s.x - x, s.z - z) < 20 || s.type === 'arena' && Math.hypot(s.x - x, s.z - z) < s.r + 2)) continue; for (const k of KS) { const d = MOBS[k]; if (!d.b.includes(b)) continue; let q = d.w; if (d.night) q = g.night ? d.night : 0; else if (g.night && !d.ag) q *= .4; if (q) pool.push([k, q]); } if (g.storm && Math.random() < .5) pool = [['yansi', 2], ['goz', 2]]; }
      let s = 0; for (const e of pool) s += e[1]; let r = Math.random() * s; for (const [k, v] of pool) { r -= v; if (r <= 0) { this.make(k, x, y + (MOBS[k].fly || 0), z); break; } }
    }
  }
  // --- zekâ: yalnız oda sahibinde
  think(m, dt) {
    const g = this.g, w = g.world, d = m.d; m.t -= dt; m.cd -= dt; if (m.slow > 0) m.slow -= dt; if (m.burn > 0) { m.burn -= dt; m.bt = (m.bt || 0) - dt; if (m.bt <= 0) { m.bt = .5; this.damage(m, 3, { fx: 'burnTick' }); if (m.dead) return; } }
    let p = null, best = 1e9; for (const q of g.everyone()) { if (q.dead) continue; const e = Math.hypot(q.x - m.x, (q.z - m.z) * (q.side ? .3 : 1), (q.y - m.y) * .7); if (e < best) { best = e; p = q; } } if (!p || best > 46) { this.g.relay({ e: 'mgone', id: m.id }); this.kill(m); return; }
    let wx = 0, wz = 0, sp = d.v * (m.slow > 0 ? .45 : 1); const dx = p.x - m.x, dz = p.side ? (p.lane + .5 - m.z) : p.z - m.z, hd = Math.hypot(dx, dz) || 1, hostile = d.ag && (d.ag > 0) && !g.peace, see = hostile && best < d.ag * (g.night ? 1.25 : 1) * (m.ang > 0 ? 2 : 1); if (m.ang > 0) m.ang -= dt;
    if (m.act) { m.at += dt / m.adur; if (m.at >= 1) { m.act = null; m.cd = d.shot ? 1.8 + Math.random() : .7 + Math.random() * .5; } else if (d.dive && m.at > .2 && m.at < .8) { wx = m.dvx; wz = m.dvz; sp = 13; } else if (m.act === 'hit' && m.at < .42 && !d.slow) { wx = dx / hd * .3; wz = dz / hd * .3; } if (m.act === 'shot' && !m.fired && m.at > .5) { m.fired = 1; g.foeShot(m, p); } if (!m.act || !d.dive) m.tyaw = Math.atan2(dx, dz); }
    else if (m.flee > 0) { m.flee -= dt; wx = -dx / hd; wz = -dz / hd; sp *= 1.25; } else if (see) {
      m.tyaw = Math.atan2(dx, dz); const rng = d.shot ? 7 : d.dive ? 6 : d.r + 1.05, dy = Math.abs(p.y - m.y); const flat = Math.hypot(dx, dz * (p.side ? .3 : 1)); if (flat < rng && dy < (d.fly || d.shot ? 6 : 2)) { if (m.cd <= 0) { m.act = d.shot ? 'shot' : 'hit'; m.at = 0; m.fired = 0; m.seq = (m.seq || 0) + 1; m.adur = d.slow ? 1.15 : d.dive ? 1 : .72; m.dvx = dx / hd; m.dvz = dz / hd; } else if (d.shot && flat < 3.5) { wx = -dx / hd; wz = -dz / hd; } } else { wx = dx / hd; wz = dz / hd; } if (d.a === 'hop' && m.ground && m.cd < .5) { m.vy = 7; } }
    else { if (m.t <= 0) { m.t = 1.5 + Math.random() * 4; m.st = Math.random() < .5 ? 'idle' : 'walk'; m.wa = Math.random() * 6.28; } if (m.st === 'walk') { wx = Math.sin(m.wa) * .38; wz = Math.cos(m.wa) * .38; const nx = m.x + wx * 3, nz = m.z + wz * 3, ny = w.has(nx, nz) ? w.top(nx, nz) + 1 : -9; if (!d.fly && (Math.abs(ny - m.y) > 2.2 || w.water(nx, ny, nz))) { m.wa += 2; wx = wz = 0; } } m.graze = m.st === 'idle' && !hostile; if (d.a === 'hop' && m.ground && (wx || wz) && Math.random() < dt * 4) m.vy = 5; }
    m.vx = damp(m.vx, wx * sp + (m.kx || 0), 9, dt); m.vz = damp(m.vz, wz * sp + (m.kz || 0), 9, dt); m.kx = damp(m.kx || 0, 0, 7, dt); m.kz = damp(m.kz || 0, 0, 7, dt); if (Math.hypot(wx, wz) > .05 && !(m.act && !d.dive)) m.tyaw = Math.atan2(wx, wz);
    if (d.fly) { const gy = Math.max(w.groundBelow(m.x, m.y + 1, m.z), p.y - 6), ty = gy + d.fly + (d.dive && m.act && m.at > .15 && m.at < .7 ? -d.fly + .6 : 0); m.vy = damp(m.vy, clamp((ty - m.y) * 3, -9, 6), 8, dt); } else { m.vy = Math.max(-22, m.vy - 26 * dt); if (w.water(m.x, m.y + .4, m.z)) m.vy = Math.max(m.vy, 2.2); }
    move(w, m, dt, { props: d.fly ? 0 : 1 }); if ((m.hitX || m.hitZ) && m.ground && (wx || wz) && !d.fly) m.vy = 9.2; if (m.y < -6) { this.g.relay({ e: 'mgone', id: m.id }); this.kill(m); }
  }
  update(dt) {
    const g = this.g, me = g.me, host = g.isHost; if (host) this.spawn(dt);
    for (const m of [...this.m.values()]) {
      const px = m.x, pz = m.z; if (m.dead) { m.dt += dt; m.R.u.uDis.value = clamp(m.dt * 1.7); m.R.root.scale.setScalar((m.d.sc || 1) * (1 - m.dt * .25)); m.R.root.position.y += dt * .5; if (m.dt > .65) this.kill(m); continue; }
      if (host) { this.think(m, dt); if (!this.m.has(m.id)) continue; } else { const k = Math.min(1, dt * 10); m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k; m.z += (m.tz - m.z) * k; if (m.act) { m.at += dt / (m.adur || .72); if (m.at >= 1) m.act = null; } m.old = (m.old || 0) + dt; if (m.old > 4) { this.kill(m); continue; } }
      const spd = damp(m.spd || 0, Math.hypot(m.x - px, m.z - pz) / Math.max(dt, .001), 10, dt); m.spd = spd; m.vis = Math.min(1, m.vis + dt * 1.6); m.R.u.uDis.value = 1 - m.vis; if (m.R.u.uFlash.value.w <= 0 && (m.slow > 0 || m.burn > 0)) m.R.flash(m.burn > 0 ? 1 : .1, m.burn > 0 ? .3 : .5, m.burn > 0 ? .05 : .9, .16);
      m.R.face(m.tyaw, 10, dt); animMob(m.R, { spd, act: m.act, at: m.at, vy: m.vy, air: !m.ground && !m.d.fly, graze: m.graze }, dt); const flat = g.flatZ(m.z); m.R.root.position.set(m.x, m.y + (m.stepY || 0), flat);
      // yakın dövüş hasarı: herkes kendisi için bakar
      if (m.act === 'hit' && m.at > .42 && m.hs !== m.seq) { m.hs = m.seq; const e = Math.hypot(me.x - m.x, (me.z - m.z) * (me.side ? .15 : 1)); if (e < m.d.r + 1.5 && Math.abs(me.y - m.y) < 2.2 + (m.d.fly || 0)) g.hurt(m.d.d * g.diff, { x: m.x, z: m.z, kb: m.d.slow ? 11 : 6, fx: m.d.burn ? 'fire' : null, src: m.d.n }); if (m.d.slow) { g.fx.ring(m.x, m.y, flat, .4, 3.4, .4, '#9be8ff', .6); g.sfx('slam', e); g.stage.shake = Math.max(g.stage.shake, .7 - e * .05); } }
    }
    if (host && g.net.online && (this.tick += dt) > .12) { this.tick = 0; const L = []; for (const m of this.m.values()) if (!m.dead) L.push([m.id, KS.indexOf(m.k), +m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2), +m.tyaw.toFixed(2), Math.ceil(m.hp), m.act ? m.act[0] : 0, +(m.at || 0).toFixed(2), m.seq || 0]); g.net.send({ t: 'm', l: L }); }
  }
  recv(L) { const seen = new Set(); for (const [id, k, x, y, z, yaw, hp, act, at, seq] of L) { seen.add(id); let m = this.m.get(id); if (m?.dead) continue; if (!m) m = this.make(KS[k], x, y, z, id); m.tx = x; m.ty = y; m.tz = z; m.tyaw = yaw; m.hp = hp; m.old = 0; if (act && m.seq !== seq) { m.act = act === 's' ? 'shot' : 'hit'; m.at = at; m.seq = seq; m.adur = m.d.slow ? 1.15 : m.d.dive ? 1 : .72; } } for (const m of [...this.m.values()]) if (!seen.has(m.id) && !m.dead && m.old > .8) this.kill(m); }
  // oyuncunun vuruşu: oda sahibine gider
  strike(m, dmg, o = {}) { const g = this.g; m.R.flash(1, 1, 1, .75); g.fx.burst(m.x, m.y + m.h * .6, g.flatZ(m.z), 7, o.fx === 'fire' ? '#ff8a3a' : o.fx === 'frost' ? '#9be8ff' : '#fff0c8', { type: 2, s: 4, size: .22, life: .35, g: 0 }); g.fx.text(m.x, m.y + m.h + .2, g.flatZ(m.z), Math.round(dmg), o.crit ? 'crit' : ''); g.sfx(o.crit ? 'crit' : 'hit'); m.mine = 1; if (g.isHost) this.damage(m, dmg, o); else { m.hp -= dmg; g.net.relay({ e: 'hit', id: m.id, d: +dmg.toFixed(1), kx: o.kx || 0, kz: o.kz || 0, fx: o.fx || 0 }); } }
  damage(m, dmg, o = {}) { if (m.dead) return; m.hp -= dmg; if (o.kx || o.kz) { const k = m.d.slow ? .25 : 1; m.kx = o.kx * k; m.kz = o.kz * k; if (m.ground && !m.d.slow) m.vy = 3.4; } if (o.fx === 'fire') m.burn = 3; if (o.fx === 'frost') m.slow = 3; if (!m.d.ag) m.flee = 5; else m.ang = 8; if (m.hp <= 0) this.g.emit({ e: 'mdie', id: m.id }); }
  die(id) { const m = this.m.get(id), g = this.g; if (!m || m.dead) return; m.dead = 1; m.dt = 0; m.act = null; const z = g.flatZ(m.z); g.fx.burst(m.x, m.y + m.h * .5, z, 22, '#eafff6', { type: 3, s: 2, size: .5, life: .7, g: 1 }); g.fx.burst(m.x, m.y + m.h * .5, z, 14, m.k === 'golge' || m.k === 'yansi' || m.k === 'goz' ? '#4fffd8' : '#ffb347', { type: 0, s: 3, size: .22, life: .8, g: 1 }); g.sfx('pop', Math.hypot(m.x - g.me.x, m.z - g.me.z)); if (Math.hypot(m.x - g.me.x, m.z - g.me.z) < 26) { for (const [id2, a, b] of m.d.drop) { const n = a + Math.floor(Math.random() * (b - a + 1)); if (n > 0) g.drop(id2, n, m.x, m.y + .5, z); } g.xp(m.d.xp); g.quest('kill', m.k, 1); } }
}
export { KS as MOB_KEYS, BIOMES, lerp, angDiff };
