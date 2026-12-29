// Dünya üretimi. Yalnız tohuma bağlıdır: sunucu sadece değişiklikleri saklar.
import { Noise, rng, hash, hashf, clamp, lerp, smooth } from '../core/util.js';
import { B } from './blocks.js';

export const CH = 16, H = 64, SEA = 20, SIZE = 384, REALM = 1024;
export const REALMS = [
  { id: 0, name: 'Vaeloria', w: 384, d: 384, mode: 'iso' },
  { id: 1, name: 'Gök Adaları', w: 288, d: 32, mode: 'side' },
  { id: 2, name: 'Boşluk Aynası', w: 128, d: 128, mode: 'pulse' },
];
export const BIOMES = [
  { key: 'jade', name: 'Yeşim Vadisi', top: B.grass, sub: B.dirt, rock: B.stone, temp: 20 },
  { key: 'amber', name: 'Kehribar Çölü', top: B.sand, sub: B.sand, rock: B.sandstone, temp: 41 },
  { key: 'frost', name: 'Buz Tacı', top: B.snow, sub: B.frostrock, rock: B.frostrock, temp: -14 },
  { key: 'ember', name: 'Kor Yarığı', top: B.ash, sub: B.basalt, rock: B.basalt, temp: 48 },
  { key: 'marsh', name: 'Işıltı Bataklığı', top: B.marsh, sub: B.mud, rock: B.stone, temp: 17 },
  { key: 'sky', name: 'Gök Adaları', top: B.skygrass, sub: B.dirt, rock: B.marble, temp: 9 },
  { key: 'void', name: 'Boşluk Aynası', top: B.voidstone, sub: B.voidstone, rock: B.voidstone, temp: 12 },
];
export const cellKey = (x, y, z) => x * 32768 + z * 64 + y;                 // x<4096, z<512, y<64
export const unKey = k => [Math.floor(k / 32768), k % 64, Math.floor(k % 32768 / 64)];
export const inBounds = (x, z) => { const r = REALMS[Math.floor(x / REALM)]; return !!r && x >= 0 && z >= 0 && x % REALM < r.w && z < r.d; };
export const realmOf = x => clamp(Math.floor(x / REALM), 0, 2);

export class Gen {
  constructor(seed) {
    this.seed = seed >>> 0; this.a = new Noise(seed); this.b = new Noise(seed ^ 0x9e3779b9); this.c = new Noise(seed ^ 0x51ab33);
    this.cache = new Map(); this.sites = []; this._sites();
  }
  // --- önemli yerler
  _sites() {
    const r = rng(this.seed ^ 0xABCD), j = n => Math.round(r.range(-n, n)), S = this.sites, C = SIZE / 2;
    const add = (type, x, z, o = {}) => { const s = { id: S.length, type, x: Math.round(x), z: Math.round(z), r: 0, ...o }; S.push(s); return s; };
    add('spawn', C, C, { r: 9, name: 'Ocak Meydanı' });
    const arena = (boss, x, z, biome, name) => add('arena', x, z, { r: 19, boss, biome, name });
    arena('kok', C + 50 + j(5), C - 46 + j(5), 0, 'Kök Mabedi');
    arena('sarmal', C + j(12), C + 128 + j(5), 1, 'Sarmal Çukuru');
    arena('ayaz', C + j(12), C - 128 + j(5), 2, 'Buz Tahtı');
    arena('magmor', C + 126 + j(5), C + 22 + j(8), 3, 'Kor Örsü');
    arena('medusya', C - 128 + j(5), C + j(12), 4, 'Işık Havuzu');
    add('portal', C - 48 + j(5), C - 50 + j(5), { r: 7, to: 1, name: 'Gök Kapısı' });
    add('portal', C + 82 + j(5), C + 84 + j(5), { r: 7, to: 2, name: 'Boşluk Kapısı' });
    const far = (x, z, d) => S.every(s => s.x >= REALM || Math.hypot(s.x - x, s.z - z) > d + s.r);
    const scatter = (n, type, d, f) => { for (let t = 0, k = 0; t < 900 && k < n; t++) { const a = r() * 6.283, q = 24 + Math.sqrt(r()) * 138, x = C + Math.cos(a) * q, z = C + Math.sin(a) * q; const o = far(x, z, d) && this.rawH(x, z) > SEA + 1.5 && f(k, x, z); if (o) { add(type, x, z, o); k++; } } };
    const way = ['Kırık Saat', 'Üç Rüzgâr', 'Eski Yemin', 'Kayıp Ozan', 'Sessiz Göz', 'Son Işık'];
    scatter(6, 'way', 34, k => ({ r: 4, name: way[k] }));
    const clear = (x, z, D) => S.every(s => { for (let i = 0; i <= 32; i += 4) if (Math.hypot(x + D * i - s.x, z - s.z) < s.r + (s.type === 'arena' ? 7 : 4)) return false; return true; });
    scatter(16, 'cave', 13, (k, x, z) => { const D = r() < .5 ? 1 : -1, q = clear(x, z, D) ? D : clear(x, z, -D) ? -D : 0; return q && { r: 3, dir: q, name: 'Mağara Ağzı' }; });
    scatter(15, 'ruin', 11, (k, x, z) => S.every(c => c.type !== 'cave' || Math.abs(z - c.z) > 9 || (x - c.x) * c.dir < -7 || (x - c.x) * c.dir > 38) && ({ r: 6, rot: r.int(0, 3), name: 'Kalıntı' }));
    // diyarlar
    add('gate', REALM + 14, 16, { r: 5, to: 0, name: 'Dönüş Kapısı' });
    add('arena', REALM + 250, 16, { r: 24, boss: 'draegar', biome: 5, name: 'Fırtına Tüneği' });
    add('gate', REALM * 2 + 22, 64, { r: 5, to: 0, name: 'Dönüş Kapısı' });
    add('arena', REALM * 2 + 78, 64, { r: 21, boss: 'nihil', biome: 6, name: 'Boyut Tezgâhı' });
    for (const s of S) { const c = this.column(s.x, s.z, true); s.y = s.type === 'arena' && s.x < REALM ? clamp(Math.round(c.h), 23, 34) : s.x >= REALM ? (s.x < REALM * 2 ? 30 : 26) : Math.max(SEA + 1, Math.round(c.h)); if (s.biome === undefined) s.biome = c.b; }
    this.flat = S.filter(s => s.r && s.x < REALM); this.cache.clear();
  }
  weights(x, z) {
    const C = SIZE / 2, wx = x + this.b.fbm(x / 60, z / 60, 3) * 34, wz = z + this.b.fbm(x / 60 + 40, z / 60 + 9, 3) * 34;
    const dx = wx - C, dz = wz - C, r = Math.hypot(dx, dz), w = [smooth(96, 78, r) + .0001, 0, 0, 0, 0], a = Math.atan2(dz, dx), o = 1 - w[0];
    const s = (i, t) => { w[i] = o * Math.pow(Math.max(0, Math.cos(Math.atan2(Math.sin(a - t), Math.cos(a - t)))), 7); };
    s(3, 0); s(1, Math.PI / 2); s(4, Math.PI); s(2, -Math.PI / 2);
    let t = 0; for (const v of w) t += v; for (let i = 0; i < 5; i++) w[i] /= t; return w;
  }
  rawH(x, z) {
    const { a, b, c } = this, C = SIZE / 2, w = this.weights(x, z); this._w = w; let h = 0;
    if (w[0] > .01) h += w[0] * (25 + a.fbm(x / 62, z / 62, 4) * 15 + Math.max(0, b.n2(x / 38, z / 38) - .22) * 16);
    if (w[1] > .01) { const m = smooth(.12, .3, b.fbm(x / 52, z / 52, 3)); h += w[1] * (23.5 + Math.abs(a.n2(x / 34 + z / 70, z / 26)) * 8 + Math.floor(m * 3.2) * 3.4); }
    if (w[2] > .01) h += w[2] * (22 + a.ridge(x / 72, z / 72, 4) * 26 * smooth(.2, .8, c.n2(x / 60, z / 60) + .5) + a.fbm(x / 30, z / 30, 2) * 6);
    if (w[3] > .01) { const d = Math.hypot(x - 306, z - 132); let v = Math.max(0, 1 - d / 40); v = v * v * 34; if (d < 9) v = 24 - (9 - d) * 1.7; h += w[3] * (24.5 + a.fbm(x / 44, z / 44, 4) * 12 + v); }
    if (w[4] > .01) h += w[4] * (20.8 + a.fbm(x / 26, z / 26, 3) * 7);
    const rv = Math.abs(c.n2(x / 84, z / 84)), wet = w[0] + w[4]; h = lerp(h, 17.4, smooth(.07, .025, rv) * smooth(.3, .8, wet) * smooth(18, 30, Math.hypot(x - C, z - C)));
    const e = Math.hypot(x - C, z - C) + b.fbm(x / 40, z / 40, 3) * 22; return lerp(h, 9, smooth(164, 188, e));
  }
  column(x, z, raw = false) {
    x |= 0; z |= 0; const k = x * 512 + z; if (!raw) { const q = this.cache.get(k); if (q) return q; }
    let o;
    if (x >= REALM) o = this.realmColumn(x, z);
    else {
      let h = this.rawH(x, z); const w = this._w; let b = 0; for (let i = 1; i < 5; i++) if (w[i] > w[b]) b = i;
      let site = null;
      if (!raw) for (const s of this.flat) { const d = Math.hypot(x - s.x, z - s.z); if (d < s.r + 9) { h = lerp(s.y, h, smooth(s.r, s.r + 9, d)); if (d < s.r) site = s; } }
      const hh = clamp(Math.round(h), 4, H - 10), vd = Math.hypot(x - 306, z - 132);
      const lava = b === 3 && !site && (vd < 8.2 ? hh < 48 : hh < 25 && this.c.fbm(x / 17, z / 17, 2) > .17);
      o = { h: hh, b, site, lava };
    }
    if (!raw) { if (this.cache.size > 60000) this.cache.clear(); this.cache.set(k, o); } return o;
  }
  realmColumn(x, z) {
    const r = realmOf(x), lx = x - r * REALM, { a, b } = this;
    if (r === 1) {                                                          // yüzen adalar: yan görünüm için ince ve uzun
      const dz = Math.abs(z - 16) / 13, big = lx < 30 ? 1 - Math.max(0, lx - 20) / 10 : lx > 222 ? smooth(222, 227, lx) * smooth(281, 276, lx) : 0;
      const n = big || smooth(-.1, .12, a.n2(lx / 13, 3.7) + .18 * b.n2(lx / 5, 9)); const m = n * (1 - dz * dz * (.85 + .3 * b.n2(lx / 6, z / 6)));
      const top = Math.round(big ? 30 : 30 + a.n2(lx / 24, 77) * 11); return { h: m > .08 ? top : 0, b: 5, bot: Math.round(top - 2 - m * 9 - Math.abs(b.n2(lx / 4, z / 4)) * 4), isle: m > .08, site: null };
    }
    const d = Math.hypot(lx - 64, z - 64), e = d + b.fbm(lx / 14, z / 14, 3) * 16; const top = Math.round(26 + (d > 44 ? Math.max(0, a.n2(lx / 9, z / 9)) * 6 : 0));
    return { h: e < 54 ? top : 0, b: 6, bot: Math.round(top - 3 - Math.max(0, 54 - e) * .34 - Math.abs(b.n2(lx / 5, z / 5)) * 5), isle: e < 54, site: null };
  }
  ore(x, y, z, b, rock) {
    const { b: n, c } = this, t = (o, s = 4.6) => n.n3(x / s + o * 31.7, y / s, z / s - o * 17.3);
    if (rock === B.voidstone) return t(6) > .5 ? B.orePrism : t(9, 7) > .52 ? B.voidcrystal : rock;
    if (rock === B.marble) return t(7) > .56 ? B.oreFrost : t(8) > .57 ? B.oreAmber : rock;
    if (y > 5 && t(1) > .55) return B.oreCopper; if (y < 25 && t(2) > .55) return B.oreIron;
    if (b === 1 && t(3) > .52) return B.oreAmber; if (b === 2 && t(4) > .52) return B.oreFrost; if (b === 3 && t(5) > .5) return B.oreEmber; if ((b === 4 || y < 9) && t(6) > .56) return B.orePrism;
    return c.n3(x / 9, y / 9, z / 9) > .56 ? B.cobble : rock;
  }
  cave(x, y, z) {                                                            // x boyunca uzayan tüneller: 2D kesitte yürünür
    const { a, b, c } = this, p = a.n3(x / 30, y / 9, z / 10), q = b.n3(x / 34 + 50, y / 11, z / 12 + 7);
    return p * p + q * q < .011 || (y < 22 && c.n3(x / 30, y / 9, z / 18) > .44);
  }
  chunk(cx, cz) {
    const d = new Uint8Array(CH * CH * H), X0 = cx * CH, Z0 = cz * CH;
    for (let lx = 0; lx < CH; lx++) for (let lz = 0; lz < CH; lz++) {
      const x = X0 + lx, z = Z0 + lz; if (!inBounds(x, z)) continue;
      const c = this.column(x, z), bi = BIOMES[c.b], o = (lx * CH + lz) * H;
      if (x >= REALM) { if (c.isle) for (let y = Math.max(1, c.bot); y <= c.h; y++) d[o + y] = y === c.h ? bi.top : y > c.h - 2 ? bi.sub : this.ore(x, y, z, c.b, bi.rock); continue; }
      const beach = c.h <= SEA + 1 && c.b !== 4 && c.b !== 2, slope = Math.max(Math.abs(this.column(x + 1, z).h - c.h), Math.abs(this.column(x, z + 1).h - c.h));
      for (let y = 0; y <= c.h; y++) {
        let id;
        if (y === 0) id = B.bedrock;
        else if (y === c.h) id = c.lava ? B.lava : beach ? B.sand : slope > 2 && c.b !== 1 ? bi.rock : bi.top;
        else if (y > c.h - 4) id = c.lava ? B.lava : beach ? B.sand : slope > 2 ? bi.rock : bi.sub;
        else id = y < 9 && c.b !== 3 && this.a.n3(x / 14, y / 6, z / 14) > -.1 && y < 6 ? B.basalt : bi.rock;
        if (y > 1 && y < c.h - 5 && this.cave(x, y, z)) { if (y > 3) continue; id = B.lava; }
        else if (id === bi.rock && y < c.h - 4) id = this.ore(x, y, z, c.b, id);
        d[o + y] = id;
      }
    }
    const put = (x, y, z, id, soft) => { x -= X0; z -= Z0; if (x < 0 || z < 0 || x >= CH || z >= CH || y < 1 || y >= H) return; const i = (x * CH + z) * H + y; if (!soft || !d[i]) d[i] = id; };
    for (const s of this.sites) if (s.x + 34 > X0 && s.x - 34 < X0 + CH && s.z + 26 > Z0 && s.z - 26 < Z0 + CH) this.build(s, put);
    return d;
  }
  build(s, put) {
    const { x, z, y } = s, h = (a, b, c = 0) => hashf(s.x * 7 + a, b, s.z * 3 + c);
    if (s.type === 'spawn') {
      for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) { const d = Math.hypot(a, b); if (d < 3.4 || (d < 8 && (Math.abs(a) < 1.2 || Math.abs(b) < 1.2)) || (d > 6.6 && d < 7.7)) put(x + a, y, z + b, h(a, b) < .3 ? B.ruin : B.cobble); }
      put(x, y + 1, z, B.campfire); for (const [a, b] of [[5, 5], [-5, 5], [5, -5], [-5, -5]]) { put(x + a, y + 1, z + b, B.ruin); put(x + a, y + 2, z + b, B.lantern); }
      put(x + 3, y + 1, z - 4, B.chest); put(x - 3, y + 1, z - 5, B.waystone);
    } else if (s.type === 'arena') {
      const M = { kok: [B.ruin, B.grass, B.log], sarmal: [B.sandstone, B.sand, B.sandstone], ayaz: [B.ice, B.snow, B.ice], magmor: [B.obsidian, B.basalt, B.copperplate], medusya: [B.brick, B.marsh, B.fungus], draegar: [B.marble, B.skygrass, B.marble], nihil: [B.obsidian, B.voidstone, B.voidcrystal] }[s.boss];
      const R = s.boss === 'draegar' ? 24 : 18, zr = s.boss === 'draegar' ? 9 : R;
      for (let a = -R; a <= R; a++) for (let b = -zr; b <= zr; b++) {
        const d = s.boss === 'draegar' ? Math.max(Math.abs(a), Math.abs(b) * 2.4) : Math.hypot(a, b); if (d > R) continue; const ang = Math.atan2(b, a);
        put(x + a, y, z + b, d > R - 1.6 || (d > 9 && d < 10.2) || d < 3.2 || (d < R && Math.abs(Math.sin(ang * 4)) < .9 / Math.max(1, d)) ? M[0] : M[1]); put(x + a, y - 1, z + b, M[0]);
        if (s.x < REALM) for (let q = 1; q < 9; q++) put(x + a, y + q, z + b, 0);
      }
      if (s.boss !== 'draegar') for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .39, px = Math.round(x + Math.cos(a) * (R - 1)), pz = Math.round(z + Math.sin(a) * (R - 1)), t = 3 + Math.floor(h(i, 5) * 4); for (let q = 1; q <= t; q++) for (const [e, f] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (q < t || h(i, e, f) > .5) put(px + e, y + q, pz + f, M[2]); if (i % 2) put(px, y + t + 1, pz, B.lantern); }
      put(x, y + 1, z + (s.boss === 'draegar' ? 0 : 0), B.altar);
    } else if (s.type === 'portal' || s.type === 'gate') {
      const m = s.to === 2 ? B.obsidian : s.x >= REALM * 2 ? B.obsidian : B.marble;
      for (let a = -5; a <= 5; a++) for (let b = -4; b <= 4; b++) if (Math.abs(a) + Math.abs(b) < 8) put(x + a, y, z + b, h(a, b) < .25 && s.to ? B.ruin : m);
      for (let q = 1; q <= 6; q++) for (const a of [-3, 3]) put(x + a, y + q, z, m); for (let a = -3; a <= 3; a++) put(x + a, y + 7, z, m); for (const a of [-2, 2]) put(x + a, y + 6, z, m); put(x, y + 8, z, s.to === 1 ? B.oreAmber : B.voidcrystal); put(x, y + 1, z, B.portal);
    } else if (s.type === 'way') { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) < 4) put(x + a, y, z + b, B.cobble); put(x, y + 1, z, B.waystone); }
    else if (s.type === 'cave') {
      const D = s.dir; for (let i = -1; i < 30; i++) { const by = y + 1 - Math.max(0, i - 1) * .55 | 0; for (let b = -1; b <= 1; b++) { for (let q = 0; q < 4 - (b ? 1 : 0); q++) put(x + D * i, by + q, z + b, 0); put(x + D * i, by - 1, z + b, B.cobble); if (i > 3) put(x + D * i, by + 4, z + b, B.ruin, true); } if (i > 4 && i % 7 === 0) put(x + D * i, by + 1, z - 1, B.torch); }
      for (const b of [-2, 2]) for (let q = 1; q < 5; q++) put(x + D * 2, y + q, z + b, B.ruin); for (let b = -2; b <= 2; b++) { put(x + D * 2, y + 5, z + b, B.ruin); put(x + D * 3, y + 5, z + b, B.ruin); for (let i = 3; i < 9; i++) for (let q = 1; q < 6; q++) if (Math.abs(b) === 2 || q === 5) put(x + D * i, y + q, z + b, i % 3 ? B.stone : B.ruin, true); } put(x + D, y + 3, z - 2, B.torch); put(x + D, y + 3, z + 2, B.torch);
    } else if (s.type === 'ruin') {
      for (let a = -4; a <= 4; a++) for (let b = -3; b <= 3; b++) { if (h(a, b, 9) > .25) put(x + a, y, z + b, B.ruin); if (Math.abs(a) === 4 || Math.abs(b) === 3) { const t = Math.floor(h(a >> 1, b >> 1) * 5); for (let q = 1; q <= t; q++) if (!(Math.abs(a) < 1 && b === 3)) put(x + a, y + q, z + b, B.ruin); } }
      put(x - 2, y + 1, z - 1, B.chest); put(x + 2, y + 1, z - 2, B.torch);
    }
  }
  // --- bitki ve kayalar. tür: PROPS anahtarı
  props(cx, cz) {
    const out = [], X0 = cx * CH, Z0 = cz * CH; const D = {
      0: [['oak', .021], ['birch', .007], ['rock', .006], ['rockCopper', .0028], ['bush', .012], ['berry', .005], ['flower', .05], ['tuft', .5], ['shroom', .006], ['fern', .05]],
      1: [['cactus', .009], ['palm', .006], ['rockSand', .008], ['rockAmber', .0035], ['bones', .0025], ['dry', .06]],
      2: [['pine', .024], ['rockFrost', .007], ['rockShard', .003], ['icicle', .006], ['frostfern', .07]],
      3: [['charred', .012], ['spike', .009], ['rockEmber', .0035], ['rockIron', .004], ['emberbloom', .03]],
      4: [['glowcap', .014], ['willow', .008], ['rockPrism', .0026], ['reed', .16], ['glowbud', .05], ['marshtuft', .28], ['shroom', .012]],
      5: [['skytree', .016], ['skytuft', .4], ['skybloom', .06], ['rockCloud', .008]],
      6: [['voidspire', .013], ['voidbloom', .05], ['rockPrism', .003]],
    };
    for (let lx = 0; lx < CH; lx++) for (let lz = 0; lz < CH; lz++) {
      const x = X0 + lx, z = Z0 + lz; if (!inBounds(x, z)) continue; const c = this.column(x, z); if (!c.h || c.lava || (x < REALM && c.h <= SEA)) continue;
      let near = c.site; if (x >= REALM) near = this.sites.some(s => s.x >= REALM && Math.hypot(s.x - x, s.z - z) < s.r + 1); if (near) continue; if (this.sites.some(s => s.type === 'cave' && Math.abs(z - s.z) < 4 && (x - s.x) * s.dir > -3 && (x - s.x) * s.dir < 11)) continue;
      const beach = c.h <= SEA + 1 && c.b !== 4 && c.b !== 2 && x < REALM; let q = hashf(x * 3 + 1, this.seed & 0xffff, z * 5 + 2); const f = clamp(this.c.fbm(x / 28, z / 28, 2) * 2.4 + 1, .25, 2.1);
      for (const [k, p] of beach ? [['palm', .006], ['dry', .05]] : D[c.b]) { const pp = p < .05 ? p * f : p; if (q < pp) { const g = hashf(x, 77, z); out.push({ k, x: x + .5 + (g - .5) * .5, y: c.h + 1, z: z + .5 + (hashf(z, 78, x) - .5) * .5, r: g * 6.283, s: .82 + hashf(x, 79, z) * .42, key: cellKey(x, c.h + 1, z) }); break; } q -= pp; }
    }
    return out;
  }
}
// Kaynak türleri: can, alet, ganimet, çarpışma yarıçapı. deco=true ise yürürken çiğnenir.
export const PROPS = {
  oak: { n: 'Yeşim Meşesi', hp: 5, tool: 'axe', drop: [['log', 3, 5], ['resin', 0, 2], ['apple', 0, 1]], rad: .42, tree: 1 }, birch: { n: 'Ay Huşu', hp: 4, tool: 'axe', drop: [['log', 2, 4], ['fiber', 1, 2]], rad: .34, tree: 1 },
  pine: { n: 'Kar Çamı', hp: 6, tool: 'axe', drop: [['log', 3, 6], ['resin', 1, 3]], rad: .4, tree: 1 }, palm: { n: 'Kehribar Palmiyesi', hp: 4, tool: 'axe', drop: [['log', 2, 4], ['coconut', 1, 2], ['fiber', 1, 3]], rad: .34, tree: 1 },
  cactus: { n: 'Dev Kaktüs', hp: 3, tool: 'axe', drop: [['cactusFruit', 1, 3], ['fiber', 1, 2]], rad: .45, tree: 1 }, charred: { n: 'Yanık Ağaç', hp: 4, tool: 'axe', drop: [['log', 1, 3], ['emberDust', 1, 2]], rad: .36, tree: 1 },
  willow: { n: 'Işıltı Söğüdü', hp: 6, tool: 'axe', drop: [['log', 3, 5], ['glowSpore', 1, 3]], rad: .45, tree: 1 }, glowcap: { n: 'Dev Işıklı Mantar', hp: 4, tool: 'axe', drop: [['fungus', 2, 4], ['glowSpore', 1, 3], ['mushroom', 0, 2]], rad: .45, tree: 1 },
  skytree: { n: 'Bulut Ağacı', hp: 5, tool: 'axe', drop: [['log', 2, 4], ['feather', 1, 2], ['apple', 0, 2]], rad: .36, tree: 1 }, voidspire: { n: 'Boşluk Dikiti', hp: 6, tool: 'pick', tier: 2, drop: [['prism', 0, 2], ['voidstone', 2, 4]], rad: .5 },
  rock: { n: 'Kaya', hp: 4, tool: 'pick', drop: [['stone', 3, 5], ['flint', 0, 2]], rad: .6 }, rockSand: { n: 'Kum Kayası', hp: 4, tool: 'pick', drop: [['sandstone', 3, 5], ['flint', 0, 2]], rad: .6 }, rockFrost: { n: 'Buzlu Kaya', hp: 5, tool: 'pick', drop: [['frostrock', 2, 4], ['ice', 1, 2]], rad: .6 }, rockCloud: { n: 'Mermer Kaya', hp: 4, tool: 'pick', drop: [['marble', 2, 4]], rad: .6 },
  rockCopper: { n: 'Bakırlı Kaya', hp: 5, tool: 'pick', drop: [['copperOre', 2, 4], ['stone', 1, 3]], rad: .62 }, rockIron: { n: 'Demirli Kaya', hp: 6, tool: 'pick', tier: 2, drop: [['ironOre', 2, 4], ['basalt', 1, 2]], rad: .62 }, rockAmber: { n: 'Kehribar Kayası', hp: 6, tool: 'pick', tier: 1, drop: [['amber', 2, 3], ['sandstone', 1, 2]], rad: .62 },
  rockShard: { n: 'Ayaz Kristali', hp: 7, tool: 'pick', tier: 2, drop: [['frostShard', 2, 3]], rad: .6 }, rockEmber: { n: 'Kor Kristali', hp: 7, tool: 'pick', tier: 2, drop: [['emberCore', 2, 3]], rad: .6 }, rockPrism: { n: 'Prizma Kristali', hp: 8, tool: 'pick', tier: 3, drop: [['prism', 2, 3]], rad: .6 },
  spike: { n: 'Obsidyen Diken', hp: 5, tool: 'pick', tier: 1, drop: [['obsidianShard', 1, 3], ['basalt', 1, 2]], rad: .5 }, icicle: { n: 'Buz Dikiti', hp: 2, tool: 'pick', drop: [['ice', 1, 3]], rad: .4 }, bones: { n: 'Kadim Kemik', hp: 3, tool: 'pick', drop: [['bone', 2, 4]], rad: .5 },
  bush: { n: 'Çalı', hp: 1, tool: 'any', drop: [['fiber', 2, 4], ['stick', 1, 2]], rad: 0 }, berry: { n: 'Böğürtlen', hp: 1, tool: 'any', drop: [['berry', 2, 4], ['fiber', 0, 1]], rad: 0 }, shroom: { n: 'Mantar', hp: 1, tool: 'any', drop: [['mushroom', 1, 2]], rad: 0 },
  reed: { n: 'Kamış', hp: 1, tool: 'any', drop: [['fiber', 1, 2]], rad: 0 }, glowbud: { n: 'Işık Tomurcuğu', hp: 1, tool: 'any', drop: [['glowSpore', 1, 2]], rad: 0 }, emberbloom: { n: 'Kor Çiçeği', hp: 1, tool: 'any', drop: [['emberDust', 1, 2]], rad: 0 }, frostfern: { n: 'Kırağı Eğreltisi', hp: 1, tool: 'any', drop: [['fiber', 0, 1]], rad: 0 },
  voidbloom: { n: 'Boşluk Çiçeği', hp: 1, tool: 'any', drop: [['dimDust', 0, 1]], rad: 0 }, skybloom: { n: 'Gök Çiçeği', hp: 1, tool: 'any', drop: [['fiber', 0, 1], ['feather', 0, 1]], rad: 0 }, dry: { n: 'Kuru Ot', hp: 1, tool: 'any', drop: [['fiber', 0, 1], ['stick', 0, 1]], rad: 0 }, fern: { n: 'Eğrelti', hp: 1, tool: 'any', drop: [['fiber', 0, 2]], rad: 0 }, flower: { n: 'Yaban Çiçeği', hp: 1, tool: 'any', drop: [['petal', 0, 1], ['fiber', 0, 1]], rad: 0 },
  tuft: { n: 'Çim', deco: 1, rad: 0 }, marshtuft: { n: 'Bataklık Otu', deco: 1, rad: 0 }, skytuft: { n: 'Gök Otu', deco: 1, rad: 0 },
};
export const PROP_KEYS = Object.keys(PROPS);
