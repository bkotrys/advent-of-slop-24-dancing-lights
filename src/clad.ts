import * as THREE from 'three';
import { air, scans } from './sdf';

/** Clouds of noise that repeat: broad in red, finer in green, blue and alpha. Cheaper to look up than to compute. */
export const cloudy = ((): THREE.DataTexture => {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let c = 0; c < 4; c++) {
    const v = new Float32Array(n * n); let sum = 0;
    for (let o = 0, cells = 4 << c, a = 1; o < 5 && cells <= 128; o++, cells *= 2, a *= 0.52) {
      const g = Float32Array.from({ length: cells * cells }, () => Math.random()); sum += a;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x / n) * cells, w = (y / n) * cells, i = Math.floor(u), j = Math.floor(w), f = u - i, h = w - j, s = f * f * (3 - 2 * f), t = h * h * (3 - 2 * h), at = (p: number, q: number): number => g[(q % cells) * cells + (p % cells)]!;
        v[y * n + x]! += a * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t); }
    }
    let lo = 9, hi = -9; for (const q of v) { lo = Math.min(lo, q); hi = Math.max(hi, q); }
    v.forEach((q, i) => { d[i * 4 + c] = Math.round(((q - lo) / (hi - lo)) * 255); });
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
})();

export type Clad = {
  /** Which scan, and how many metres one picture of it covers. */
  scan: string; size: number; deep?: number; rough?: number; metal?: number;
  /** How much of the scan's own light and dark, and of its own colour, comes through the paint. */
  contrast?: number; own?: number;
  /** Plaster that has come off the bricks in places. */
  broken?: boolean; double?: boolean;
  /** Wet from the rain: tops shine, and the foot of the wall is dark. */
  rain?: number;
};

/** A slope read from a picture, laid on whatever surface the picture lies on. */
export const bend = /* glsl */ `
  vec3 leaned(vec3 N, vec2 s, vec2 gx, vec2 gy, vec3 way){
    vec3 q0 = dFdx(way), q1 = dFdy(way), a = cross(q1, N), b = cross(N, q0);
    vec3 T = a * gx.x + b * gy.x, B = a * gx.y + b * gy.y; float det = max(dot(T, T), dot(B, B));
    return det == 0. ? N : normalize(N + (T * s.x + B * s.y) * inversesqrt(det)); }`;

export const clad = (o: Clad): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 1, metalness: o.metal ?? 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  const f = (v: number): string => v.toFixed(4), rain = o.rain ?? 0.6;
  m.onBeforeCompile = (s) => {
    const of = (n: string): { d: THREE.Texture; n: THREE.Texture } => scans[n]!;
    Object.assign(s.uniforms, { tCol: { value: of(o.scan).d }, tRel: { value: of(o.scan).n }, tCloud: { value: cloudy } });
    if (o.broken) Object.assign(s.uniforms, { tBrick: { value: of('brick').d }, tBrickRel: { value: of('brick').n }, tWorn: { value: of('worn').d } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLoc; varying vec3 vLoc, vAt, vUp;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvUp = mat3(modelMatrix) * objectNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = aLoc; vAt = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLoc, vAt, vUp; uniform sampler2D tCol, tRel, tCloud${o.broken ? ', tBrick, tBrickRel, tWorn' : ''};${bend}\nfloat gRough; vec2 gLean, gGx, gGy;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 lx = dFdx(vLoc), ly = dFdy(vLoc), fn = abs(cross(lx, ly)); vec2 uv;
        if (fn.x > fn.y && fn.x > fn.z) { uv = vLoc.zy; gGx = lx.zy; gGy = ly.zy; } else if (fn.y > fn.z) { uv = vLoc.xz; gGx = lx.xz; gGy = ly.xz; } else { uv = vLoc.xy; gGx = lx.xy; gGy = ly.xy; }
        const float k = ${f(1 / o.size)}; vec3 raw = textureGrad(tCol, uv * k, gGx * k, gGy * k).rgb, rel = textureGrad(tRel, uv * k, gGx * k, gGy * k).xyz, mean = textureLod(tCol, vec2(.5), 12.).rgb;
        vec3 ratio = raw / max(mean, .02); float light = dot(ratio, vec3(.33)); vec2 wide = vec2(vAt.x + vAt.z * .7, vAt.y);
        vec4 big = texture2D(tCloud, wide * .045), mid = texture2D(tCloud, wide * .21);
        gLean = (rel.xy * 2. - 1.) * ${f(o.deep ?? 1)}; gRough = rel.z;
        diffuseColor.rgb *= pow(clamp(mix(vec3(light), ratio, ${f(o.own ?? 0.35)}), .04, 3.5), vec3(${f(o.contrast ?? 1)}));
        ${o.broken ? /* glsl */ `
        // Old stains that the painter went over, and the places where the plaster has let go of the wall.
        vec3 worn = textureGrad(tWorn, uv * .37 + .2, gGx * .37, gGy * .37).rgb / max(textureLod(tWorn, vec2(.5), 12.).rgb, .02); diffuseColor.rgb *= mix(1., clamp(worn.g, .4, 1.4), .45) * (.72 + .55 * big.g);
        float low = exp(-max(0., vAt.y - .1) * 1.15), hurt = mid.r * .55 + big.b * .45 + low * .30 + .06 * (mid.a - .5) + (light - 1.) * .05, gone = smoothstep(.700, .713, hurt), lip = smoothstep(.668, .703, hurt) * (1. - gone);
        if (gone > 0.) { const float b = .5; vec3 clay = textureGrad(tBrick, uv * b, gGx * b, gGy * b).rgb, br = textureGrad(tBrickRel, uv * b, gGx * b, gGy * b).xyz;
          diffuseColor.rgb = mix(diffuseColor.rgb, (clay * 2.1 + .016) * (.45 + .55 * smoothstep(.700, .745, hurt)), gone); gLean = mix(gLean, (br.xy * 2. - 1.) * 1.5, gone); gRough = mix(gRough, br.z, gone); }
        { vec2 e = vec2(dFdx(hurt), dFdy(hurt)); float w = abs(e.x) + abs(e.y) + 1e-5; vec2 inv = vec2(dot(e, vec2(gGx.x, gGy.x)), dot(e, vec2(gGx.y, gGy.y))) / w; gLean += lip * normalize(inv + 1e-5) * .55; diffuseColor.rgb *= 1. + .35 * lip; }` : ''}
        { float foot = exp(-max(0., vAt.y) * 2.6), run = texture2D(tCloud, vec2(wide.x * .55, vAt.y * .06)).g, face = 1. - abs(vUp.y), damp = clamp(foot * (.35 + 1.2 * mid.g), 0., 1.);
          diffuseColor.rgb *= mix(1., .40, damp * ${f(Math.min(1, rain * 1.4))}) * mix(1., .74 + .42 * smoothstep(.3, .62, run), face * .55) * (.86 + .28 * mid.b);
          // Moss where it is always wet, and water on whatever looks up.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.028, .040, .012), smoothstep(.60, .85, foot * .55 + mid.b * .55) * .55 * ${f(rain)});
          float top = smoothstep(.5, .95, vUp.y); gRough = clamp(mix(gRough, gRough * .42, clamp(damp + top * (.45 + mid.r * .8), 0., 1.) * ${f(rain)}), .07, 1.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * gRough, .06, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = leaned(normal, gLean, gGx, gGy, -vViewPosition);');
  };
  const key = `clad${JSON.stringify(o)}`; m.customProgramCacheKey = () => key;
  return m;
};

// ---- Scanned models ----
type Head = Record<string, { n: number; i: number; lo: number[]; hi: number[]; ta: number; tb: number }>;
const kept = new Map<string, THREE.BufferGeometry>();
export const props = async (url: string): Promise<void> => {
  const all = await (await fetch(url)).arrayBuffer(), size = new DataView(all).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, size))) as Head; let at = 4 + size;
  const next = <T>(make: new (b: ArrayBuffer, o: number, n: number) => T, n: number, bytes: number): T => { const a = new make(all, at, n); at += Math.ceil((n * bytes) / 4) * 4; return a; };
  for (const [name, h] of Object.entries(head)) {
    const p = next(Uint16Array, h.n * 3, 2), n = next(Int8Array, h.n * 3, 1), t = next(Uint16Array, h.n * 2, 2), i = h.n > 65535 ? next(Uint32Array, h.i, 4) : next(Uint16Array, h.i, 2), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (x, k) => h.lo[k % 3]! + (x / 65535) * (h.hi[k % 3]! - h.lo[k % 3]!)), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(t, (x, k) => { const q = h.ta + (x / 65535) * (h.tb - h.ta); return k % 2 ? 1 - q : q; }), 2)); g.setIndex(new THREE.BufferAttribute(i, 1)); kept.set(name, g);
  }
};
export const prop = (name: string): THREE.BufferGeometry => kept.get(name)!;

export type Leaf = { scan: string; tint?: number; rough?: number; metal?: number; cut?: boolean; /** How far the wind moves it, for each metre above its foot. */ wind?: number; /** Light that comes through from the other side. */ thin?: number; deep?: number };
/** Leaves, blades and scanned things: colour, slope and either a cut-out or a roughness, by their own coordinates. */
export const scanned = (o: Leaf): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ color: o.tint ?? 0xffffff, roughness: o.rough ?? 1, metalness: o.metal ?? 0, side: o.cut ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: Boolean(o.cut) });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tCol: { value: scans[o.scan]!.d }, tRel: { value: scans[o.scan]!.n } }, air);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPic; uniform float uLife;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvPic = uv;${o.wind ? /* glsl */ `
      #ifdef USE_INSTANCING
      { vec3 foot = instanceMatrix[3].xyz; float up = max(0., position.y), a = uLife * 1.25 + foot.x * .7 + foot.z * .4; transformed.xz += ${o.wind.toFixed(4)} * up * vec2(sin(a) + .4 * sin(a * 3.1 + position.x * 9.), .6 * sin(a * .83 + 1.)); }
      #endif` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vPic; uniform sampler2D tCol, tRel;${bend}\nvec3 gRel;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ngRel = texture2D(tRel, vPic).xyz; diffuseColor.rgb *= texture2D(tCol, vPic).rgb;
        ${o.cut ? 'float cut = (gRel.z - .45) / max(fwidth(gRel.z), .08) + .5; if (cut < .05) discard; diffuseColor.a = clamp(cut, 0., 1.);' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${o.cut ? 'roughness' : 'clamp(roughness * gRel.z, .06, 1.)'};`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = leaned(normal, (gRel.xy * 2. - 1.) * ${(o.deep ?? 1).toFixed(2)}, dFdx(vPic), dFdy(vPic), -vViewPosition);`);
    if (o.thin) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );',
      `vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );\n irradiance += directLight.color * max(0., -dot(geometryNormal, directLight.direction)) * vec3(.9, 1., .35) * ${o.thin.toFixed(2)};`));
  };
  const key = `leaf${JSON.stringify(o)}`; m.customProgramCacheKey = () => key;
  return m;
};

/** The shade of something cut out of a card. */
export const shadeOf = (scan: string): THREE.MeshDepthMaterial => {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.tRel = { value: scans[scan]!.n }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPic;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPic = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPic; uniform sampler2D tRel;').replace('#include <map_fragment>', 'if (texture2D(tRel, vPic).z < .45) discard;'); };
  m.customProgramCacheKey = () => `shade${scan}`;
  return m;
};
