// Dünya malzemeleri: ortak ışık listesi, 2D kesit, katlanma bükülmesi, HD doku dizisi.
import * as THREE from 'three';
import { LAYERS, TIGHT } from './blocks.js';
export const NL = 14;
export const U = {                                            // bütün malzemelerin paylaştığı değerler
  uTime: { value: 0 }, uLane: { value: 0 }, uFold: { value: 0 }, uBend: { value: 0 }, uSide: { value: 0 }, uHero: { value: new THREE.Vector3() }, uCut: { value: 0 },
  uL: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, .001)) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, uLN: { value: 0 },
  uSkyC: { value: new THREE.Color(1, 1, 1) }, uFogC: { value: new THREE.Color(.5, .7, .8) }, uDay: { value: 1 }, uFogD: { value: new THREE.Vector2(60, 130) }, uWind: { value: 1 }, uWet: { value: 0 }, uAmb: { value: 1 }, uPull: { value: new THREE.Vector4(0, 0, 0, 0) },
};
const VPARS = `
uniform float uBend, uSide; uniform vec3 uHero; uniform float uLane; uniform vec4 uPull; uniform float uTime; varying vec3 vW; varying float vDz;
vec3 dbcBend(vec3 w){ float d = uLane + .5 - w.z; vDz = d;
  float k = max(0., abs(d) - 1.5); w.y += uBend * k * k * .018 * (d > 0. ? 1. : -1.4); w.z += uBend * k * .22 * (d>0.?1.:-1.); w.y -= uSide * max(0., d - 16.) * max(0., d - 16.) * .022;
  if(uPull.w > .001){ vec3 q = uPull.xyz - w; float r = length(q.xz); float f = uPull.w * exp(-r*r*.004); w.y += f * (1.2 + .5 * sin(uTime*6. + r)); w.xz += normalize(q.xz + .001) * f * .8; }
  return w; }
`;
const FPARS = `
uniform float uDay, uFold, uSide, uLane, uTime, uLN, uWet, uAmb, uCut; uniform vec3 uHero, uSkyC, uFogC; uniform vec2 uFogD; uniform vec4 uL[${NL}]; uniform vec3 uLC[${NL}]; varying vec3 vW; varying float vDz;
float dbcH(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void dbcClip(){ if(uFold > .001 && vDz < -.51){ float n = dbcH(floor(vW.xy*3.) + floor(vW.z)); float t = uFold*1.25 - .12*n + (-vDz)*.004; if(t > .55) discard; }
  if(uCut > .01){ vec3 v = normalize(cameraPosition - uHero); vec3 q = vW - (uHero + vec3(0.,.9,0.)); float a = dot(q, v); float r = length(q - v*a); if(a > 1.6 && r < 2.3 && dbcH(gl_FragCoord.xy) < uCut * smoothstep(2.3, 1.2, r) * .8) discard; } }
vec3 dbcLights(vec3 n){ vec3 s = vec3(0.); for(int i=0;i<${NL};i++){ if(float(i) >= uLN) break; vec3 d = uL[i].xyz - vW; float r = length(d); float a = max(0., 1. - r / uL[i].w); a *= a; s += uLC[i] * a * (.35 + .65 * max(0., dot(n, d / (r + .001)))); } return s; }
vec3 dbcFog(vec3 c){ float d = distance(cameraPosition, vW); float f = smoothstep(uFogD.x, uFogD.y, distance(vW.xz, uHero.xz)); c = mix(c, uFogC, f * .96); float z = max(0., vDz - 1.); return mix(c, uFogC, uSide * (1. - exp(-z * .03)) * .78); }
`;
export function patch(mat, o = {}) {
  mat.customProgramCacheKey = () => 'dbc' + (o.key || '') + (mat.userData.k || '');
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {}, mat.userData.u || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS + (o.vpars || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''))
      .replace('#include <project_vertex>', `vec4 dW = vec4(transformed, 1.);
#ifdef USE_INSTANCING
 dW = instanceMatrix * dW;
#endif
 dW = modelMatrix * dW; ${o.vworld || ''} dW.xyz = dbcBend(dW.xyz); vW = dW.xyz; vec4 mvPosition = viewMatrix * dW; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS + (o.fpars || ''))
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n dbcClip();')
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (o.map || ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.normal || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.emissive || ''))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 { float sk = 1.; ${o.sky || ''} vec3 wn = normalize((vec4(normal, 0.) * viewMatrix).xyz); reflectedLight.directDiffuse *= sk; reflectedLight.directSpecular *= sk; reflectedLight.indirectDiffuse *= mix(.05, 1., sk) * uAmb; reflectedLight.indirectSpecular *= sk;
   reflectedLight.directDiffuse += dbcLights(wn) * diffuseColor.rgb * mix(1., .3, sk * uDay); ${o.after || ''} }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = dbcFog(outgoingLight);\n#include <opaque_fragment>');
    o.hook?.(s);
  };
  return mat;
}
// gölge haritası için aynı kesit: ön taraftaki gizli dünya gölge düşürmesin
export function depthMat(o = {}) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, alphaTest: o.map ? .4 : 0, map: o.map || null });
  m.customProgramCacheKey = () => 'dbcd' + (o.key || '');
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; varying float vZz;\n' + (o.vpars || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || '')).replace('#include <project_vertex>', `vec4 dW = vec4(transformed,1.);
#ifdef USE_INSTANCING
 dW = instanceMatrix * dW;
#endif
 dW = modelMatrix * dW; ${o.vworld || ''} vZz = dW.z; vec4 mvPosition = viewMatrix * dW; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFold, uLane; varying float vZz;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(uFold > .5 && vZz > uLane + 1.02) discard;'); };
  return m;
}

export function terrainMaterial(tex) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, metalness: 0 });
  const uniforms = { tA: tex.uA ||= { value: tex.albedo }, tN: tex.uN ||= { value: tex.normal }, uNrm: { value: 1 } };
  const tight = LAYERS.map((_, i) => i).filter(i => TIGHT.has(i));
  const wn = 'vec3 N0 = vF < .5 ? vec3(1,0,0) : vF < 1.5 ? vec3(-1,0,0) : vF < 2.5 ? vec3(0,1,0) : vF < 3.5 ? vec3(0,-1,0) : vF < 4.5 ? vec3(0,0,1) : vec3(0,0,-1);';
  patch(mat, {
    key: 'ter', uniforms,
    vpars: 'attribute vec4 aD, aE; attribute float aF; varying vec4 vD; varying vec4 vE; varying float vF;',
    vert: `vD = aD; vE = aE; vF = aF; vec3 fn = aF < .5 ? vec3(1,0,0) : aF < 1.5 ? vec3(-1,0,0) : aF < 2.5 ? vec3(0,1,0) : aF < 3.5 ? vec3(0,-1,0) : aF < 4.5 ? vec3(0,0,1) : vec3(0,0,-1);`,
    fpars: `precision highp sampler2DArray; uniform sampler2DArray tA, tN; uniform float uNrm; varying vec4 vD; varying vec4 vE; varying float vF; vec4 gN; float gEm; float gCap;
      float scl(float l){ return (${tight.map(i => `abs(l-${i}.)<.5`).join('||')}) ? .5 : .25; }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(dbcH(i),dbcH(i+vec2(1,0)),f.x),mix(dbcH(i+vec2(0,1)),dbcH(i+vec2(1,1)),f.x),f.y); }`,
    map: `vec2 q = vF < 1.5 ? vec2(vF<.5?-vW.z:vW.z, vW.y) : vF < 3.5 ? vec2(vW.x, -vW.z) : vec2(vF<4.5?vW.x:-vW.x, vW.y);
      float l0 = floor(vD.x + .5), l1 = floor(vD.y + .5); vec2 uv0 = q * scl(l0); uv0.y = -uv0.y; vec4 A = texture(tA, vec3(uv0, l0)); gN = texture(tN, vec3(uv0, l0)); gCap = 0.;
      if(l1 < 254.){ float edge = vE.w - (1. - .26 - .3 * vn(vec2(q.x * 3.1, 7.)) - .12 * vn(vec2(q.x * 9., 3.))); gCap = smoothstep(-.015, .03, edge); vec2 uv1 = q * .25; vec4 C = texture(tA, vec3(uv1, l1)); A.rgb *= 1. - .5 * smoothstep(-.16, 0., edge) * (1. - gCap); A = mix(A, C, gCap); gN = mix(gN, texture(tN, vec3(uv1, l1)), gCap); }
      gEm = smoothstep(.85, .98, gN.b); float big = vn(vW.xz * .07 + vW.y * .05); A.rgb *= .84 + .32 * big; diffuseColor.rgb = A.rgb * A.rgb * (A.rgb * .305306 + .682171) + A.rgb * .012522;
      vec2 e = vE.zw; float bit = floor(vD.z + .5); vec2 bv = vec2(0.); float bw = .1; if(mod(bit, 2.) > .5) bv.x += smoothstep(1.-bw, 1., e.x); if(mod(floor(bit/2.), 2.) > .5) bv.x -= smoothstep(bw, 0., e.x); if(mod(floor(bit/4.), 2.) > .5) bv.y += smoothstep(1.-bw, 1., e.y); if(mod(floor(bit/8.), 2.) > .5) bv.y -= smoothstep(bw, 0., e.y);
      float rim = max(abs(bv.x), abs(bv.y)); diffuseColor.rgb *= 1. + rim * .28;`,
    rough: 'roughnessFactor = clamp(gN.b / .8, .05, 1.); roughnessFactor = mix(roughnessFactor, .18, uWet * step(1.5, vF) * step(vF, 2.5) * .8); diffuseColor.rgb *= 1. - uWet * .25;',
    normal: `{ ${wn} vec3 T = vF < .5 ? vec3(0,0,-1) : vF < 1.5 ? vec3(0,0,1) : vF < 3.5 ? vec3(1,0,0) : vF < 4.5 ? vec3(1,0,0) : vec3(-1,0,0); vec3 Bt = vF < 1.5 || vF > 3.5 ? vec3(0,1,0) : vF < 2.5 ? vec3(0,0,-1) : vec3(0,0,1);
      vec2 nn = (gN.xy * 2. - 1.) * uNrm; nn.y = -nn.y; vec3 w = normalize(N0 + T * (nn.x + bv.x * .9) + Bt * (nn.y + bv.y * .9)); normal = normalize((viewMatrix * vec4(w, 0.)).xyz); }`,
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * gEm * (2.4 + .7 * sin(uTime * 1.7 + vW.x * .6 + vW.z * .4));',
    sky: 'sk = vE.y; float aoV = mix(.38, 1., vE.x);', after: 'reflectedLight.indirectDiffuse *= aoV; reflectedLight.directDiffuse *= mix(.72, 1., aoV);',
    hook: s => { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = aF < .5 ? vec3(1,0,0) : aF < 1.5 ? vec3(-1,0,0) : aF < 2.5 ? vec3(0,1,0) : aF < 3.5 ? vec3(0,-1,0) : aF < 4.5 ? vec3(0,0,1) : vec3(0,0,-1);'); },
  });
  mat.userData.uniforms = uniforms; return mat;
}
export function terrainGeometry(b, y0 = 0) {
  const g = new THREE.BufferGeometry(), n = b.n, f = new Uint8Array(n * 4), p = b.p; for (let i = 0; i < n; i++) f[i * 4] = p[i * 4 + 3];
  g.setAttribute('position', new THREE.BufferAttribute(p, 4)); g.setAttribute('aF', new THREE.BufferAttribute(f, 4)); g.setAttribute('aD', new THREE.BufferAttribute(b.d, 4)); g.setAttribute('aE', new THREE.BufferAttribute(b.e, 4, true)); g.setIndex(new THREE.BufferAttribute(b.i, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, 32, 8), 36); return g;
}
