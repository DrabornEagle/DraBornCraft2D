// HD ve Full HD doku dizileri. Full HD paket isteğe bağlı iner, Cache Storage içinde kalır.
import * as THREE from 'three';
import { LAYERS } from './blocks.js';
import { packBase } from '../core/env.js';
const CACHE = 'dbc2d-fhd-1';
export const fhd = {
  async ready() { try { const c = await caches.open(CACHE); return (await c.keys()).length >= LAYERS.length * 2; } catch { return false; } },
  async download(onp) {
    const c = await caches.open(CACHE), files = LAYERS.flatMap(n => [`${n}.webp`, `${n}_n.webp`]); let done = 0, bytes = 0; const q = [...files];
    const run = async () => { while (q.length) { const f = q.shift(), key = '/fhd/' + f; if (!await c.match(key)) { let r; for (let t = 0; t < 4; t++) { try { r = await fetch(packBase() + f); if (r.ok) break; } catch { /* yeniden dene */ } await new Promise(s => setTimeout(s, 700 * 2 ** t)); } if (!r?.ok) throw new Error('Doku indirilemedi: ' + f); const b = await r.blob(); bytes += b.size; await c.put(key, new Response(b)); } onp?.(++done / files.length, bytes); } };
    await Promise.all([run(), run(), run(), run()]);
  },
  async remove() { await caches.delete(CACHE); },
  async get(f) { const c = await caches.open(CACHE), r = await c.match('/fhd/' + f); return r && r.blob(); },
};
export async function loadTextures(renderer, { full = false, mobile = false, onProgress } = {}) {
  const gl = renderer.getContext(), aniso = gl.getExtension('EXT_texture_filter_anisotropic'), S = full ? 1024 : 512; let done = 0;
  const make = async (suffix, size) => {
    const t = gl.createTexture(), levels = Math.log2(size) + 1; gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, size, size, LAYERS.length);
    const q = LAYERS.map((n, i) => [n, i]);
    const run = async () => { while (q.length) { const [n, i] = q.shift(); let blob = full ? await fhd.get(n + suffix + '.webp') : null; if (!blob) blob = await (await fetch(`tex/hd/${n}${suffix}.webp`)).blob();
      const im = await createImageBitmap(blob, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close(); onProgress?.(++done / (LAYERS.length * 2)); } };
    await Promise.all([run(), run(), run(), run()]);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, mobile ? 2 : 8); const e = new THREE.ExternalTexture(t); return e;
  };
  const albedo = await make('', S), normal = await make('_n', full && mobile ? 512 : S); renderer.resetState(); return { albedo, normal, dispose() { gl.deleteTexture(albedo.sourceTexture); gl.deleteTexture(normal.sourceTexture); } };
}
