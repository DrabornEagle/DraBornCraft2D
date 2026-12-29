// Hesap ve arkadaş servisi. Sunucu yoksa oyun misafir olarak sürer.
import { API, store } from '../core/env.js';
export const ERR = { offline: 'Sunucuya ulaşılamadı. İnternetini kontrol et ya da misafir olarak oyna.', taken: 'Bu ad alınmış. Başka bir ad dene.', bad_name: 'Ad 3-16 karakter olmalı: harf, rakam ve alt çizgi.', bad_pass: 'Şifre en az 6 karakter olmalı.', wrong: 'Ad ya da şifre yanlış.', slow: 'Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene.', no_user: 'Bu adda bir oyuncu yok.', self: 'Kendini ekleyemezsin.', full: 'Bu dünya şu an dolu.', no_access: 'Bu dünyaya girmek için sahibiyle ya da içindeki biriyle arkadaş olmalısın.', auth: 'Oturumun kapandı. Tekrar giriş yap.', limit: 'En fazla 6 çevrimiçi dünyan olabilir.', wrong_code: 'Kurtarma kodu yanlış.', gone: 'Bu dünya artık yok.' };
class Api {
  constructor() { this.token = store.get('token'); this.me = null; this.ok = null; }
  async call(path, body, opt = {}) {
    let r; const c = new AbortController(), t = setTimeout(() => c.abort(), opt.timeout || 12000);
    try { r = await fetch(API + path, { method: body === undefined ? 'GET' : 'POST', signal: c.signal, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), keepalive: !!opt.keep }); } catch { this.ok = false; throw new Error(ERR.offline); } finally { clearTimeout(t); }
    this.ok = true; const j = await r.json().catch(() => ({})); if (!r.ok) { if (j.e === 'auth' && this.token) this.logout(true); const e = new Error(ERR[j.e] || 'Beklenmeyen bir sorun oldu. Tekrar dene.'); e.code = j.e; throw e; } return j;
  }
  keep(j) { this.token = j.token; store.set('token', j.token); this.me = j.me; return j; }
  register(u, p, char) { return this.call('/api/register', { u, p, char }).then(j => this.keep(j)); }
  login(u, p) { return this.call('/api/login', { u, p }).then(j => this.keep(j)); }
  recover(u, code, p) { return this.call('/api/recover', { u, code, p }).then(j => this.keep(j)); }
  async refresh() { if (!this.token) return null; const j = await this.call('/api/me'); this.me = j.me; return j.me; }
  logout(local) { if (!local && this.token) this.call('/api/logout', {}).catch(() => 0); this.token = null; this.me = null; store.del('token'); this.onlogout?.(); }
  char(c, keep) { return this.call('/api/char', { char: c }, { keep }); }
  async friend(op, u) { const j = await this.call('/api/friend', { op, u }); this.me = j.me; return j.me; }
  async world(op, d) { const j = await this.call('/api/world', { op, ...d }); this.me = j.me; return j; }
  remove(p) { return this.call('/api/delete', { p }).then(() => this.logout(true)); }
}
export const api = new Api();
