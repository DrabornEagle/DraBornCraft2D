// Çalışma ortamı: web mi, Android istemci mi?
export const NATIVE = globalThis.DBCNative || null;
export const VERSION = '0.1', CODE = 1;
export const REPO = 'DrabornEagle/DraBornCraft2D';
export const LIVE = `https://raw.githubusercontent.com/${REPO}/live/`;           // yama kaynağı
export const API = globalThis.__DBC_API || 'https://draborncraft2d.draborneagle.workers.dev';
export const MOBILE = matchMedia?.('(pointer: coarse)').matches || !!NATIVE;
export const packBase = () => NATIVE ? LIVE + 'packs/fhd/' : 'packs/fhd/';
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem('dbc2d.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dbc2d.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('dbc2d.' + k); } catch { /* yok say */ } },
};
