// DraBornCraft2D sunucusu: hesaplar, arkadaşlar ve dünya odaları. Cloudflare Workers + SQLite Durable Objects.
import { DurableObject } from 'cloudflare:workers';
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join(''), rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const b64 = s => btoa(String.fromCharCode(...enc.encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s))), same = (a, b) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const derive = async (p, salt) => { const k = await crypto.subtle.importKey('raw', enc.encode(p), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, k, 256)); };
const keyOf = u => String(u || '').normalize('NFC').replace(/[İIı]/g, 'i').toLowerCase(), NAME = /^[A-Za-z0-9_ğüşıöçĞÜŞİÖÇ]{3,16}$/, AB = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const code = () => { const r = crypto.getRandomValues(new Uint8Array(16)); let s = ''; r.forEach((v, i) => { if (i && i % 4 === 0) s += '-'; s += AB[v % AB.length]; }); return s; };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' };
const json = (o, status = o?.e ? { auth: 401, wrong: 401, slow: 429, no_user: 404, gone: 404, taken: 409 }[o.e] || 400 : 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
const MAX_P = 6, MAX_W = 6, DAY = 1200;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), P = url.pathname; if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (P.startsWith('/ws/')) { const id = P.slice(4); if (!/^[a-z0-9]{8,24}$/.test(id)) return json({ e: 'gone' }); if (req.headers.get('upgrade') !== 'websocket') return json({ e: 'ws' }, 426); return env.WORLD.getByName(id).fetch(req); }
    if (P === '/api/ping' || P === '/') return json({ ok: 1, game: 'DraBornCraft2D' }); if (!P.startsWith('/api/')) return json({ e: 'none' }, 404);
    try {
      let b = {}; if (req.method === 'POST') { const t = await req.text(); if (t.length > 200000) return json({ e: 'big' }, 413); try { b = JSON.parse(t || '{}'); } catch { return json({ e: 'json' }); } } const acc = k => env.ACCOUNT.getByName(k); const ip = req.headers.get('cf-connecting-ip') || '0';
      if (P === '/api/register') { const u = String(b.u || '').trim(); if (!NAME.test(u)) return json({ e: 'bad_name' }); if (String(b.p || '').length < 6 || String(b.p).length > 200) return json({ e: 'bad_pass' }); if (!await env.GATE.getByName(ip).pass(10, 3600)) return json({ e: 'slow' }); return json(await acc(keyOf(u)).register(u, keyOf(u), String(b.p), b.char ? JSON.stringify(b.char) : null)); }
      if (P === '/api/login') return keyOf(b.u).length < 3 ? json({ e: 'wrong' }) : json(await acc(keyOf(b.u)).login(keyOf(b.u), String(b.p || '')));
      if (P === '/api/recover') { if (String(b.p || '').length < 6) return json({ e: 'bad_pass' }); return json(keyOf(b.u).length < 3 ? { e: 'wrong_code' } : await acc(keyOf(b.u)).recover(keyOf(b.u), String(b.code || ''), String(b.p))); }
      const h = (req.headers.get('authorization') || '').replace(/^Bearer /, '').split('.'); let k; try { k = unb64(h[0]); } catch { k = ''; } if (!k || k.length < 3 || !h[1]) return json({ e: 'auth' }); const A = acc(k), T = h[1];
      if (P === '/api/me') return json(await A.getMe(T)); if (P === '/api/char') return json(await A.setChar(T, JSON.stringify(b.char || null))); if (P === '/api/logout') return json(await A.logout(T)); if (P === '/api/friend') return json(await A.friend(T, String(b.op), String(b.u || ''))); if (P === '/api/world') return json(await A.world(T, b)); if (P === '/api/delete') return json(await A.remove(T, String(b.p || '')));
      return json({ e: 'none' }, 404);
    } catch (e) { console.error(e.stack || e); return json({ e: 'server' }, 500); }
  },
};

export class Gate extends DurableObject { // aynı ağdan art arda hesap açmayı yavaşlatır, hiçbir şey saklamaz
  pass(n, sec) { const t = Date.now(); this.l = (this.l || []).filter(x => t - x < sec * 1000); if (this.l.length >= n) return false; this.l.push(t); return true; }
}

export class Account extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.d = null; this.inv = []; this.bad = []; ctx.blockConcurrencyWhile(async () => { this.d = await ctx.storage.get('acc') || null; }); }
  save() { return this.ctx.storage.put('acc', this.d); }
  async tok() { const t = rnd(24), D = this.d; D.tok = [{ h: await sha(t), t: Date.now() }, ...(D.tok || [])].slice(0, 8); return `${b64(D.k)}.${t}`; }
  async ok(t) { if (!this.d) return false; const h = await sha(t); return this.d.tok?.some(x => same(x.h, h)); }
  async me() { const D = this.d, now = Date.now(); this.inv = this.inv.filter(i => now - i.t < 600000); const F = Object.values(D.fr || {}); return { u: D.u, char: JSON.parse(await this.ctx.storage.get('char') || 'null'), worlds: D.w || [], friends: F.filter(f => f.s === 'ok').map(f => ({ u: f.u, on: !!f.world || now - (f.ts || 0) < 300000, world: f.world || null, wname: f.wname || null, lvl: f.lvl || 1, ts: f.ts || 0 })), req: F.filter(f => f.s === 'in').map(f => f.u), out: F.filter(f => f.s === 'out').map(f => f.u), inv: this.inv.map(({ from, id, name }) => ({ from, id, name })) }; }
  async register(u, k, p, char) { if (this.d) return { e: 'taken' }; const salt = rnd(16), rc = code(); const D = { u, k, salt, pw: await derive(p, salt), fr: {}, w: [], at: Date.now(), tok: [] }; if (this.d) return { e: 'taken' }; this.d = D; D.rc = await sha(salt + rc); const token = await this.tok(); if (char && char.length < 90000) await this.ctx.storage.put('char', char); await this.save(); return { token, recovery: rc, me: await this.me() }; }
  slow() { const t = Date.now(); this.bad = this.bad.filter(x => t - x < 600000); return this.bad.length >= 10; }
  async login(k, p) { if (this.slow()) return { e: 'slow' }; if (!this.d || !same(await derive(p, this.d.salt), this.d.pw)) { this.bad.push(Date.now()); return { e: 'wrong' }; } const token = await this.tok(); await this.save(); return { token, me: await this.me() }; }
  async recover(k, c, p) { if (this.slow()) return { e: 'slow' }; const D = this.d; if (!D || !same(await sha(D.salt + c.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-')), D.rc)) { this.bad.push(Date.now()); return { e: 'wrong_code' }; } const rc = code(); D.salt = rnd(16); D.pw = await derive(p, D.salt); D.rc = await sha(D.salt + rc); D.tok = []; const token = await this.tok(); await this.save(); return { token, recovery: rc, me: await this.me() }; }
  async getMe(t) { if (!await this.ok(t)) return { e: 'auth' }; if (Date.now() - (this.pt || 0) > 200000) { this.pt = Date.now(); this.ctx.waitUntil(this.push()); } return { me: await this.me() }; }
  async setChar(t, c) { if (!await this.ok(t)) return { e: 'auth' }; if (c.length > 90000) return { e: 'big' }; await this.ctx.storage.put('char', c); return { ok: 1 }; }
  async logout(t) { if (!this.d) return { ok: 1 }; const h = await sha(t); this.d.tok = this.d.tok.filter(x => x.h !== h); await this.save(); return { ok: 1 }; }
  async remove(t, p) { if (!await this.ok(t)) return { e: 'auth' }; const D = this.d; if (this.slow()) return { e: 'slow' }; if (!same(await derive(p, D.salt), D.pw)) { this.bad.push(Date.now()); return { e: 'wrong' }; } for (const k in D.fr) await this.env.ACCOUNT.getByName(k).funlink(D.k); for (const w of D.w) await this.env.WORLD.getByName(w.id).destroy(D.k); this.d = null; await this.ctx.storage.deleteAll(); return { ok: 1 }; }
  // --- arkadaşlar: iki hesap da kendi listesini tutar
  async friend(t, op, u) {
    if (!await this.ok(t)) return { e: 'auth' }; const D = this.d; D.fr ||= {}; if (op === 'invite') { const [n, id, ...w] = u.split('|'), f = D.fr[keyOf(n)]; if (f?.s === 'ok') await this.env.ACCOUNT.getByName(keyOf(n)).invited(D.k, D.u, id, w.join('|').slice(0, 40)); return { me: await this.me() }; }
    const k = keyOf(u); if (k === D.k) return { e: 'self' }; if (k.length < 3) return { e: 'no_user' }; const B = this.env.ACCOUNT.getByName(k); if (op === 'add') { if (D.fr[k]?.s === 'ok') return { me: await this.me() }; if (Object.keys(D.fr).length >= 100) return { e: 'full' }; const r = await B.freq(D.k, D.u); if (r.e) return r; D.fr[k] = { ...r, u: r.u }; } else if (op === 'accept') { if (D.fr[k]?.s !== 'in') return { me: await this.me() }; const r = await B.facc(D.k, D.u); if (r.e) { delete D.fr[k]; await this.save(); return r; } D.fr[k] = r; this.pt = 0; } else if (op === 'remove') { delete D.fr[k]; await B.funlink(D.k); } await this.save(); if (op !== 'remove') await this.push(k); return { me: await this.me() };
  }
  st() { const p = this.d.pres || {}; return { u: this.d.u, s: 'ok', world: p.world || null, wname: p.wname || null, lvl: p.lvl || 1, ts: p.ts || Date.now() }; }
  async freq(k, u) { const D = this.d; if (!D) return { e: 'no_user' }; const f = D.fr[k]; if (f?.s === 'out' || f?.s === 'ok') { D.fr[k] = { ...f, u, s: 'ok' }; await this.save(); this.tell({ t: 'fr', m: `${u} arkadaşın oldu.` }); return this.st(); } D.fr[k] = { u, s: 'in' }; await this.save(); this.tell({ t: 'fr', m: `${u} arkadaşın olmak istiyor.` }); return { u: D.u, s: 'out' }; }
  async facc(k, u) { const D = this.d; if (!D?.fr[k]) return { e: 'no_user' }; D.fr[k] = { ...D.fr[k], u, s: 'ok' }; await this.save(); this.tell({ t: 'fr', m: `${u} isteğini kabul etti.` }); return this.st(); }
  async funlink(k) { if (this.d?.fr[k]) { delete this.d.fr[k]; await this.save(); } }
  async invited(k, u, id, name) { if (this.d?.fr[k]?.s !== 'ok') return; this.inv = this.inv.filter(i => i.from !== u); this.inv.push({ from: u, id, name, t: Date.now() }); this.tell({ t: 'inv', from: u, id, name }); }
  tell(m) { const w = this.d?.pres?.world; if (w) this.ctx.waitUntil(this.env.WORLD.getByName(w).tell(this.d.k, m).catch(() => 0)); }
  async push(only) { const D = this.d; if (!D) return; D.pres = { ...(D.pres || {}), ts: Date.now() }; const p = this.st(); for (const k of only ? [only] : Object.keys(D.fr || {})) if (D.fr[k]?.s === 'ok') await this.env.ACCOUNT.getByName(k).fpres(D.k, p).catch(() => 0); }
  async fpres(k, p) { const f = this.d?.fr[k]; if (!f || f.s !== 'ok') return; const ch = f.world !== p.world; Object.assign(f, p); if (ch) await this.save(); if (ch && p.world && p.world !== this.d.pres?.world) this.tell({ t: 'fr', m: `${p.u}, ${p.wname} dünyasında oynuyor.` }); }
  async presence(world, wname, lvl) { if (!this.d) return; if (!world && this.d.pres?.world !== wname) return; // wname burada ayrılınan dünyanın kimliği
    this.d.pres = { world: world || null, wname: world ? wname : null, lvl: lvl || this.d.pres?.lvl || 1, ts: Date.now() }; await this.save(); await this.push(); }
  async who(t) { if (!await this.ok(t)) return null; const D = this.d; return { u: D.u, k: D.k, fr: Object.keys(D.fr || {}).filter(k => D.fr[k].s === 'ok') }; }
  // --- dünyalar
  async world(t, b) { if (!await this.ok(t)) return { e: 'auth' }; const D = this.d; D.w ||= []; if (b.op === 'new') { if (D.w.length >= MAX_W) return { e: 'limit' }; const id = rnd(8), name = String(b.name || 'Vaeloria').slice(0, 24); let seed = parseInt(rnd(4), 16); if (b.seed) { seed = 2166136261; for (const c of String(b.seed)) seed = Math.imul(seed ^ c.codePointAt(0), 16777619); seed >>>= 0; } await this.env.WORLD.getByName(id).create({ id, name, seed, owner: D.k }); const w = { id, name, n: 0 }; D.w.unshift(w); await this.save(); return { world: w, me: await this.me() }; } if (b.op === 'del') { const i = D.w.findIndex(w => w.id === b.id); if (i >= 0) { await this.env.WORLD.getByName(b.id).destroy(D.k); D.w.splice(i, 1); await this.save(); } } return { me: await this.me() }; }
  async wcount(id, n) { const w = this.d?.w?.find(w => w.id === id); if (w && w.n !== n) { w.n = n; await this.save(); } }
}

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.meta = null; this.sleep = new Set(); this.rate = new Map();
    ctx.blockConcurrencyWhile(async () => { this.sql.exec('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT); CREATE TABLE IF NOT EXISTS edits(k INTEGER PRIMARY KEY, v INTEGER); CREATE TABLE IF NOT EXISTS props(k INTEGER PRIMARY KEY, u INTEGER); CREATE TABLE IF NOT EXISTS chests(k INTEGER PRIMARY KEY, v TEXT); CREATE TABLE IF NOT EXISTS bosses(k TEXT PRIMARY KEY, n INTEGER);'); const m = this.sql.exec("SELECT v FROM meta WHERE k='m'").toArray()[0]; if (m) this.meta = JSON.parse(m.v); });
  }
  save() { this.sql.exec("INSERT INTO meta(k,v) VALUES('m',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", JSON.stringify(this.meta)); }
  create(m) { if (this.meta) return; this.meta = { ...m, acc: 0, since: 0 }; this.save(); }
  async destroy(k) { if (!this.meta || this.meta.owner !== k) return; for (const ws of this.ctx.getWebSockets()) this.bye(ws, 'gone', 'Bu dünya sahibi tarafından silindi.'); this.meta = null; await this.ctx.storage.deleteAll(); }
  time() { const m = this.meta; return m.acc + (m.since ? (Date.now() - m.since) / 1000 : 0); }
  live(not) { const L = []; for (const ws of this.ctx.getWebSockets()) { if (ws === not) continue; const a = ws.deserializeAttachment(); if (a?.k && !a.out) L.push([ws, a]); } return L; }
  all(o, not) { const s = typeof o === 'string' ? o : JSON.stringify(o); for (const [ws] of this.live(not)) try { ws.send(s); } catch { /* kapanmış */ } }
  bye(ws, e, m) { const a = ws.deserializeAttachment() || {}; a.out = 1; ws.serializeAttachment(a); try { ws.send(JSON.stringify({ t: 'err', e, m })); ws.close(4000, e); } catch { /* kapanmış */ } }
  tell(k, m) { for (const [ws, a] of this.live()) if (a.k === k) try { ws.send(JSON.stringify(m)); } catch { /* kapanmış */ } }
  host() { let h = null; for (const [, a] of this.live()) if (!h || a.o < h.o) h = a; return h?.id; }
  async fetch() { if (this.ctx.getWebSockets().length > 24) return json({ e: 'full' }, 503); if (!this.meta) { const [c, s] = Object.values(new WebSocketPair()); s.accept(); s.send(JSON.stringify({ t: 'err', e: 'gone', m: 'Bu dünya artık yok.' })); s.close(4000, 'gone'); return new Response(null, { status: 101, webSocket: c }); } const [c, s] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(s); s.serializeAttachment({ id: rnd(4) }); return new Response(null, { status: 101, webSocket: c }); }
  async join(ws, a, m) {
    let k; const [h, t] = String(m.token || '').split('.'); try { k = unb64(h); } catch { k = ''; } const w = k && t ? await this.env.ACCOUNT.getByName(k).who(t) : null; if (!w) return this.bye(ws, 'auth', 'Oturumun kapandı. Tekrar giriş yap.'); if (!this.meta) return this.bye(ws, 'gone', 'Bu dünya artık yok.'); const M = this.meta; let L = this.live(ws);
    if (w.k !== M.owner && !w.fr.includes(M.owner) && !L.some(([, b]) => w.fr.includes(b.k))) return this.bye(ws, 'no_access', 'Bu dünyaya girmek için sahibiyle ya da içindeki biriyle arkadaş olmalısın.'); for (const [o, b] of L) if (b.k === w.k) { this.bye(o, 'dup', 'Bu hesapla başka bir yerden girildi.'); this.all({ t: 'left', id: b.id }, o); } L = this.live(ws); if (L.length >= MAX_P) return this.bye(ws, 'full', 'Bu dünya şu an dolu.');
    const look = m.look && typeof m.look === 'object' && JSON.stringify(m.look).length < 600 ? m.look : {}; const me = { id: a.id, k: w.k, name: w.u, look, o: Date.now() + Math.random() }; ws.serializeAttachment(me); if (!M.since) { M.since = Date.now(); this.save(); } const T = this.time(), E = [], R = [], C = [], B = {}; for (const r of this.sql.exec('SELECT k,v FROM edits')) E.push([Math.floor(r.k / 32768), r.k % 64, Math.floor(r.k % 32768 / 64), r.v]); for (const r of this.sql.exec('SELECT k,u FROM props WHERE u > ?', Math.floor(T))) R.push([r.k, r.u]); for (const r of this.sql.exec('SELECT k,v FROM chests')) C.push([r.k, JSON.parse(r.v)]); for (const r of this.sql.exec('SELECT k,n FROM bosses')) B[r.k] = r.n;
    const H = this.host(); ws.send(JSON.stringify({ t: 'init', id: a.id, host: H, time: T, name: M.name, seed: M.seed, players: this.live().map(([, b]) => ({ id: b.id, name: b.name, look: b.look })), edits: E, removed: R, chests: C, bosses: B })); this.all({ t: 'join', p: { id: me.id, name: me.name, look } }, ws); this.all({ t: 'host', id: H }, ws); this.ctx.waitUntil(Promise.all([this.env.ACCOUNT.getByName(w.k).presence(M.id, M.name, m.lvl), this.env.ACCOUNT.getByName(M.owner).wcount(M.id, L.length + 1)]).catch(() => 0));
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 120000) return; const a = ws.deserializeAttachment(); if (!a || a.out) return; const now = Date.now(); let r = this.rate.get(ws); if (!r || now - r.t > 1000) this.rate.set(ws, r = { t: now, n: 0 }); if (++r.n > 90) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!a.k) { if (m.t === 'auth' && !a.w) { ws.serializeAttachment({ ...a, w: 1 }); return this.join(ws, a, m); } return; } const int = Number.isSafeInteger;
    switch (m.t) {
      case 'p': if (Array.isArray(m.s) && m.s.length < 20) this.all({ t: 'p', i: a.id, s: m.s }, ws); break;
      case 'x': if (m.ev && raw.length < 9000) this.all({ t: 'x', i: a.id, ev: m.ev }, ws); break;
      case 'm': if (this.host() === a.id && Array.isArray(m.l)) this.all({ t: 'm', l: m.l }, ws); break;
      case 'e': { if (!Array.isArray(m.l) || m.l.length > 600) break; const L = m.l.filter(e => Array.isArray(e) && e.length === 4 && e.every(int) && e[0] >= 0 && e[0] < 4096 && e[1] > 0 && e[1] < 64 && e[2] >= 0 && e[2] < 512 && e[3] >= 0 && e[3] < 256); for (const [x, y, z, v] of L) this.sql.exec('INSERT INTO edits(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', x * 32768 + z * 64 + y, v); if (L.length) this.all({ t: 'e', l: L }, ws); break; }
      case 'pr': if (!int(m.k)) break; if (int(m.u)) this.sql.exec('INSERT INTO props(k,u) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET u=excluded.u', m.k, m.u); else this.sql.exec('DELETE FROM props WHERE k=?', m.k); this.all({ t: 'pr', k: m.k, u: int(m.u) ? m.u : null }, ws); break;
      case 'ch': if (!int(m.k) || raw.length > 12000) break; if (Array.isArray(m.v)) this.sql.exec('INSERT INTO chests(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', m.k, JSON.stringify(m.v.slice(0, 24))); else this.sql.exec('DELETE FROM chests WHERE k=?', m.k); this.all({ t: 'ch', k: m.k, v: Array.isArray(m.v) ? m.v.slice(0, 24) : null }, ws); break;
      case 'bd': { const k = String(m.k).slice(0, 16); if (this.host() !== a.id) break; this.sql.exec('INSERT INTO bosses(k,n) VALUES(?,1) ON CONFLICT(k) DO UPDATE SET n=n+1', k); this.all({ t: 'bd', k, n: this.sql.exec('SELECT n FROM bosses WHERE k=?', k).one().n }); break; }
      case 'sl': { this.sleep.add(a.id); const L = this.live(); if (L.every(([, b]) => this.sleep.has(b.id))) { this.sleep.clear(); const T = this.time(), d = (T / DAY + .3) % 1; this.meta.acc += ((1.26 - d) % 1) * DAY; this.save(); this.all({ t: 'time', v: this.time(), morning: 1 }); } else this.all({ t: 'say', i: '', n: 'Dünya', m: `${this.sleep.size}/${L.length} oyuncu uyuyor.` }); break; }
      case 'say': { const s = String(m.m || '').trim().slice(0, 160); if (s) this.all({ t: 'say', i: a.id, n: a.name, m: s }); break; }
    }
  }
  async gone(ws) {
    const a = ws.deserializeAttachment(); this.rate.delete(ws); if (!a?.k || a.done) return; const out = a.out; ws.serializeAttachment({ ...a, out: 1, done: 1 }); this.sleep.delete(a.id); if (!this.meta) return; const L = this.live(ws); if (!out) this.all({ t: 'left', id: a.id }, ws); if (L.length) this.all({ t: 'host', id: this.host() }, ws); else { this.meta.acc = this.time(); this.meta.since = 0; this.sql.exec('DELETE FROM props WHERE u <= ?', Math.floor(this.meta.acc)); this.save(); }
    const M = this.meta, still = L.some(([, b]) => b.k === a.k); await Promise.all([still ? 0 : this.env.ACCOUNT.getByName(a.k).presence(null, M.id), this.env.ACCOUNT.getByName(M.owner).wcount(M.id, L.length)]).catch(() => 0);
  }
  async webSocketClose(ws, c) { try { ws.close(c >= 1000 && c < 5000 && ![1004, 1005, 1006, 1015].includes(c) ? c : 1000); } catch { /* zaten kapalı */ } await this.gone(ws); }
  async webSocketError(ws) { await this.gone(ws); }
}
