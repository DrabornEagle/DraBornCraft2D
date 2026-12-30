// Oyun ağı: çevrimdışıyken boş işler yapar, çevrimiçiyken dünya odasına WebSocket ile bağlanır.
import { API } from '../core/env.js';
import { api } from './api.js';
export class Offline { constructor() { this.online = false; this.isHost = true; this.id = 'me'; } send() {} relay() {} tick() {} bind() {} close() {} worldTime() { return 0; } }
const FL = ['air', 'swim', 'climb', 'roll', 'dead', 'glide'];
export class Online {
  constructor(id, name, look, lvl) { this.online = true; this.lvl = lvl; this.wid = id; this.name = name; this.look = look; this.isHost = false; this.q = []; this.pt = 0; this.an = 0; this.tries = 0; }
  connect() { // dünya verisini döndürür
    return new Promise((ok, no) => {
      const ws = this.ws = new WebSocket(API.replace(/^http/, 'ws') + '/ws/' + this.wid); let done = false; const to = setTimeout(() => { if (!done) { done = true; ws.close(); no(new Error('Dünyaya bağlanılamadı. Tekrar dene.')); } }, 15000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'auth', token: api.token, look: this.look, lvl: this.g?.me.lvl || this.lvl || 1 }));
      ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'init') { done = true; clearTimeout(to); this.tries = 0; this.id = m.id; this.isHost = m.host === m.id; this.t0 = performance.now(); this.wt = m.time; ok(m); if (this.g) this.resync(m); return; } if (m.t === 'err') { done = true; clearTimeout(to); this.dead = true; const er = new Error(m.m || 'Bağlantı reddedildi.'); er.code = m.e; no(er); return; } if (this.g) this.on(m); else this.q.push(m); };
      ws.onclose = () => { if (!done) { done = true; clearTimeout(to); no(new Error('Dünyaya bağlanılamadı. Tekrar dene.')); return; } if (!this.dead && this.g) this.lost(); };
    });
  }
  worldTime() { return this.wt + (performance.now() - this.t0) / 1000; }
  bind(g) { this.g = g; for (const p of this.init.players) if (p.id !== this.id) g.addOther(p.id, p.name, p.look); for (const m of this.q) this.on(m); this.q = []; }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  relay(ev) { this.send({ t: 'x', ev }); }
  tick(dt, g) {
    this.pt += dt; const m = g.me, a = g.av; if (a.act !== this.la) { this.la = a.act; if (a.act) this.an++; } if (this.pt < .115) return; this.pt = 0; let f = 0; FL.forEach((k, i) => { if (a.st[k]) f |= 1 << i; });
    const s = [+m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2), +a.yaw.toFixed(2), +a.spd.toFixed(1), +m.vy.toFixed(1), f, Math.round(m.hp), g.held()?.id || 0, g.char.armor?.id || 0, a.act?.n || 0, this.an, m.side ? 1 : 0, m.lane, m.lvl], k = s.join(); this.idle = (this.idle || 0) + .115; if (k === this.lk && this.idle < 2) return; this.lk = k; this.idle = 0; this.send({ t: 'p', s });
  }
  on(m) {
    const g = this.g; switch (m.t) {
      case 'p': { const o = g.others.get(m.i); if (!o) return; const s = o.s, d = m.s; [s.x, s.y, s.z, s.yaw, s.spd, s.vy, s.f, s.hp] = d; s.held = d[8]; s.arm = d[9]; s.act = d[10]; s.an = d[11]; s.sd = d[12]; s.lane = d[13]; s.lvl = d[14]; break; }
      case 'x': g.on(m.ev, false, m.i); break; case 'e': g.world.set(m.l); for (const [x, y, z, v] of m.l) g.note(x, y, z, v); break; case 'pr': if (m.u === null) g.world.restoreProp(m.k); else g.propGone(m.k, m.u, false); break; case 'm': if (!this.isHost) g.mobs.recv(m.l); break; case 'ch': if (m.v) g.chests.set(m.k, m.v); else g.chests.delete(m.k); g.ui.chestSync?.(m.k); break;
      case 'join': g.addOther(m.p.id, m.p.name, m.p.look); g.ui.toast?.(`${m.p.name} dünyaya katıldı.`, 'gold'); break; case 'left': { const o = g.others.get(m.id); if (o) g.ui.toast?.(`${o.name} ayrıldı.`, 'info'); g.delOther(m.id); break; } case 'host': { const was = this.isHost; this.isHost = m.id === this.id; if (this.isHost && !was) g.ui.toast?.('Dünyanın yürütücüsü artık sensin.', 'info'); break; }
      case 'time': this.t0 = performance.now(); this.wt = m.v; if (m.morning) { g.ui.toast?.('Günaydın. Herkes uyudu, sabah oldu.', 'gold'); g.me.hp = g.maxhp(); } break; case 'say': g.ui.say?.(m.n, m.m, m.i === this.id); break; case 'bd': g.bossDone[m.k] = m.n; break;
    }
  }
  async lost() { const g = this.g; if (this.closing) return; this.isHost = this.isHost && !g.others.size; g.ui.toast?.('Bağlantı koptu. Yeniden bağlanılıyor…', 'warn'); for (let i = 0; i < 8 && !this.closing; i++) { await new Promise(r => setTimeout(r, Math.min(8000, 800 * 2 ** i))); if (this.closing) return; try { this.dead = false; await this.connect(); g.ui.toast?.('Bağlantı geri geldi.', 'gold'); return; } catch (e) { if (this.dead) break; } } if (!this.closing) g.ui.kick?.('Dünyayla bağlantı kurulamadı. İlerlemen kayıtlı.'); }
  resync(m) { const g = this.g; this.init = m; const ids = new Set(m.players.map(p => p.id)); for (const id of [...g.others.keys()]) if (!ids.has(id) || id === this.id) g.delOther(id); for (const p of m.players) if (p.id !== this.id) g.addOther(p.id, p.name, p.look); const L = []; for (const [x, y, z, v] of m.edits) if (g.world.get(x, y, z) !== v) L.push([x, y, z, v]); if (L.length) { g.world.set(L); for (const e of L) g.note(...e); } for (const [k, u] of m.removed) if (!g.world.removed.has(k)) g.propGone(k, u, false); g.me.id = this.id; }
  close() { this.closing = true; this.dead = true; try { this.ws?.close(1000); } catch { /* kapandı */ } }
}
