// Büyük yerel kayıtlar (çevrimdışı dünyalar) için IndexedDB, olmazsa bellek.
const mem = new Map(); let P;
const open = () => P ||= new Promise((ok) => { try { const r = indexedDB.open('dbc2d', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
const run = async (mode, f) => { const d = await open(); if (!d) return undefined; return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); }); };
export const db = {
  async get(k) { return (await run('readonly', s => s.get(k)).catch(() => undefined)) ?? mem.get(k); },
  async set(k, v) { mem.set(k, v); return run('readwrite', s => s.put(v, k)).catch(() => undefined); },
  async del(k) { mem.delete(k); return run('readwrite', s => s.delete(k)).catch(() => undefined); },
};
