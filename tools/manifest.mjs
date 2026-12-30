// dist/ için yama listesi üretir. Launcher bu listeyle yalnız değişen dosyaları indirir.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
const root = new URL('..', import.meta.url).pathname, dist = process.argv[2] || join(root, 'dist'), sha = b => createHash('sha256').update(b).digest('hex');
const env = readFileSync(join(root, 'src/core/env.js'), 'utf8'), version = env.match(/VERSION = '([^']+)'/)[1], code = +env.match(/CODE = (\d+)/)[1];
const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }), rel = p => relative(dist, p).replaceAll('\\', '/');
const index = join(dist, 'index.html'), clean = readFileSync(index, 'utf8').replace(/<script>globalThis\.__BUILD="[^"]*"<\/script>/, ''); writeFileSync(index, clean);
const all = walk(dist).filter(p => !['manifest.json', '.nojekyll'].includes(rel(p))).sort(), entry = p => { const b = readFileSync(p); return { p: rel(p), h: sha(b), s: b.length }; };
const list = all.map(entry), core = list.filter(f => !f.p.startsWith('packs/')), pack = list.filter(f => f.p.startsWith('packs/')), build = sha(core.map(f => f.p + f.h).join('\n')).slice(0, 12);
writeFileSync(index, clean.replace('<body>', `<body><script>globalThis.__BUILD="${build}"</script>`)); const i = core.findIndex(f => f.p === 'index.html'); core[i] = entry(index);
const apkFile = join(root, 'apk.json'), apk = existsSync(apkFile) ? JSON.parse(readFileSync(apkFile, 'utf8')) : null;
writeFileSync(join(dist, 'manifest.json'), JSON.stringify({ game: 'DraBornCraft2D', version, code, build, at: +(process.env.BUILD_AT || Date.now()), size: core.reduce((a, f) => a + f.s, 0), pack: { n: pack.length, size: pack.reduce((a, f) => a + f.s, 0) }, apk, files: core }));
console.log(`Sürüm ${version} (${code}), yapı ${build}: ${core.length} dosya, ${(core.reduce((a, f) => a + f.s, 0) / 1048576).toFixed(1)} MB`);
