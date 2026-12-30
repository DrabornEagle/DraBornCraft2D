// Sahne: çizici, güneş, gökyüzü, su, katlanan kamera ve son işlem.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { U, patch } from '../world/material.js';
import { SEA, SIZE } from '../world/gen.js';
import { clamp, lerp, damp, ease, smooth } from '../core/util.js';
export const QUALITY = {
  low: { dpr: .8, shadow: 0, bloom: false, samples: 0, radius: 3, grass: .35 }, mid: { dpr: 1.15, shadow: 1024, bloom: true, samples: 0, radius: 3, grass: .7 },
  high: { dpr: 1.6, shadow: 2048, bloom: true, samples: 4, radius: 3, grass: 1 }, ultra: { dpr: 2.2, shadow: 4096, bloom: true, samples: 4, radius: 4, grass: 1 },
};
const c = h => new THREE.Color(h);
// biyom havası: gök tepe, ufuk, sis, güneş, ortam, dağ silueti
export const MOOD = [
  { zen: c('#2f8fd0'), hor: c('#bfeee0'), fog: c('#a9ded2'), sun: c('#ffe9c4'), amb: c('#a8cfe8'), mt: c('#3d8f86'), tint: [1.06, .98, .98] }, { zen: c('#2f86b8'), hor: c('#ffd59a'), fog: c('#f3c48a'), sun: c('#ffdca0'), amb: c('#f0c9a0'), mt: c('#c47a45'), tint: [1.08, 1, .9] },
  { zen: c('#3f7ec2'), hor: c('#e6f6ff'), fog: c('#cfe6f5'), sun: c('#fff6e6'), amb: c('#b9d7f2'), mt: c('#7fa6cc'), tint: [.95, 1, 1.07] }, { zen: c('#33262b'), hor: c('#ff8a4a'), fog: c('#8a4630'), sun: c('#ffb27a'), amb: c('#e8b09c'), mt: c('#331d1e'), tint: [1.1, .97, .9] },
  { zen: c('#0c4a58'), hor: c('#7fe0c0'), fog: c('#3f9c90'), sun: c('#d9ffe0'), amb: c('#6fc4b8'), mt: c('#125a5a'), tint: [.95, 1.04, 1.02] }, { zen: c('#2a7fd6'), hor: c('#fff0d6'), fog: c('#d8ecff'), sun: c('#ffeec4'), amb: c('#8fb4dc'), mt: c('#a8c6ea'), tint: [1.03, 1.01, 1] },
  { zen: c('#03090c'), hor: c('#1b6a66'), fog: c('#0d3034'), sun: c('#c9fbee'), amb: c('#8fe0d8'), mt: c('#071a1d'), tint: [.98, 1.04, 1.03] },
];
const NIGHT = { zen: c('#050d1e'), hor: c('#1d4560'), fog: c('#12303f'), sun: c('#8fb8e6'), amb: c('#3f6688') }, DUSK = { hor: c('#ff9a5a'), fog: c('#d98a6a'), sun: c('#ffa866') };

export class Stage {
  constructor(canvas, q = 'high') {
    this.canvas = canvas; this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.info.autoReset = false; this.r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(28, 1, 1, 400); this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const s = this.sun.shadow; s.camera.near = 1; s.camera.far = 170; s.bias = -.0006; s.normalBias = .06; s.radius = 2.2; this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1.6); this.scene.add(this.hemi); this.fold = 0; this.foldT = 0; this.dur = 1.25; this.zoom = 1; this.shake = 0; this.warp = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.mood = { zen: c(0), hor: c(0), fog: c(0), sun: c(0), amb: c(0), mt: c(0), tint: new THREE.Vector3(1, 1, 1) }; this.first = true; this.boss = null; this.bossK = 0; this.yawK = 0; this.vh = 1;
    this.sky(); this.water(); this.setQuality(q); this.resize();
  }
  setQuality(q) {
    this.q = QUALITY[q] || QUALITY.high; const Q = this.q; this.sun.castShadow = !!Q.shadow; if (Q.shadow) { this.sun.shadow.mapSize.set(Q.shadow, Q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.composer?.dispose(); const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.samples }); this.composer = new EffectComposer(this.r, rt); this.composer.addPass(new RenderPass(this.scene, this.cam)); this.bloom = null; if (Q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .42, .55, 1.0); const hp = this.bloom.materialHighPassFilter; hp.fragmentShader = hp.fragmentShader.replace(/gl_FragColor = mix\(\s*outputColor, texel, alpha\s*\);/, 'texel.rgb *= min(1., 1.35 / max(max(texel.r, texel.g), max(texel.b, .001))); gl_FragColor = mix( outputColor, texel, alpha );'); /* çok parlak büyüler ekranı beyaza boğmasın */ this.composer.addPass(this.bloom); } this.final = new ShaderPass(FINAL); this.final.material.toneMapped = false; this.composer.addPass(this.final); if (this.w) this.resize();
  }
  resize() { const w = this.w = innerWidth, h = this.h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.q.dpr) * (this.scaleK || 1); this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); if (this.bloom) this.bloom.resolution.set(w * dpr / 2, h * dpr / 2); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  // --- gökyüzü: tam ekran, 2D modda dağ siluetli katmanlar
  sky() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
    this.skyM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { zen: { value: c(0) }, hor: { value: c(0) }, fog: { value: c(0) }, mt: { value: c(0) }, sunC: { value: c(0) }, side: U.uFold, t: U.uTime, cam: { value: new THREE.Vector3() }, asp: { value: 1 }, vh: { value: 10 }, day: { value: 1 }, sunP: { value: new THREE.Vector2() }, storm: { value: 0 }, realm: { value: 0 }, hy: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, .99999, 1.); }',
      fragmentShader: `precision highp float; varying vec2 p; uniform vec3 zen, hor, fog, mt, sunC, cam; uniform float side, t, asp, vh, day, storm, realm, hy; uniform vec2 sunP;
      float h(vec2 v){ return fract(sin(dot(v, vec2(127.1,311.7)))*43758.5453); } float n(vec2 v){ vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 v){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(v); v=v*2.03+7.1; a*=.5; } return s; }
      void main(){ vec2 s = vec2(p.x*asp, p.y); float y = p.y*.5+.5 - hy; vec3 col = mix(hor, zen, smoothstep(.12, 1.05, y));
        float sd = length(s - sunP); col += sunC * (exp(-sd*2.2)*.45 + smoothstep(.085,.075,sd)*2.2*(day>.5?1.:.8)); if(day < .5) col -= sunC * smoothstep(.07,.06,length(s-sunP-vec2(.035,.02)))*1.6*step(sd,.08);
        vec2 st = s*22. + cam.xy*.02; float sr = h(floor(st)); vec2 so = fract(st)-.5; col += (1.-day) * step(.965, sr) * smoothstep(.16,.0,length(so)) * (.6+.4*sin(t*3.+sr*90.)) * smoothstep(.3,.7,y);
        if(realm > 1.5){ float au = fb(vec2(s.x*1.4 + t*.05, s.y*.6 - t*.02)); col += vec3(.1,.9,.7)*pow(max(0.,sin(s.x*3.+au*7.+t*.2)),6.)*.35*au + vec3(1.,.5,.15)*pow(max(0.,sin(s.x*2.+au*9.-t*.13+2.)),9.)*.4; }
        float cl = fb(vec2(s.x*1.3 + cam.x*.006 + t*.012, s.y*2.8 + cam.y*.004)); float cm = smoothstep(.5, .78, cl + storm*.25) * smoothstep(.2,.55,y); vec3 cc = mix(mix(fog, vec3(1.), .55*day), mt*.35, storm*.8); col = mix(col, cc * (.55 + .55*smoothstep(.45,.85,cl)), cm*(.75 - .3*(1.-day)));
        for(int i=0;i<3;i++){ float fi=float(i), k=.012+fi*.012, sc=1.3+fi*.9; float x = s.x*sc + cam.x*k*sc*1.4 + fi*17.; float r = (realm > .5 ? .05 : .44) - fi*.13 + (fb(vec2(x*.9, fi*3.))-.5)*.62 + abs(n(vec2(x*2.3,fi))-.5)*.12 - (cam.y-24.)*k*.35 + hy; float m = smoothstep(r+.004, r-.004, p.y*.5+.5); vec3 mc = mix(hor, mt, .3+fi*.27) * (.78 + .22*smoothstep(r-.3, r, p.y*.5+.5)); col = mix(col, mc, m); col = mix(col, fog, m*smoothstep(r, r-.42, p.y*.5+.5)*.8); }
        vec3 iso = mix(fog*.35, fog*.8, p.y*.5+.5); if(realm > .5){ float q = fb(s*1.6 + cam.xz*.02 + t*.02); iso = mix(zen*.5, mix(hor, fog, .5), smoothstep(.3,.8,q)); } col = mix(iso, col, smoothstep(.15,.9,side)); gl_FragColor = vec4(col, 1.); }` });
    const m = new THREE.Mesh(g, this.skyM); m.frustumCulled = false; m.renderOrder = -1000; this.scene.add(m); this.skyMesh = m;
  }
  water() {
    const dummy = new THREE.DataTexture(new Uint8Array([30]), 1, 1, THREE.RedFormat); dummy.needsUpdate = true; this.wU = { tH: { value: dummy }, uVert: { value: 0 }, wA: { value: c('#0b6f8c') }, wB: { value: c('#3fd6cf') } };
    const mk = vert => { const m = new THREE.MeshStandardMaterial({ transparent: true, roughness: .12, metalness: 0, depthWrite: false, side: THREE.DoubleSide }); m.userData.k = 'w' + vert;
      return patch(m, { key: 'water', uniforms: this.wU, fpars: `uniform sampler2D tH; uniform vec3 wA, wB; float wd; float wn2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(dbcH(i),dbcH(i+vec2(1,0)),f.x),mix(dbcH(i+vec2(0,1)),dbcH(i+vec2(1,1)),f.x),f.y); }`,
        map: `{ vec2 uvh = (vW.xz)/${SIZE}.; float hh = (uvh.x<0.||uvh.y<0.||uvh.x>1.||uvh.y>1.) ? 8. : texture2D(tH, uvh).r*255.; ${vert ? `if(vW.y > ${SEA}.72 + .1*sin(vW.x*1.3+uTime*1.8) || vW.y < hh + .9 || hh > ${SEA}.) discard; wd = ${SEA}.8 - vW.y; diffuseColor.rgb = mix(wB, wA*.45, clamp(wd/7.,0.,1.)); float ca = wn2(vW.xy*1.6+uTime*.6)*wn2(vW.xy*2.3-uTime*.5); diffuseColor.rgb += ca*.35*exp(-wd*.3); diffuseColor.a = .5 + .3*clamp(wd/8.,0.,1.);` :
          `wd = ${SEA}.8 - hh; float cs = wn2(vW.xz*.9+uTime*.35)+wn2(vW.xz*1.7-uTime*.5)*.6; diffuseColor.rgb = mix(wB, wA, smoothstep(.2, 5., wd)); float ff = smoothstep(.95,.35, wd + (cs-.8)*.55); float rp = smoothstep(.06,0.,abs(fract(wd*.9 - uTime*.16 + cs*.12)-.5)-.02)*smoothstep(3.2,.8,wd); float gl2 = smoothstep(1.28,1.42,cs); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95,1.,1.), clamp(ff*.9 + rp*.4 + gl2*.35, 0., 1.)); diffuseColor.a = mix(.62, .93, smoothstep(0., 3., wd)); if(wd < -.3) discard;`} }`,
        normal: vert ? '' : `{ vec2 q = vW.xz; float e=.25; float a0=wn2(q*1.4+uTime*.7)+.5*wn2(q*3.1-uTime*.9); float ax=wn2((q+vec2(e,0.))*1.4+uTime*.7)+.5*wn2((q+vec2(e,0.))*3.1-uTime*.9); float az=wn2((q+vec2(0.,e))*1.4+uTime*.7)+.5*wn2((q+vec2(0.,e))*3.1-uTime*.9); normal = normalize((viewMatrix*vec4(normalize(vec3((a0-ax)*.55,1.,(a0-az)*.55)),0.)).xyz); }` }); };
    this.wTop = new THREE.Mesh(new THREE.PlaneGeometry(260, 260, 1, 1).rotateX(-Math.PI / 2), mk('')); this.wTop.position.y = SEA + .8; this.wTop.receiveShadow = true; this.wFront = new THREE.Mesh(new THREE.PlaneGeometry(130, 24), mk('v')); this.wFront.renderOrder = 5; this.wTop.renderOrder = 4; this.scene.add(this.wTop, this.wFront);
  }
  setFold(side) { const v = side ? 1 : 0; if (v !== this.foldT) { this.foldT = v; this.p = 0; this.from = this.fold; this.warp = 1; return true; } return false; }
  get folding() { return this.p < 1; }
  update(dt, s) { // s: {x,y,z,lane,facing,tod(0..1),biome,realm,boss,under,wet}
    U.uTime.value += dt; if (this.p < 1) { this.p = Math.min(1, this.p + dt / this.dur); this.fold = lerp(this.from, this.foldT, ease(this.p)); } else this.fold = this.foldT; const f = this.fold;
    U.uFold.value = f; U.uSide.value = smooth(.35, 1, f); U.uBend.value = this.p < 1 ? Math.sin(Math.PI * this.p) : 0; U.uLane.value = damp(U.uLane.value, s.lane, this.first ? 999 : 12, dt); U.uHero.value.set(s.x, s.y, s.z); U.uCut.value = 1 - f; this.warp = this.p < 1 ? Math.sin(Math.PI * this.p) : damp(this.warp, 0, 6, dt);
    // kamera
    const yaw = lerp(Math.PI / 4, 0, f) + this.yawK, pitch = lerp(.64, .105, f), fov = lerp(27, 12, f), portrait = this.cam.aspect < .9 ? 1.35 : 1; this.bossK = damp(this.bossK, s.boss ? 1 : 0, 1.5, dt); let vh = lerp(13.4, 11.6, f) * portrait * this.zoom * (1 + this.bossK * (s.boss?.zoom ?? .45)); vh *= 1 + Math.sin(Math.PI * (this.p < 1 ? this.p : 0)) * .28; this.vh = this.first ? vh : damp(this.vh, vh, 5, dt);
    const t = this._t ||= new THREE.Vector3(); t.set(s.x + (s.facing || 0) * 1.2 * f, s.y + lerp(1, 2.1, f), s.z); if (s.boss) { const q = clamp(1 - (Math.hypot(s.boss.x - s.x, s.boss.z - s.z) - 14) / 16) * .46 * this.bossK; t.x = lerp(t.x, s.boss.x, q); t.z = lerp(t.z, s.boss.z, q * (1 - f)); t.y += this.bossK * (lerp(1.2, 2.6, f) + (s.boss.up || 0)); } if (this.first) this.look.copy(t); else { this.look.x = damp(this.look.x, t.x, 7, dt); this.look.z = damp(this.look.z, t.z, 7, dt); this.look.y = damp(this.look.y, t.y, 4.5, dt); }
    const d = this.vh / (2 * Math.tan(fov * Math.PI / 360)); this.dist = d; const cp = Math.cos(pitch); this.shake = damp(this.shake, 0, 5.5, dt); const k = this.shake, T = U.uTime.value * 34; const ox = (Math.sin(T) + Math.sin(T * 1.7)) * k * .16, oy = (Math.cos(T * 1.3) + Math.sin(T * 2.1)) * k * .16;
    this.cam.fov = fov; this.cam.near = Math.max(1, d - 70); this.cam.far = d + 190; this.cam.position.set(this.look.x + Math.sin(yaw) * cp * d + ox, this.look.y + Math.sin(pitch) * d + oy, this.look.z + Math.cos(yaw) * cp * d); this.cam.lookAt(this.look.x + ox, this.look.y + oy, this.look.z); if (this.warp > .01) this.cam.rotateZ(Math.sin(this.p * Math.PI * 2) * .06 * (this.foldT ? 1 : -1)); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    // gün döngüsü
    const a = (s.tod - .25) * Math.PI * 2, el = Math.sin(a), day = smooth(-.12, .16, el), dusk = smooth(.34, .02, Math.abs(el)), M = MOOD[s.biome] || MOOD[0], K = this.first ? 1 : 1 - Math.exp(-1.6 * dt), m = this.mood, X = this._c ||= c(0); const dayOnly = s.realm === 2 ? .55 : 1;
    const mixc = (key, dk) => { X.copy(NIGHT[key]).lerp(M[key], day * dayOnly); if (dk && dusk > 0) X.lerp(DUSK[key], dusk * .62); if (this.storm) X.lerp(NIGHT[key], this.storm * .55); m[key].lerp(X, K); }; mixc('zen'); mixc('hor', 1); mixc('fog', 1); mixc('sun', 1); mixc('amb'); X.copy(M.mt).multiplyScalar(lerp(.25, 1, day)); m.mt.lerp(X, K); m.tint.lerp(this._v ||= new THREE.Vector3(), 0); this._v.set(...M.tint); m.tint.lerp(this._v, K);
    const lx = Math.cos(a) * (el > 0 ? .75 : -.75), ly = Math.max(.42, Math.abs(el)); this.day = day; U.uDay.value = day; this.sun.color.copy(m.sun); this.sun.intensity = lerp(.95, 2.75, day) * (1 - .5 * dusk * (1 - day)) * (1 - (this.storm || 0) * .5); this.hemi.color.copy(m.amb); this.hemi.groundColor.copy(m.fog).multiplyScalar(.42); this.hemi.intensity = lerp(.8, 1.45, day); U.uSkyC.value.copy(m.amb); U.uFogC.value.copy(m.fog).multiplyScalar(lerp(.6, .95, day)); U.uFogD.value.set(this.q.radius * 16 * .62 * (1 + this.bossK * .2), this.q.radius * 16 * 1.02 + 6);
    const R = lerp(30, 27, f) * (1 + this.bossK * .3), sc = this.sun.shadow.camera; if (Math.abs((sc.right || 0) - R) > .5) { sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.updateProjectionMatrix(); } const tx = R * 2 / (this.q.shadow || 1024), sx = Math.round(this.look.x / tx / 4) * tx * 4, sz = Math.round(this.look.z / tx / 4) * tx * 4; this.sun.target.position.set(sx, s.y, sz); this.sun.position.set(sx + lx * 80, s.y + ly * 80, sz + 46);
    const u = this.skyM.uniforms; u.zen.value.copy(m.zen); u.hor.value.copy(m.hor); u.fog.value.copy(m.fog); u.mt.value.copy(m.mt); u.sunC.value.copy(m.sun); u.cam.value.copy(this.look); u.asp.value = this.cam.aspect; u.vh.value = this.vh; u.day.value = day; u.storm.value = this.storm || 0; u.realm.value = s.realm; u.sunP.value.set(-Math.cos(el > 0 ? a : a + Math.PI) * this.cam.aspect * .8, Math.abs(el) * .85 - .1);
    this.wTop.visible = s.realm === 0; this.wFront.visible = s.realm === 0 && f > .5; this.wTop.position.x = s.x; this.wTop.position.z = s.z; this.wFront.position.set(s.x, 10, U.uLane.value + 1.01);
    const fu = this.final.uniforms; fu.warp.value = this.warp; fu.tint.value.copy(m.tint); fu.hurt.value = damp(fu.hurt.value, s.hurt || 0, 8, dt); fu.t.value = U.uTime.value; fu.cold.value = damp(fu.cold.value, s.cold || 0, 2, dt); fu.wet.value = damp(fu.wet.value, s.inWater ? 1 : 0, 6, dt); fu.dark.value = damp(fu.dark.value, s.fade || 0, 6, dt); if (this.bloom) this.bloom.strength = .34 + (1 - day) * .14 + this.warp * .35; this.first = false;
  }
  render() { this.r.info.reset(); this.composer.render(); }
  toScreen(v, out) { out.copy(v).project(this.cam); return out; }
}
const FINAL = { name: 'DBCFinal', uniforms: { tDiffuse: { value: null }, warp: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) }, hurt: { value: 0 }, cold: { value: 0 }, wet: { value: 0 }, dark: { value: 0 }, t: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float warp, hurt, cold, wet, dark, t; uniform vec3 tint; varying vec2 vUv;
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  void main(){ vec2 p = vUv - .5; float r = length(p); vec2 uv = vUv; uv += p * warp * .10 * sin(r*18. - t*16.) * r; if(wet > .01) uv += vec2(sin(uv.y*24.+t*2.4), cos(uv.x*20.+t*2.)) * .0028 * wet;
    float ca = .0006 + warp*.012 + hurt*.004; vec3 c = vec3(texture2D(tDiffuse, uv + p*ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - p*ca).b);
    if(warp > .05){ vec3 b = vec3(0.); for(int i=1;i<6;i++) b += texture2D(tDiffuse, uv - p*warp*.045*float(i)).rgb; c = mix(c, b/5., warp*.55); }
    c *= tint; c = aces(c * .92); float l = dot(c, vec3(.3,.59,.11)); c = mix(vec3(l), c, .9); c = mix(c, c*c*(3.-2.*c), .22);
    c *= 1. - smoothstep(.35, .95, r) * .42; c = mix(c, vec3(.75,.05,.03), hurt * smoothstep(.2, .75, r) * .75); c = mix(c, vec3(.75,.92,1.), cold * smoothstep(.38,.8,r) * .55); c = mix(c, c*vec3(.45,.85,1.), wet*.6); c *= 1. - dark;
    c = mix(12.92*c, 1.055*pow(max(c,vec3(0.)), vec3(1./2.4)) - .055, step(.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453) - .5) / 255.; gl_FragColor = vec4(c, 1.); }` };
