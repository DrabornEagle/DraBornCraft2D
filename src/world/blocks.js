// Blok tablosu. Katman numaraları public/tex/order.json ile aynı sıradadır.
export const LAYERS = ['grass', 'dirt', 'stone', 'ruin', 'sand', 'sandstone', 'snow', 'ice', 'frostrock', 'basalt', 'lava', 'ash', 'marsh', 'mud', 'fungus',
  'voidstone', 'voidcrystal', 'plank', 'bark', 'brick', 'skygrass', 'marble', 'cobble', 'obsidian', 'copper', 'tile',
  'oreCopper', 'oreIron', 'oreAmber', 'oreFrost', 'oreEmber', 'orePrism', 'leaf'];
const L = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
// 1/karo boyu: 4 blokta bir (0) ya da 2 blokta bir (1) tekrar eden dokular
export const TIGHT = new Set(['ruin', 'plank', 'brick', 'copper', 'tile', 'bark', 'cobble', 'marble'].map(n => L[n]));
export const B = {}; export const BLOCKS = [];
const def = (id, key, name, side, cap, hard, tool, tier = 0, extra = {}) => {
  B[key] = id; BLOCKS[id] = { id, key, name, side: L[side], cap: cap ? L[cap] : 255, hard, tool, tier, solid: true, light: 0, drop: key, ...extra };
};
BLOCKS[0] = { id: 0, key: 'air', solid: false }; B.air = 0;
def(1, 'grass', 'Yeşim Çimi', 'dirt', 'grass', .5, 'shovel', 0, { drop: 'dirt' });
def(2, 'dirt', 'Toprak', 'dirt', 0, .5, 'shovel');
def(3, 'stone', 'Taş', 'stone', 0, 1.3, 'pick');
def(4, 'ruin', 'Yosunlu Kalıntı', 'ruin', 0, 1.8, 'pick');
def(5, 'sand', 'Kehribar Kumu', 'sand', 0, .4, 'shovel');
def(6, 'sandstone', 'Kum Taşı', 'sandstone', 0, 1.2, 'pick');
def(7, 'snow', 'Kar', 'frostrock', 'snow', .5, 'shovel', 0, { drop: 'snowball' });
def(8, 'ice', 'Buz', 'ice', 0, .9, 'pick', 0, { slip: true });
def(9, 'frostrock', 'Ayaz Kayası', 'frostrock', 0, 1.7, 'pick', 1);
def(10, 'basalt', 'Bazalt', 'basalt', 0, 1.9, 'pick', 1);
def(11, 'lava', 'Kor Kabuğu', 'lava', 0, 2.4, 'pick', 2, { light: 1, hot: true, lc: [1, .42, .1] });
def(12, 'ash', 'Kül', 'basalt', 'ash', .5, 'shovel');
def(13, 'marsh', 'Işıltı Yosunu', 'mud', 'marsh', .5, 'shovel', 0, { drop: 'mud' });
def(14, 'mud', 'Çamur', 'mud', 0, .5, 'shovel');
def(15, 'fungus', 'Mantar Eti', 'fungus', 0, .7, 'axe');
def(16, 'voidstone', 'Boşluk Taşı', 'voidstone', 0, 2.4, 'pick', 2);
def(17, 'voidcrystal', 'Boyut Kristali', 'voidcrystal', 0, 2.2, 'pick', 2, { light: .8, lc: [.2, 1, .85] });
def(18, 'plank', 'Kalas', 'plank', 0, .9, 'axe');
def(19, 'log', 'Kütük', 'bark', 0, 1, 'axe');
def(20, 'brick', 'Taş Tuğla', 'brick', 0, 1.7, 'pick');
def(21, 'skygrass', 'Gök Çimi', 'sandstone', 'skygrass', .5, 'shovel', 0, { drop: 'dirt' });
def(22, 'marble', 'Gök Mermeri', 'marble', 0, 1.6, 'pick');
def(23, 'cobble', 'Moloz Taş', 'cobble', 0, 1.2, 'pick');
def(24, 'obsidian', 'Obsidyen', 'obsidian', 0, 4, 'pick', 3);
def(25, 'copperplate', 'Bakır Levha', 'copper', 0, 2, 'pick');
def(26, 'tile', 'Mercan Kiremit', 'tile', 0, 1.2, 'pick');
def(27, 'oreCopper', 'Bakır Damarı', 'oreCopper', 0, 1.8, 'pick', 1, { drop: 'copperOre' });
def(28, 'oreIron', 'Demir Damarı', 'oreIron', 0, 2.2, 'pick', 2, { drop: 'ironOre' });
def(29, 'oreAmber', 'Kehribar Damarı', 'oreAmber', 0, 2, 'pick', 1, { drop: 'amber', light: .45, lc: [1, .65, .15] });
def(30, 'oreFrost', 'Ayaz Damarı', 'oreFrost', 0, 2.6, 'pick', 3, { drop: 'frostShard', light: .45, lc: [.35, .8, 1] });
def(31, 'oreEmber', 'Kor Damarı', 'oreEmber', 0, 2.8, 'pick', 3, { drop: 'emberCore', light: .6, lc: [1, .4, .1] });
def(32, 'orePrism', 'Prizma Damarı', 'orePrism', 0, 3, 'pick', 3, { drop: 'prism', light: .6, lc: [.3, 1, .8] });
def(33, 'leaf', 'Yaprak Blok', 'leaf', 0, .3, 'axe');
def(34, 'bedrock', 'Dünya Kökü', 'obsidian', 0, 1e9, 'pick', 99);
// 40+: kendi modeli olan nesneler (ağ örgüsüne girmez)
const obj = (id, key, name, hard, tool, extra) => def(id, key, name, 'plank', 0, hard, tool, 0, { solid: false, object: true, ...extra });
obj(40, 'torch', 'Meşale', .1, 'axe', { light: 1, lc: [1, .62, .25], r: 9 });
obj(41, 'bench', 'Çalışma Tezgâhı', 1, 'axe', { solid: true, use: 'craft', station: 'bench' });
obj(42, 'furnace', 'Ergitme Ocağı', 1.5, 'pick', { solid: true, use: 'craft', station: 'furnace', light: .8, lc: [1, .45, .12], r: 6 });
obj(43, 'chest', 'Sandık', 1, 'axe', { solid: true, use: 'chest' });
obj(44, 'bed', 'Yatak', 1, 'axe', { use: 'bed' });
obj(45, 'campfire', 'Kamp Ateşi', .6, 'axe', { use: 'craft', station: 'campfire', light: 1, lc: [1, .5, .15], r: 11, warm: true });
obj(46, 'anvil', 'Rün Örsü', 2, 'pick', { solid: true, use: 'craft', station: 'anvil', light: .4, lc: [.3, 1, .8], r: 5 });
obj(47, 'altar', 'Koruyucu Sunağı', 1e9, 'pick', { solid: true, use: 'altar', light: .8, lc: [1, .7, .3], r: 8 });
obj(48, 'portal', 'Boyut Kapısı', 1e9, 'pick', { use: 'portal', light: 1, lc: [.25, 1, .85], r: 12 });
obj(49, 'waystone', 'Yankı Taşı', 1e9, 'pick', { solid: true, use: 'way', light: .7, lc: [.3, .9, 1], r: 8 });
obj(50, 'lantern', 'Kehribar Fener', .2, 'axe', { light: 1, lc: [1, .75, .35], r: 13 });
obj(51, 'ladder', 'Merdiven', .3, 'axe', { climb: true });
export const isSolid = new Uint8Array(256), isCube = new Uint8Array(256);
for (const b of BLOCKS) if (b) { isSolid[b.id] = b.solid ? 1 : 0; isCube[b.id] = b.solid && !b.object ? 1 : 0; }
