// Kutu çarpışması: bloklar, ağaç gövdeleri, su, merdiven ve 2D şerit.
import { PROPS, REALM } from '../world/gen.js';
import { isSolid, B } from '../world/blocks.js';
import { damp } from '../core/util.js';
const E = 1e-3;
export function blocked(w, x, y, z, r, h) { const x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y + E), y1 = Math.floor(y + h), z0 = Math.floor(z - r), z1 = Math.floor(z + r); for (let a = x0; a <= x1; a++) for (let c = z0; c <= z1; c++) for (let b = y0; b <= y1; b++) if (isSolid[w.get(a, b, c)]) return true; return false; }
// b: {x,y,z,vx,vy,vz,r,h, ground, side, lane, step}
export function move(w, b, dt, o = {}) {
  if (!w.has(b.x, b.z)) { b.vy = 0; return; } const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy), Math.abs(b.vz)) * dt / .4)), t = dt / n; b.hitX = b.hitZ = b.hitY = false; const was = b.ground;
  for (let i = 0; i < n; i++) {
    for (const [ax, v] of [['x', b.vx], ['z', b.side ? 0 : b.vz]]) { if (!v) continue; const p = b[ax] + v * t, nx = ax === 'x' ? p : b.x, nz = ax === 'z' ? p : b.z;
      if (!blocked(w, nx, b.y, nz, b.r, b.h)) b[ax] = p; else if (o.step !== 0 && (b.ground || was || o.airStep) && b.vy <= .01 && !blocked(w, b.x, b.y + 1.02, b.z, b.r, b.h) && !blocked(w, nx, b.y + 1.02, nz, b.r, b.h)) { b.stepY = (b.stepY || 0) - 1; const fy = Math.floor(b.y + E) + 1; b.stepY = b.y - fy; b.y = fy; b[ax] = p; } else { b[ax === 'x' ? 'hitX' : 'hitZ'] = true; if (ax === 'x') b.vx = 0; else b.vz = 0; } }
    const ny = b.y + b.vy * t; if (!blocked(w, b.x, ny, b.z, b.r, b.h)) { b.y = ny; b.ground = false; } else { if (b.vy <= 0) { b.y = Math.floor(ny + E) + 1; if (blocked(w, b.x, b.y, b.z, b.r, b.h)) b.y = Math.ceil(b.y); b.ground = true; b.land = b.land || b.vy; } else b.hitY = true; b.vy = 0; }
  }
  if (!b.ground && b.vy <= 0 && b.vy > -1 && blocked(w, b.x, b.y - .06, b.z, b.r, b.h)) { b.ground = true; b.y = Math.floor(b.y - .06 + E) + 1; b.vy = 0; }
  if (!b.side && o.props !== 0) for (const p of w.near(b.x, b.z, 2.2)) { const R = PROPS[p.k].rad * p.s; if (!R || b.y > p.y + 2.4 || b.y + b.h < p.y) continue; const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz), m = R + b.r; if (d < m && d > .001) { const k = m - d, nx = b.x + dx / d * k, nz = b.z + dz / d * k; if (!blocked(w, nx, b.y, nz, b.r, b.h)) { b.x = nx; b.z = nz; } } }
  if (b.side) { const z = b.lane + .5; if (Math.abs(b.z - z) > .001) { const p = damp(b.z, z, 16, dt); if (!blocked(w, b.x, b.y, p, b.r * .6, b.h)) b.z = Math.abs(p - z) < .01 ? z : p; } }
  if (b.stepY) { b.stepY = damp(b.stepY, 0, 14, dt); if (Math.abs(b.stepY) < .01) b.stepY = 0; } if (blocked(w, b.x, b.y, b.z, b.r * .5, .5) && (b.x < REALM || true)) { b.y += Math.min(1, dt * 9); b.vy = 0; b.ground = true; }
}
export const ladderAt = (w, x, y, z) => { for (const q of [0, .9]) if (w.get(Math.floor(x), Math.floor(y + q), Math.floor(z)) === B.ladder) return true; return false; };
// ışınla blok bul: {x,y,z,id,nx,ny,nz} yoksa null
export function ray(w, ox, oy, oz, dx, dy, dz, max, skip) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz); const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz), ix = Math.abs(1 / dx), iy = Math.abs(1 / dy), iz = Math.abs(1 / dz); let tx = (sx > 0 ? x + 1 - ox : ox - x) * ix, ty = (sy > 0 ? y + 1 - oy : oy - y) * iy, tz = (sz > 0 ? z + 1 - oz : oz - z) * iz, n = [0, 0, 0], t = 0; if (!sx) tx = Infinity; if (!sy) ty = Infinity; if (!sz) tz = Infinity;
  while (t < max) { const id = w.get(x, y, z); if (id && !(skip && skip(x, y, z, t))) return { x, y, z, id, nx: n[0], ny: n[1], nz: n[2], t }; if (tx < ty && tx < tz) { x += sx; t = tx; tx += ix; n = [-sx, 0, 0]; } else if (ty < tz) { y += sy; t = ty; ty += iy; n = [0, -sy, 0]; } else { z += sz; t = tz; tz += iz; n = [0, 0, -sz]; } } return null;
}
