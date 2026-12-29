// Yama motoru. Android'de GitHub'daki live dalından yalnız değişen dosyalar iner; web'de sürüm denetlenir.
import { NATIVE, LIVE, CODE, VERSION, store } from '../core/env.js';
export const up = {
  build: globalThis.__BUILD || 'geliştirme', state: 'idle', pct: 0, text: '', apk: null, on: null,
  set(o) { Object.assign(this, o); this.on?.(this); },
  async check() {
    if (NATIVE) return this.native(); this.set({ state: 'check', pct: .1, text: 'Güncelleme denetleniyor' });
    try { const m = await (await fetch('manifest.json?t=' + Date.now(), { cache: 'no-store' })).json(); this.man = m; if (m.build && m.build !== this.build && this.build !== 'geliştirme' && sessionStorage.dbcR !== m.build) { sessionStorage.dbcR = m.build; this.set({ state: 'patch', pct: .6, text: 'Yeni sürüm yükleniyor' }); await new Promise(r => setTimeout(r, 700)); location.reload(); return; } } catch { /* geliştirme ortamı */ }
    this.set({ state: 'ready', pct: 1, text: `Oyun güncel. Sürüm ${VERSION}` });
  },
  native() { return new Promise(ok => { const t = setTimeout(() => { this.set({ state: 'ready', pct: 1, text: 'Çevrimdışı oynanabilir' }); ok(); }, 90000); window.__dbcUpdate = e => { if (e.s === 'check') this.set({ state: 'check', pct: .05, text: 'GitHub denetleniyor' }); if (e.s === 'dl') this.set({ state: 'patch', pct: e.t ? e.d / e.t : 0, text: `Yama iniyor: ${(e.d / 1048576).toFixed(1)} / ${(e.t / 1048576).toFixed(1)} MB` }); if (e.s === 'apply') this.set({ state: 'patch', pct: 1, text: 'Yama uygulanıyor' }); if (e.s === 'ok' || e.s === 'offline') { clearTimeout(t); if (e.apk && e.apk.code > (NATIVE.versionCode?.() || CODE)) this.apk = e.apk; this.set({ state: 'ready', pct: 1, text: e.s === 'offline' ? 'Çevrimdışısın. Son inen sürüm oynanabilir.' : `Oyun güncel. Sürüm ${e.v || VERSION}` }); ok(); } }; NATIVE.checkUpdate(); }); },
  installApk() { NATIVE?.installApk?.(JSON.stringify(this.apk)); },
  seen() { const v = store.get('seenv'); store.set('seenv', VERSION); return v === VERSION; },
};
export { LIVE };
