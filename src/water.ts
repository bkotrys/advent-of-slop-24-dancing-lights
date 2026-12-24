import * as THREE from 'three';
import { cloudy } from './clad';
import type { Dancer, Part, Scene } from './dance';
import { SOAK } from './dance';
import { clamp, step } from './rig';
import { air } from './sdf';

const N = 10, PI = Math.PI, sin = Math.sin;
/** The water in the fountain. Nobody had told it that it could do more than fall. */
export class Fountain implements Dancer {
  readonly name = 'fountain'; readonly part: Part = 'harp'; readonly root = new THREE.Group(); readonly spot: THREE.Vector3; soaked = 0; hooked = false; on = 0;
  private readonly high = Array.from({ length: N + 1 }, () => 0.12); private readonly v = Array.from({ length: N + 1 }, () => 0); private readonly u = { uHigh: { value: this.high }, uStir: { value: 0.2 }, uBlob: { value: 0 }, tCloud: { value: cloudy } }; private was = false; private lift = 0; private drop = 0; private y = 0.6; private readonly blob: THREE.Mesh;
  constructor(at: THREE.Vector3, readonly lamp: { x: number; y: number; z: number; color: number; power: number; reach: number }) {
    this.spot = at.clone(); this.root.position.copy(at);
    const wet = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: 0xa9cbd4, roughness: 0.07, metalness: 0, transparent: true, depthWrite: false, ...o });
    const path = /* glsl */ `uniform float uHigh[${N + 1}], uLife; attribute vec2 aJet;
      vec3 flow(float u, float id){ float h = uHigh[int(id)]; if (id > ${(N - 0.5).toFixed(1)}) return vec3(0., 1.29 + h * u, 0.); float a = id / ${N.toFixed(1)} * 6.2831853 + .2; vec3 o = vec3(cos(a), 0., sin(a)); return o * mix(1.16, .52, u) + vec3(0., .52 + 4. * h * u * (1. - u) + .08 * u * (1. - u), 0.); }`;
    // Jets.
    { const base = new THREE.CylinderGeometry(1, 1, 1, 9, 30, true).translate(0, 0.5, 0), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.getAttribute('position')); g.setAttribute('normal', base.getAttribute('normal')); g.setAttribute('aJet', new THREE.InstancedBufferAttribute(Float32Array.from({ length: (N + 1) * 2 }, (_, k) => (k % 2 ? Math.random() : k / 2)), 2)); g.instanceCount = N + 1;
      const m = wet({ color: 0xe3f1f4, roughness: 0.16, opacity: 0.95 }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.u, air);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${path} varying vec2 vRun;`).replace('#include <beginnormal_vertex>', /* glsl */ `float run = position.y, id = aJet.x; bool mid = id > ${(N - 0.5).toFixed(1)}; vec3 c0 = flow(run, id), way = normalize(flow(run + .02, id) - flow(run - .02, id) + vec3(0., 1e-4, 0.)), s1 = normalize(cross(way, vec3(.31, .05, .95))), s2 = cross(way, s1); vec3 objectNormal = normalize(s1 * normal.x + s2 * normal.z);`)
          .replace('#include <begin_vertex>', /* glsl */ `float rough = .7 + .3 * sin(run * 41. - uLife * 23. + aJet.y * 6.) + .25 * sin(run * 97. - uLife * 41.); float r = (mid ? mix(.034, .085, run * run) : mix(.017, .036, run)) * rough * smoothstep(0., .06, uHigh[int(id)] + .02); vec3 transformed = c0 + (s1 * position.x + s2 * position.z) * r; vRun = vec2(run, aJet.y);`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRun; uniform sampler2D tCloud; uniform float uLife;').replace('#include <color_fragment>', 'float tear = texture2D(tCloud, vec2(vRun.y * 3. + vUv0x, vRun.x * 1.6 - uLife * 1.9)).b; diffuseColor.a *= mix(1., smoothstep(.32, .6, tear), smoothstep(.35, .95, vRun.x));'.replace(' + vUv0x', '')).replace('#include <opaque_fragment>', 'float edge = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.); diffuseColor.a = clamp(diffuseColor.a * (.55 + .6 * edge) + dot(reflectedLight.directSpecular, vec3(.4)), 0., 1.); outgoingLight = outgoingLight * 1.5 + vec3(.012, .02, .024) * edge;\n#include <opaque_fragment>'); };
      const jets = new THREE.Mesh(g, m); jets.frustumCulled = false; jets.renderOrder = 4; this.root.add(jets); }
    // Drops, that leave the jets and fall.
    { const base = new THREE.IcosahedronGeometry(1, 1), n = 460, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.getAttribute('position')); g.setAttribute('normal', base.getAttribute('normal')); g.setAttribute('aJet', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 2 }, (_, k) => (k % 2 ? Math.random() : k % 4 ? N : Math.floor(Math.random() * N))), 2)); g.instanceCount = n;
      const m = wet({ color: 0xe3f1f4, opacity: 0.9 }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.u, air);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${path}`).replace('#include <begin_vertex>', /* glsl */ `float id = aJet.x, q = aJet.y, h = uHigh[int(id)], t = fract(uLife * (.75 + .3 * fract(q * 17.)) + q * 13.); vec3 side = vec3(sin(q * 391.), 0., cos(q * 871.)); vec3 c0;
            if (id > ${(N - 0.5).toFixed(1)}) { float up = sqrt(max(h, .001) * 19.6) * (.72 + .3 * fract(q * 7.)); c0 = vec3(0., 1.29, 0.) + side * (.22 + .5 * fract(q * 29.)) * t * (.3 + .5 * h) + vec3(0., up * t * .95 - 4.4 * t * t, 0.); } else c0 = flow(min(1., t * 1.15), id) + side * .10 * t * (.3 + h) - vec3(0., .25 * t * t * h, 0.);
            c0.y = max(c0.y, .5); vec3 transformed = c0 + position * vec3(1., 1.5, 1.) * (.006 + .013 * fract(q * 53.)) * smoothstep(.04, .16, h) * step(.51, c0.y);`); };
      const drops = new THREE.Mesh(g, m); drops.frustumCulled = false; drops.renderOrder = 5; this.root.add(drops); }
    // The surface, in the basin and in the bowl.
    { const m = wet({ color: 0x10262b, opacity: 0.86, roughness: 0.05 }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.u, air); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIn; uniform sampler2D tCloud; uniform float uLife, uStir;').replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          { float r = length(vIn.xz), ring = cos((r - .5) * 46. - uLife * 9.) * exp(-abs(r - .5) * 3.5); vec2 d = vIn.xz / max(r, .01) * ring * .55 + (texture2D(tCloud, vIn.xz * .55 + uLife * vec2(.05, .03)).bg + texture2D(tCloud, vIn.zx * .8 - uLife * vec2(.04, .06)).gb - 1.) * 1.5; normal = normalize(normal + (viewMatrix * vec4(d.x, 0., d.y, 0.)).xyz * (.12 + .5 * uStir)); }`); };
      for (const [r, y] of [[1.27, 0.52], [0.68, 1.075]] as const) { const o = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-PI / 2), m); o.position.y = y; o.receiveShadow = true; o.renderOrder = 3; this.root.add(o); } }
    // All of it at once, when it is lifted.
    { const m = wet({ opacity: 0.55, roughness: 0.03, side: THREE.FrontSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.u, air);
        s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>\nuniform float uLife, uBlob; float wob(vec3 p){ return .10 * sin(p.x * 3.1 + uLife * 4.1) * cos(p.y * 2.7 - uLife * 3.) + .07 * sin(p.z * 5.3 - uLife * 5.7 + p.x * 2.) + .035 * sin(p.y * 9. + uLife * 8.); }`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(normal - 1.1 * vec3(wob(normal + vec3(.05, 0., 0.)) - wob(normal), wob(normal + vec3(0., .05, 0.)) - wob(normal), wob(normal + vec3(0., 0., .05)) - wob(normal)) / .05);').replace('#include <begin_vertex>', 'vec3 transformed = position * (1. + wob(normal)) * uBlob;');
        s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.4); outgoingLight += vec3(.05, .12, .11) * edge; diffuseColor.a = clamp(.16 + .75 * edge + dot(reflectedLight.directSpecular, vec3(.5)), 0., 1.);\n#include <opaque_fragment>'); };
      this.blob = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 32), m); this.blob.renderOrder = 6; this.blob.visible = false; this.root.add(this.blob); }
  }
  update(dt: number, s: Scene): void {
    const near = Math.hypot(s.pool.x - this.spot.x, (s.pool.z - this.spot.z) * 0.8) < s.radius + 0.8, must = near || this.hooked || s.all > 0, b = s.beat;
    if (near) { this.soaked += dt; if (this.soaked > SOAK && !this.hooked) { this.hooked = true; s.say('ding', this.spot, { vol: 0.5 }); } }
    if (must !== this.was) { this.was = must; s.say('splash', this.spot, { vol: must ? 0.5 : 0.25, rate: must ? 1.2 : 0.8 }); }
    this.on += ((must ? 1 : 0) - this.on) * (1 - Math.exp(-dt * (must ? 7 : 4)));
    // Lifted, it is one great drop; let go, it is a wave.
    const up = near && s.hold > 0.35 ? 1 : 0; this.lift += (up - this.lift) * (1 - Math.exp(-dt * (up ? 2.4 : 14)));
    if (up) { this.drop = 0; this.y += (2.55 + 0.12 * sin(s.t * 1.8) - this.y) * (1 - Math.exp(-dt * 1.8)); } else if (this.y > 0.62) { this.drop -= 12 * dt; this.y = Math.max(0.6, this.y + this.drop * dt); if (this.y <= 0.6) { s.say('splash', this.spot, { vol: 1, rate: 0.8 }); s.puff(new THREE.Vector3(this.spot.x, 0.6, this.spot.z + 0.6), 14); this.v.forEach((_, i) => { this.v[i] = 9; }); } }
    const big = up || this.y > 0.75 ? 1 : 0; this.u.uBlob.value += (big - this.u.uBlob.value) * (1 - Math.exp(-dt * (big ? 3 : 20))); this.blob.visible = this.u.uBlob.value > 0.03; this.blob.position.y = this.y;
    const part = Math.floor(b / 8) % 4, u = b - Math.floor(b), beat = Math.floor(b);
    for (let i = 0; i <= N; i++) {
      let h = i === N ? 0.10 : 0.05;
      if (i === N) h += this.on * (part === 3 ? 0.4 + 1.3 * Math.exp(-(b % 2) * 1.6) : 0.65 + 0.6 * Math.exp(-u * 2.4)); else h += this.on * (part === 0 ? 0.12 + 0.85 * Math.max(0, sin((b * 0.5 - i / N) * 2 * PI)) ** 2 : part === 1 ? ((beat + i) % 2 ? 0.95 : 0.15) * (0.4 + 0.6 * Math.exp(-u * 2)) + 0.06 : part === 2 ? 0.25 + 0.8 * Math.abs(sin(PI * b * 0.5 + (Math.abs(i - N / 2) / N) * PI)) : 0.15 + 0.85 * Math.exp(-(b % 2) * 1.8));
      h *= 1 - big; const w = i === N ? 13 : 16; for (let left = dt; left > 1e-5; left -= 1 / 120) { const q = Math.min(left, 1 / 120); this.v[i]! += ((h - this.high[i]!) * w * w - this.v[i]! * w * 1.1) * q; this.high[i] = clamp(this.high[i]! + this.v[i]! * q, 0, 2.6); } }
    this.u.uStir.value += ((0.15 + 0.85 * this.on) - this.u.uStir.value) * Math.min(1, dt * 3);
    Object.assign(this.lamp, { power: 13 * this.on * (0.55 + 0.45 * Math.exp(-u * 2.5)) * step(0, 0.1, this.on), color: [0x35d6ff, 0xff5fa8, 0xffc24a, 0x6dff9a][Math.floor(b / 2) % 4] });
  }
}
