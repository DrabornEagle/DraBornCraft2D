// Yama listesi: launcher'ın güvendiği özetler dosyalarla birebir aynı olmalı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const tool = new URL('../tools/manifest.mjs', import.meta.url).pathname, sha = b => createHash('sha256').update(b).digest('hex');
const make = files => { const d = mkdtempSync(join(tmpdir(), 'dbc-')); for (const [p, v] of Object.entries(files)) { mkdirSync(join(d, p, '..'), { recursive: true }); writeFileSync(join(d, p), v); } return d; };
const run = d => { execFileSync(process.execPath, [tool, d]); return JSON.parse(readFileSync(join(d, 'manifest.json'), 'utf8')); };

test('Yama listesi her dosyanın özetini ve boyunu doğru yazar, doku paketini ayırır', () => {
  const d = make({ 'index.html': '<html><body>x</body></html>', 'a/b.js': 'let a=1', 'packs/fhd/1.bin': 'doku' });
  try {
    const m = run(d); assert.deepEqual(m.files.map(f => f.p).sort(), ['a/b.js', 'index.html']); assert.equal(m.pack.n, 1);
    for (const f of m.files) { const b = readFileSync(join(d, f.p)); assert.equal(f.h, sha(b), f.p); assert.equal(f.s, b.length); }
    assert.ok(readFileSync(join(d, 'index.html'), 'utf8').includes(`__BUILD="${m.build}"`)); assert.equal(m.size, m.files.reduce((a, f) => a + f.s, 0));
  } finally { rmSync(d, { recursive: true }); }
});

test('İçerik aynıysa yapı numarası değişmez, tek harf değişince değişir', () => {
  const d = make({ 'index.html': '<html><body>x</body></html>', 'a.js': '1' });
  try { const a = run(d).build; assert.equal(run(d).build, a); writeFileSync(join(d, 'a.js'), '2'); assert.notEqual(run(d).build, a); } finally { rmSync(d, { recursive: true }); }
});
