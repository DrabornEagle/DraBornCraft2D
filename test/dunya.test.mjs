// Dünya üretimi ve oyunun baştan sona bitirilebilirliği.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.matchMedia ||= () => ({ matches: false });
const { Gen, PROPS, REALM, REALMS, inBounds, cellKey, unKey, H } = await import('../src/world/gen.js');
const { BLOCKS, B } = await import('../src/world/blocks.js');
const { ITEMS, RECIPES, STATIONS, OFFER, HEARTS, chestLoot } = await import('../src/game/items.js');
const { QUESTS } = await import('../src/game/quests.js');
const { MOBS } = await import('../src/game/creatures.js');
const { KITS } = await import('../src/game/bossKits.js');
const SEEDS = ['1', '42', 'ankara', 'drabo', '987654'].map(s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7));

test('Aynı tohum aynı dünyayı, farklı tohum farklı dünyayı üretir', () => {
  const f = s => { const g = new Gen(s), o = []; for (let i = 0; i < 400; i++) { const c = g.column((i * 37) % 384, (i * 91) % 384); o.push(Math.round(c.h * 10), c.b); } return o.join(); };
  assert.equal(f(42), f(42)); assert.notEqual(f(42), f(43));
});

test('Her dünyada yedi arena, iki geçit, yol taşları ve mağaralar sınırlar içinde', () => {
  for (const s of SEEDS) {
    const L = new Gen(s).sites, n = t => L.filter(q => q.type === t).length;
    assert.deepEqual(L.filter(q => q.type === 'arena').map(q => q.boss).sort(), ['ayaz', 'draegar', 'kok', 'magmor', 'medusya', 'nihil', 'sarmal']);
    assert.equal(n('portal'), 2); assert.equal(n('gate'), 2); assert.ok(n('way') >= 4, 'yol taşı ' + n('way')); assert.ok(n('cave') >= 6, 'mağara ' + n('cave'));
    for (const q of L) { assert.ok(inBounds(q.x, q.z), q.type); assert.ok(q.y > 1 && q.y < H - 8, q.type + ' ' + q.y); }
  }
});

test('Hücre anahtarları çift yönlü çalışır', () => { for (const c of [[0, 0, 0], [REALM * 2 + 127, 63, 127], [383, 17, 383]]) assert.deepEqual(unKey(cellKey(...c)), c); });

test('Tarif, görev, adak ve ganimetlerin hepsi gerçek eşyalara bağlı', () => {
  const ok = (id, w) => assert.ok(ITEMS[id], `${w}: ${id} diye bir eşya yok`);
  for (const r of RECIPES) { ok(r.out, 'tarif'); assert.ok(STATIONS[r.st], r.st); for (const [k] of r.ing) ok(k, r.out); }
  for (const [k, o] of Object.entries(OFFER)) { assert.ok(KITS[k], k); for (const i in o) ok(i, 'adak ' + k); }
  for (const [k, m] of Object.entries(MOBS)) for (const [i] of m.drop) ok(i, k);
  for (const [k, b] of Object.entries(KITS)) for (const [i] of b.loot) ok(i, k);
  for (const [k, p] of Object.entries(PROPS)) for (const [i] of p.drop || []) ok(i, k);
  for (const q of QUESTS) { for (const [i] of q.reward?.give || []) ok(i, q.title); if (['get', 'craft', 'place'].includes(q.ev)) ok(q.arg, q.title); if (q.ev === 'boss') assert.ok(KITS[q.arg], q.arg); }
});

// Oyuncunun elde edebileceklerini kademe kademe açar: kazma kademesi, kapılar, adaklar ve kalpler.
test('Oyun ilk daldan Gökyutan’a kadar yalnız dünyada bulunanlarla bitirilebilir', () => {
  for (const seed of SEEDS.slice(0, 2)) {
    const g = new Gen(seed), blocks = REALMS.map(() => new Set()), props = REALMS.map(() => new Set()), biomes = REALMS.map(() => new Set()), CH = 16;
    REALMS.forEach((R, r) => { for (let cx = 0; cx < R.w / CH; cx += r ? 1 : 2) for (let cz = 0; cz < R.d / CH; cz += r ? 1 : 2) { const c = g.chunk(REALM * r / CH + cx, cz), d = c.d || c; for (const id of d) if (id) blocks[r].add(id); for (const p of c.props || g.props?.(REALM * r / CH + cx, cz) || []) props[r].add(p.k); for (const [x, z] of [[4, 4], [12, 12]]) biomes[r].add(g.column(REALM * r + cx * CH + x, cz * CH + z).b); } });
    const have = new Set(), beat = new Set(), realms = new Set([0]); let grew = true;
    const add = id => { if (!have.has(id)) { have.add(id); grew = true; } }, tier = t => Math.max(0, ...[...have].map(i => ITEMS[i]).filter(i => i.t === 'tool' && i.tool === t).map(i => i.tier || 0));
    while (grew) {
      grew = false; const pick = tier('pick');
      if (have.has('skyKey') && !realms.has(1)) { realms.add(1); grew = true; } if (have.has('voidKey') && !realms.has(2)) { realms.add(2); grew = true; }
      for (const r of realms) {
        for (const id of blocks[r]) { const b = BLOCKS[id]; if (b.hard < 1e6 && ITEMS[b.drop] && (b.tool !== 'pick' || pick >= b.tier)) add(b.drop); }
        for (const k of props[r]) { const p = PROPS[k]; if (p.drop && (p.tier || 0) <= pick) for (const [i, , max] of p.drop) if (max) add(i); }
        for (const m of Object.values(MOBS)) if (m.cave ? r === 0 : m.b.some(b => biomes[r].has(b))) for (const [i, , max] of m.drop) if (max) add(i);
        for (const s of g.sites) if (s.type === 'arena' && Math.floor(s.x / REALM) === r && !beat.has(s.boss) && Object.keys(OFFER[s.boss]).every(i => have.has(i))) { beat.add(s.boss); grew = true; add('heart_' + s.boss); for (const [i] of KITS[s.boss].loot) add(i); }
      }
      for (const r of RECIPES) if ((r.st === 'hand' || have.has(r.st)) && r.ing.every(([k]) => have.has(k))) add(r.out);
    }
    assert.deepEqual([...beat].sort(), Object.keys(OFFER).sort(), 'yenilemeyen koruyucu var'); assert.ok(have.has('doomBell'), 'Kıyamet Çanı üretilemiyor');
    const no = RECIPES.map(r => r.out).filter(i => !have.has(i)); assert.deepEqual(no, [], 'üretilemeyen eşya');
    for (const q of QUESTS) if (['get', 'craft', 'place'].includes(q.ev)) assert.ok(have.has(q.arg), q.title);
  }
});
