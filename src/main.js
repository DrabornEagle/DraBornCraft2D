import './ui/style.css';
import { h, logo } from './ui/dom.js';
import { MOBILE, NATIVE, VERSION, store } from './core/env.js';
import { db } from './core/db.js';
import { strSeed } from './core/util.js';
import { Stage } from './game/stage.js';
import { loadTextures, fhd } from './world/textures.js';
import { makeIcons } from './game/itemModels.js';
import { defLook, fixLook, ORIGINS } from './game/hero.js';
import { Input } from './game/input.js';
import { Game } from './game/game.js';
import { Attract } from './launcher/scene.js';
import { Launcher } from './launcher/launcher.js';
import { up } from './launcher/updater.js';
import { Hud } from './ui/hud.js';
import { Map3D } from './map/map3d.js';
import { api } from './net/api.js';
import { Offline, Online } from './net/net.js';
import { audio, sfx } from './audio/audio.js';
const TIPS = ['Bir duvarın arkasında ne olduğunu görmek için dünyayı katla. 2D kesit, taşın içini gösterir.', 'Siperi darbeden hemen önce alırsan darbeyi geri çevirirsin.', 'Gökyutan’ın yuttuğu hiçbir şey kaybolmaz. Onu yenince ormanın da evin de geri gelir.', 'Bir mağaraya girince dünya kendiliğinden katlanır, çıkınca açılır.', 'Yol taşlarını uyandır. Haritadan aralarında bir anda yolculuk edersin.', 'Her koruyucunun kalbi sana kalıcı bir güç verir.', 'Ayaz Kılıcı düşmanı yavaşlatır, Kor Kılıcı yakar. Kehribar Kılıcı can verir.', 'Buz Tacı’na girmeden önce kamp ateşi, meşale ya da Kırağı Zırhı hazırla.', 'Boyut Fırtınası sırasında gökten boyut tozu yağar. Topla, ama Yansımalara dikkat et.', 'Arkadaşının dünyasına Arkadaşlar bölümünden tek dokunuşla katıl.'];
const blankChar = () => ({ name: 'Gezgin', look: defLook(), bag: null, armor: null, lvl: 1, xp: 0, made: false });
class App {
  constructor() {
    this.ui = document.getElementById('ui'); this.fxl = document.getElementById('fx'); this.api = api; this.set = Object.assign({ q: MOBILE ? 'mid' : 'high', vib: true, fps: MOBILE ? 60 : 0 }, store.get('set', {})); this.worlds = store.get('worlds', []); this.char = this.localChar(); this.game = this.hud = this.map = this.attract = this.launcher = null; this.t = 0; this.scaleT = 0; this.fa = 16; api.onlogout = () => { if (!this.game) this.useGuest(); };
  }
  localChar() { const c = Object.assign(blankChar(), store.get('char', {})); c.look = fixLook(c.look); return c; }
  saveSet() { store.set('set', this.set); }
  toast(m, k = 'info', box) { let b = box; if (!b) { b = this.tb ||= h('div.toasts', { style: 'z-index:70' }); if (!b.isConnected) this.ui.append(b); } if ([...b.children].some(e => e.textContent === m)) return; const e = h('div.toast.' + k, { role: 'status' }, m); b.append(e); while (b.children.length > 3) b.firstChild.remove(); setTimeout(() => e.remove(), 2600 + m.length * 38); }
  // --- açılış
  veil(text, tip) { this.vl?.remove(); this.vb = h('i'); this.vt = h('div', text); this.vl = h('div.boot.hit', logo('stack'), h('div.bar', this.vb), this.vt, h('div.tip', tip || '')); this.ui.append(this.vl); return this.vl; }
  prog(p, t) { if (this.vb) this.vb.style.width = Math.round(p * 100) + '%'; if (t && this.vt) this.vt.textContent = t; }
  unveil() { const v = this.vl; if (!v) return; this.vl = null; v.classList.add('out'); setTimeout(() => v.remove(), 750); }
  async boot() {
    this.veil('Dünya uyanıyor', TIPS[Math.random() * TIPS.length | 0]); const cv = document.getElementById('c'); try { this.stage = new Stage(cv, this.set.q); } catch { this.vt.textContent = 'Bu cihazda WebGL 2 açılamadı. Tarayıcını güncelle ya da başka bir tarayıcı dene.'; return; }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.game?.save(); location.reload(); }); addEventListener('resize', () => this.stage.resize()); this.input = new Input(cv); addEventListener('pointerdown', () => audio.unlock(), { capture: true }); addEventListener('keydown', () => audio.unlock(), { capture: true }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.game?.save(); this.last = 0; }); addEventListener('pagehide', () => this.game?.save()); window.__back = () => this.back();
    const acc = api.token ? this.useAccount().catch(() => 0) : 0; this.full = this.set.fhdOff ? false : store.get('fhd', false) && await fhd.ready(); this.tex = await loadTextures(this.stage.r, { full: this.full, mobile: MOBILE, onProgress: p => this.prog(p * .6, 'Dokular yükleniyor') });
    await makeIcons(p => this.prog(.6 + p * .22, 'Eşyalar dövülüyor')); this.prog(.84, 'Koruyucular uyandırılıyor'); await Promise.race([acc, new Promise(r => setTimeout(r, 3500))]); await this.startAttract(); this.launcher = new Launcher(this); this.launcher.show(); NATIVE?.bootOk?.(); up.check(); audio.play('menu', 2); requestAnimationFrame(t => this.loop(t)); this.prog(1); for (let i = 0; i < 240 && !this.attract.ready; i++) await new Promise(r => setTimeout(r, 25)); this.unveil(); const w = new URLSearchParams(location.search).get('d'); if (w && api.me) this.enter({ id: w, name: '', on: true });
  }
  async startAttract() { this.attract = new Attract(this.stage, this.tex, this.char.look); await this.attract.start(); }
  setQuality(q) { this.stage.setQuality(q); this.stage.scaleK = 1; this.stage.resize(); const w = this.game?.world || this.attract?.world; if (w) { w.radius = Math.min(this.game ? 9 : 3, this.stage.q.radius); w.grass = this.stage.q.grass; for (const k of w.inst.keys()) w.dirty.add(k); } }
  async reloadTextures() { const old = this.tex, full = store.get('fhd', false) && await fhd.ready(); const n = await loadTextures(this.stage.r, { full, mobile: MOBILE }); old.uA.value = n.albedo; old.uN.value = n.normal; n.uA = old.uA; n.uN = old.uN; Object.assign(old, { albedo: n.albedo, normal: n.normal }); const d = old.dispose; old.dispose = n.dispose; d(); }
  // --- hesap ve karakter
  pack() { const { ...c } = this.char; return c; }
  async useAccount() { const me = await api.refresh(); this.acc = me; const k = 'char@' + me.u.toLowerCase(), loc = store.get(k), srv = me.char; const c = Object.assign(blankChar(), srv && (!loc || (srv.sv || 0) >= (loc.sv || 0)) ? srv : loc || {}); c.name = me.u; c.look = fixLook(c.look); this.char = c; this.ck = k; this.attract?.setLook(c.look, c.armor?.id); return me; }
  useGuest() { this.ck = null; this.char = this.localChar(); this.attract?.setLook(this.char.look, this.char.armor?.id); this.launcher?.pickWorld(); }
  saveChar(keep) { const c = this.char; c.sv = Date.now(); store.set(this.ck || 'char', c); if (api.token && this.ck) api.char(c, keep).catch(() => 0); }
  lookChanged() { this.attract?.setLook(this.char.look, this.char.armor?.id); clearTimeout(this.lt); this.lt = setTimeout(() => this.char.made && this.saveChar(), 900); }
  finishChar() { const c = this.char; if (!c.made) { c.made = true; const bag = []; for (const [id, n] of ORIGINS[c.look.origin].kit) bag.push({ id, n }); c.bag = bag; } this.saveChar(); sfx('level'); }
  // --- dünyalar
  async newWorld(name, seed) { const w = { id: 'l' + Date.now().toString(36), name, seed: seed ? strSeed(seed) : Math.random() * 4294967296 >>> 0, played: Date.now() }; this.worlds.unshift(w); store.set('worlds', this.worlds); await db.set('w:' + w.id, { ...w }); return w; }
  async delWorld(id) { this.worlds = this.worlds.filter(w => w.id !== id); store.set('worlds', this.worlds); await db.del('w:' + id); }
  async enter(w) {
    if (this.busy) return; this.busy = true; if (MOBILE && !NATIVE) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => 0); this.veil('Dünyaya giriliyor', TIPS[Math.random() * TIPS.length | 0]); let net, data; if (this.game) this.endGame(); try {
      if (w.on) { if (!api.token) throw new Error('Çevrimiçi dünya için giriş yap.'); this.prog(.08, 'Sunucuya bağlanılıyor'); net = new Online(w.id, this.char.name, this.char.look, this.char.lvl); data = net.init = await net.connect(); w = { id: w.id, name: data.name, on: true }; } else { net = new Offline(); data = await db.get('w:' + w.id) || { ...w }; }
      this.launcher?.close(); this.launcher = null; this.attract?.stop(); this.attract = null; const hud = this.hud = new Hud(this), G = this.game = new Game({ stage: this.stage, tex: this.tex, ui: hud, net, char: this.char, input: this.input, set: this.set, layer: this.fxl, onsave: (c, d) => this.onsave(c, d) }); hud.g = G; await G.start({ id: w.id, name: w.name, seed: data.seed, time: data.time, edits: data.edits, removed: data.removed, chests: data.chests, bosses: data.bosses }, p => this.prog(.15 + p * .85, 'Arazi kuruluyor')); store.set('last', w.id); this.wmeta = w; this.kitCheck(G);
    } catch (e) { net?.close(); this.busy = false; const m = e.message; if (e.code === undefined && !(e instanceof Error && /[çğıöşü]|\./i.test(m))) console.error(e); await this.backToLauncher(m); return; }
    this.last = 0; this.busy = false; this.unveil(); try { this.wl = await navigator.wakeLock?.request('screen'); } catch { /* gerekmez */ }
  }
  kitCheck(G) { const c = this.char; if (!c.kitted) { c.kitted = 1; if (!G.bag.s.some(Boolean)) for (const [id, n] of ORIGINS[c.look.origin].kit) G.bag.add(id, n); for (const q of G.bag.s) if (q && q.d === undefined) G.bag.fix?.(q); G.hold(); } }
  onsave(c, d) { this.saveChar(document.hidden); if (d) { db.set('w:' + d.id, d); const w = this.worlds.find(w => w.id === d.id); if (w) { w.played = Date.now(); store.set('worlds', this.worlds); } } }
  endGame() { this.closeMap(); this.hud?.dispose(); const G = this.game; this.game = null; this.hud = null; G.stopGame(); G.net.close(); this.wl?.release?.().catch(() => 0); this.wl = null; }
  async leave(msg) { if (this.busy) return; this.busy = true; this.veil('Kaydediliyor'); await new Promise(r => setTimeout(r, 60)); this.endGame(); this.busy = false; await this.backToLauncher(msg); }
  async backToLauncher(msg) { if (this.game) { try { this.endGame(); } catch { this.game = null; this.hud = null; } } if (!this.vl) this.veil('Launcher açılıyor'); audio.play('menu', 2); if (api.token) await Promise.race([api.refresh().catch(() => 0), new Promise(r => setTimeout(r, 2500))]); if (!this.attract) await this.startAttract(); this.launcher?.close(); this.launcher = new Launcher(this); this.launcher.show(); for (let i = 0; i < 200 && !this.attract.ready; i++) await new Promise(r => setTimeout(r, 25)); this.unveil(); if (msg) this.toast(msg, 'bad'); }
  async switchWorld(w) { this.enter(w); }
  // --- harita
  openMap(arg) { if (this.map) return; const G = this.game; this.map = new Map3D(this, (G || this.attract).world, G, arg || {}); if (this.hud?.el) this.hud.el.style.display = 'none'; if (this.launcher) this.launcher.el.style.display = 'none'; this.fxl.style.display = 'none'; }
  closeMap() { if (!this.map) return; this.map.dispose(); this.map = null; if (this.hud?.el) this.hud.el.style.display = ''; if (this.launcher) this.launcher.el.style.display = ''; this.fxl.style.display = ''; this.stage.r.setRenderTarget(null); }
  back() { if (this.map) { this.hud ? this.hud.close() : this.closeMap(); return true; } if (this.hud) { this.hud.key('menu'); return true; } if (this.launcher?.tab) { this.launcher.go(null); return true; } return false; }
  // --- döngü: yavaş cihazda çözünürlük kendiliğinden düşer
  step(dt) { const G = this.game; if (G && G.mode === 'play') { const stop = !G.net.online && (this.map || ['menu', 'set', 'pack', 'help'].includes(this.hud.P?.cur)); if (!stop) G.update(dt); } else this.attract?.update(dt); this.map?.update(dt); }
  draw() { if (this.map) this.map.render(); else if ((this.game && this.game.mode === 'play') || this.attract?.ready) this.stage.render(); }
  loop(t) {
    requestAnimationFrame(q => this.loop(q)); const lim = this.set.fps; if (lim && this.last && t - this.last < 1000 / lim - 2) return; const raw = this.last ? (t - this.last) / 1000 : 1 / 60; this.last = t; const dt = Math.min(.05, raw); this.step(dt); this.draw();
    if (raw < .25) { this.fa += (raw * 1000 - this.fa) * .04; if ((this.scaleT += raw) > 2.5) { this.scaleT = 0; const S = this.stage, k = S.scaleK || 1, tgt = lim ? 1000 / lim : 16.7; if (this.fa > tgt * 1.45 && k > .55) { S.scaleK = Math.max(.55, k - .12); S.resize(); this.good = 0; } else if (this.fa < tgt * 1.12 && k < 1) { if (++this.good > 5) { S.scaleK = Math.min(1, k + .08); S.resize(); this.good = 0; } } } }
  }
}
const app = new App(); if (location.hash === '#test' || import.meta.env.DEV) window.APP = app; app.boot().catch(e => { console.error(e); if (app.vt) app.vt.textContent = 'Açılışta bir sorun oldu. Sayfayı yenile.'; }); export { NATIVE, VERSION };
