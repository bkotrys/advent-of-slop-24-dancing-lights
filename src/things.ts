import * as THREE from 'three';
import type { Dancer, Part, Scene } from './dance';
import { SOAK } from './dance';
import { Kit } from './kit';
import type { P3 } from './rig';
import { clamp, step } from './rig';
import { egg, named, noise, rod, sculpt, smax, smin, solid } from './sdf';
import type { Paint } from './sdf';

type Rgb = [number, number, number];
const PI = Math.PI, sin = Math.sin;
/** A stiff thing that has never danced before: it can hop, lean, turn and flap. */
class Thing {
  readonly root = new THREE.Group(); readonly body = new THREE.Group(); readonly lid = new THREE.Group();
  readonly home = new THREE.Vector3(); yaw = 0;
  private v = [0, 0, 0, 0, 0, 0]; private s = [0, 0, 0, 0, 0, 0]; high = 0; private fall = 0; private spin = 0; tumble = 0;
  constructor(at: P3, yaw = 0) { this.home.set(...at); this.yaw = yaw; this.root.position.copy(this.home); this.root.rotation.y = yaw; this.root.add(this.body); this.body.add(this.lid); }
  /** Hop, lean aside, lean forward, turn, lid, squash. */
  go(dt: number, to: number[], lift: number, s: Scene, name: string): void {
    for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); for (let i = 0; i < 6; i++) { const w = i === 4 ? 34 : i === 5 ? 40 : 26; this.v[i]! += ((to[i]! - this.s[i]!) * w * w * 0.6 - this.v[i]! * w * (i === 5 ? 0.35 : 0.8)) * h; this.s[i]! += this.v[i]! * h; } }
    if (lift > 0) { this.high += (lift - this.high) * (1 - Math.exp(-dt * 2)); this.fall = 0; this.spin += dt * 1.6; }
    else if (this.high > 0) { this.fall -= 13 * dt; this.high += this.fall * dt; if (this.high <= 0) { this.high = 0; s.say(name, this.root.position, { vol: 0.9 }); s.puff(this.root.position, 9); this.v[5] = -7; this.tumble = 1; } }
    this.spin *= lift > 0 ? 1 : Math.exp(-dt * 4); this.tumble = Math.max(0, this.tumble - dt * 0.9);
    const k = step(0.15, 0.6, this.tumble), q = 1 + clamp(this.s[5]!, -0.3, 0.4);
    this.root.position.set(this.home.x, this.home.y + Math.max(0, this.s[0]!) + this.high, this.home.z);
    this.body.rotation.set(this.s[2]! + k * 0.3 + 0.5 * sin(this.spin), this.s[3]! + this.spin, this.s[1]! + k * 1.2 + 0.4 * sin(this.spin * 1.3));
    this.body.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q)); this.lid.rotation.x = this.s[4]!;
  }
}

/** Some of them together, who agreed on the steps beforehand. */
export class Troupe implements Dancer {
  soaked = 0; hooked = false; on = 0; readonly spot = new THREE.Vector3(); readonly root = new THREE.Group();
  private readonly own: number[]; private readonly was: boolean[]; private gone = 0; private readonly from: THREE.Vector3[];
  constructor(readonly name: string, readonly part: Part, readonly things: Thing[], private readonly wide: number, private readonly step_: (b: number, i: number, n: number, on: number) => number[], private readonly sound: { up: string; land: string }, private readonly liftable = true, private readonly party?: P3[]) {
    things.forEach((t) => { this.root.add(t.root); this.spot.add(t.home); }); this.spot.divideScalar(things.length); this.own = things.map(() => 0); this.from = things.map((t) => t.home.clone()); this.was = things.map(() => false);
  }
  update(dt: number, s: Scene): void {
    let best = 0;
    if (s.all > 0 && this.party && this.gone < 1) { this.gone = Math.min(1, this.gone + dt / 6.2); this.spot.set(0, 0, 0); this.things.forEach((t, i) => { t.home.copy(this.from[i]!).lerp(new THREE.Vector3(...this.party![i]!), step(0, 1, this.gone)); this.spot.addScaledVector(t.home, 1 / this.things.length); }); }
    const near = this.things.map((t) => Math.hypot(s.pool.x - t.home.x, (s.pool.z - Math.max(-6, t.home.z)) * 0.8) < s.radius + this.wide);
    if (near.some(Boolean)) { this.soaked += dt; if (this.soaked > SOAK && !this.hooked) { this.hooked = true; s.say('ding', this.spot, { vol: 0.5 }); } }
    this.things.forEach((t, i) => {
      const must = near[i]! || this.hooked || s.all > 0;
      if (must !== this.was[i]) { this.was[i] = must; s.say(this.sound.up, t.root.position, { vol: must ? 0.5 : 0.3, rate: 1 + 0.08 * i, delay: must ? 0 : 0.1 }); }
      this.own[i]! += ((must ? 1 : 0) - this.own[i]!) * (1 - Math.exp(-dt * (must ? 14 : 9))); best = Math.max(best, this.own[i]!);
      t.go(dt, this.step_(s.beat, i, this.things.length, this.own[i]!).map((v) => v * (this.own[i]! > 0.02 ? 1 : 0)), this.liftable && near[i] && s.hold > 0.35 ? 1.3 + 0.35 * sin(s.t * 1.7 + i * 2) : 0, s, this.sound.land);
    });
    this.on = best;
  }
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
const glaze = (roughness = 0.22): THREE.MeshPhysicalMaterial => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness, clearcoat: 0.7, clearcoatRoughness: 0.12 });

// ---- Gnomes ----
const gnome = (i: number): THREE.Mesh => named(`gnome${i}`, () => {
  const red: Rgb = ([[0.5, 0.03, 0.025], [0.04, 0.16, 0.36], [0.06, 0.26, 0.09]] as Rgb[])[i % 3]!, coat: Rgb = ([[0.05, 0.13, 0.34], [0.46, 0.05, 0.03], [0.5, 0.3, 0.04]] as Rgb[])[i % 3]!, bend = [0.05, -0.04, 0.02][i % 3]!;
  const paint: Paint = (x, y, z) => { const chip = noise(x * 60, y * 60, z * 60) + 0.5 * noise(x * 130, y * 130, z * 130), a = Math.abs(x); if (chip > 0.93) return [0.45, 0.4, 0.33]; if (y < 0.055) return [0.05, 0.045, 0.04]; if (y > 0.335 + 0.1 * Math.max(0, -z) - 0.02 * step(0, 0.08, z)) return red; const f = Math.hypot(a * 1.05, y - 0.292, z - 0.075); if (Math.hypot(x, y - 0.287, z - 0.103) < 0.026) return [0.66, 0.27, 0.2]; if (z > 0.03 && y > 0.29 && f < 0.06) return Math.hypot(a - 0.026, y - 0.312, z - 0.083) < 0.0085 ? [0.01, 0.01, 0.012] : [0.64, 0.36, 0.26]; const beard = z > 0.02 && y > 0.15 + a * 0.6 && y < 0.31 && a < 0.082; if (beard) return times([0.7, 0.68, 0.62], 0.85 + 0.2 * sin(x * 420 + y * 60)); if (y < 0.115) return [0.09, 0.07, 0.05]; if (Math.abs(y - 0.135) < 0.0125) return z > 0.06 && a < 0.02 ? [0.65, 0.45, 0.1] : [0.035, 0.025, 0.02]; if (Math.hypot(a - 0.1, y - 0.15, z - 0.055) < 0.032) return [0.62, 0.35, 0.25]; return coat; };
  return mesh(sculpt((x, y, z) => { const a = Math.abs(x); let d = egg(x, y, z, 0, 0.165, 0, 0.098, 0.115, 0.088); d = smin(d, rod(a, y, z, 0.04, 0.03, 0.0, 0.035, 0.042, 0.1, 0, 0.045), 0.03); d = smin(d, egg(a, y, z, 0.045, 0.028, 0.035, 0.034, 0.03, 0.055), 0.015); d = smin(d, egg(x, y, z, 0, 0.29, 0.01, 0.074, 0.07, 0.07), 0.03);
    d = smin(d, smax(egg(x, y, z, 0, 0.225, 0.062, 0.068, 0.095, 0.042), y - 0.315, 0.01) + 0.003 * sin(x * 260 + y * 50), 0.012); d = smin(d, egg(x, y, z, 0, 0.287, 0.098, 0.018, 0.016, 0.02), 0.006); d = smin(d, rod(a, y, z, 0.075, 0.225, 0, 0.034, 0.102, 0.165, 0.045, 0.028), 0.015); d = smin(d, egg(a, y, z, 0.1, 0.15, 0.057, 0.025, 0.024, 0.024), 0.01);
    const t = clamp((y - 0.33) / 0.24); d = smin(d, smin(rod(x, y, z, 0, 0.338, 0.0, 0.079, bend * 0.4, 0.44, -0.01, 0.047), rod(x, y, z, bend * 0.4, 0.44, -0.01, 0.047, bend, 0.57, -0.03 + 0.02 * t, 0.009), 0.02), 0.012); return smax(d, 0.002 - y, 0.004); }, [-0.15, -0.005, -0.12], [0.15, 0.6, 0.14], 0.0056, paint, 0.03), glaze(0.3));
});
const times = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
export const gnomes = (): Troupe => {
  const list = ([[-9.25, 0.0, -2.55, 0.35], [-8.75, 0.0, -2.15, 0.1], [-8.2, 0.0, -2.4, -0.25]] as const).map(([x, y, z, r], i) => { const t = new Thing([x, y, z], r); t.body.add(gnome(i)); t.root.scale.setScalar(1.15); return t; });
  return new Troupe('gnomes', 'bells', list, 0.1, (b, i) => { const c = b * 2 + i * 0.66, u = c - Math.floor(c), hop = 0.16 * sin(PI * u), wave = Math.floor(b / 4) % 2; return [hop, (Math.floor(c) % 2 ? 0.3 : -0.3), wave ? 0.2 * sin(PI * b) : 0, wave ? Math.floor(b * 1) * PI * 0.5 : 0, 0, 0.22 * (0.5 - Math.abs(0.5 - u)) - 0.05]; }, { up: 'clink', land: 'clink' }, true, [[0.95, 0, 1.15], [1.6, 0, 1.4], [2.25, 0, 1.2]]);
};

// ---- Bins ----
export const bins = (): Troupe => {
  const zinc = new THREE.MeshStandardMaterial({ color: 0x8b9194, metalness: 0.85, roughness: 0.42 }); zinc.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; float bh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float bn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(bh(i), bh(i+vec3(1,0,0)), f.x), mix(bh(i+vec3(0,1,0)), bh(i+vec3(1,1,0)), f.x), f.y), mix(mix(bh(i+vec3(0,0,1)), bh(i+vec3(1,0,1)), f.x), mix(bh(i+vec3(0,1,1)), bh(i+vec3(1,1,1)), f.x), f.y), f.z); } float rust;`).replace('#include <color_fragment>', '#include <color_fragment>\n{ float a = bn(vAt * vec3(9., 3., 9.)) * .6 + bn(vAt * 37.) * .4; rust = smoothstep(.56, .72, a + .16 * smoothstep(.12, .0, vAt.y)); vec3 v = floor(vAt * 60. + bn(vAt * 24.) * 3.); diffuseColor.rgb *= .75 + .4 * bh(v); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .075, .03) * (.6 + .8 * bn(vAt * 90.)), rust); }').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + .2 * bn(vAt * 14.), .92, rust);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - rust;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(bn(vAt * 8.) - .5, bn(vAt * 8. + 5.) - .5, bn(vAt * 8. + 9.) - .5, 0.)).xyz * .28);'); };
  const list = ([[10.35, 0.1, -5.62, 0.2, 1], [11.05, 0.1, -5.5, -0.3, 0.92], [11.75, 0.1, -5.72, 0.5, 1.06]] as const).map(([x, y, z, r, k]) => {
    const t = new Thing([x, y, z], r); t.root.scale.setScalar(k);
    const line: [number, number][] = [[0, 0.015], [0.21, 0.015], [0.225, 0], [0.232, 0.02], [0.235, 0.05]]; for (let i = 0; i <= 26; i++) { const u = i / 26; line.push([0.236 + 0.045 * u, 0.06 + u * 0.62]); } line.push([0.292, 0.69], [0.3, 0.7], [0.29, 0.712], [0.275, 0.7], [0.23, 0.05], [0, 0.04]);
    const g = new THREE.LatheGeometry(line.map(([a, b]) => new THREE.Vector2(a, b)), 72), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const q = p.getX(i), y1 = p.getY(i), w = p.getZ(i), l = Math.hypot(q, w), a = Math.atan2(q, w); if (y1 > 0.1 && y1 < 0.64 && l > 0.2) { const rib = 0.0085 * Math.max(0, Math.cos(a * 18)) * step(0.1, 0.14, y1) * step(0.64, 0.6, y1) - 0.02 * Math.max(0, noise(a * 1.4 + x * 7, y1 * 4, x)); p.setXYZ(i, q * (1 + rib / l), y1, w * (1 + rib / l)); } } g.computeVertexNormals(); t.body.add(mesh(g, zinc));
    for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(0.055, 0.009, 8, 20, PI), zinc); h.position.set(s * 0.285, 0.5, 0); h.rotation.set(PI, PI / 2, 0); t.body.add(h); }
    // The lid opens at the back, like a mouth.
    const lid = mesh(new THREE.LatheGeometry([[0, 0.085], [0.12, 0.078], [0.22, 0.05], [0.29, 0.012], [0.312, 0.006], [0.316, -0.03], [0.306, -0.03], [0.302, 0], [0, 0.07]].map(([a, b]) => new THREE.Vector2(a, b)), 48), zinc), knob = mesh(new THREE.TorusGeometry(0.045, 0.01, 8, 20, PI), zinc); knob.position.y = 0.08; t.lid.position.set(0, 0.712, -0.3); lid.position.z = knob.position.z = 0.3; t.lid.add(lid, knob); return t; });
  return new Troupe('bins', 'drums', list, 0.15, (b, i, _n, on) => { const c = b + (i === 1 ? 0.5 : 0), u = c - Math.floor(c), hop = 0.2 * sin(PI * step(0, 0.7, u)) * (i === 2 ? 0.7 : 1), clap = i === 2 ? Math.abs(sin(PI * b * 2)) : step(0, 0.25, u) * step(0.8, 0.35, u); return [hop, 0.2 * sin(PI * b + i), 0.12 * sin(PI * b * 0.5 + i), 0.5 * sin(PI * b * 0.5 + i * 2), -1.15 * clap * on, 0.24 * sin(PI * step(0, 0.7, u)) - 0.08]; }, { up: 'clang', land: 'clang' }, true, [[7.0, 0, -2.6], [7.75, 0, -2.35], [8.5, 0, -2.6]]);
};

// ---- Toilets ----
export const toilets = (): Troupe => {
  const china = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }), chrome = new THREE.MeshStandardMaterial({ color: 0xd4d8dc, metalness: 1, roughness: 0.12 });
  const bowl = named('toilet', () => sculpt((x, y, z) => { const v = clamp(y / 0.4), w = 0.1 + 0.085 * step(0.25, 1, v), l = 0.13 + 0.1 * step(0.2, 1, v); let d = (Math.hypot(x / w, (z - 0.06 * v) / l) - 1) * 0.12; d = smax(d, y - 0.4, 0.03); d = smax(d, 0.001 - y, 0.01); d = smin(d, smax(egg(x, y, z, 0, 0.02, 0, 0.135, 0.04, 0.19), 0.001 - y, 0.006), 0.04); d = smax(d, -egg(x, y, z, 0, 0.42, 0.07, 0.135, 0.2, 0.175), 0.02);
    const q = [Math.abs(x) - 0.19, Math.abs(y - 0.6) - 0.165, Math.abs(z + 0.2) - 0.075]; d = smin(d, Math.hypot(Math.max(q[0]! + 0.03, 0), Math.max(q[1]! + 0.03, 0), Math.max(q[2]! + 0.03, 0)) + Math.min(0, Math.max(q[0]! + 0.03, q[1]! + 0.03, q[2]! + 0.03)) - 0.03, 0.02); d = smin(d, rod(x, y, z, 0, 0.36, -0.14, 0.085, 0, 0.46, -0.2, 0.07), 0.04); const c = [Math.abs(x) - 0.2, Math.abs(y - 0.785) - 0.016, Math.abs(z + 0.2) - 0.088]; return Math.min(d, Math.hypot(Math.max(c[0]! + 0.014, 0), Math.max(c[1]! + 0.014, 0), Math.max(c[2]! + 0.014, 0)) + Math.min(0, Math.max(c[0]! + 0.014, c[1]! + 0.014, c[2]! + 0.014)) - 0.014); }, [-0.23, -0.01, -0.31], [0.23, 0.83, 0.31], 0.0085, () => [0.8, 0.8, 0.77], 0.06));
  const seatShape = (hole: boolean): THREE.BufferGeometry => { const s = new THREE.Shape(); s.absellipse(0, 0.225, 0.172, 0.225, 0, PI * 2); if (hole) { const h = new THREE.Path(); h.absellipse(0, 0.235, 0.112, 0.155, 0, PI * 2); s.holes.push(h); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.009, bevelThickness: 0.007, bevelSegments: 4, curveSegments: 40 }); g.rotateX(PI / 2); return g; };
  const lid = seatShape(false), seat = seatShape(true), tones = [0xd8d3c6, 0xd58a93, 0x8fbfc4, 0xd8d3c6, 0x9fb98a];
  const list = tones.map((c, i) => { const t = new Thing([6.35 + i * 0.78, 0.62, -8.05], 0); const b = china.clone(); b.color.set(c); t.body.add(mesh(bowl, b)); const wood = new THREE.MeshPhysicalMaterial({ color: i % 2 ? 0xe8e4da : 0x5a2a12, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }); const s = mesh(seat, wood), l = mesh(lid, wood); s.position.set(0, 0.424, -0.135); t.body.add(s); t.lid.position.set(0, 0.452, -0.135); t.lid.add(l);
    const lever = new THREE.Group(), rod_ = mesh(new THREE.CapsuleGeometry(0.008, 0.07, 4, 10), chrome); rod_.rotation.z = PI / 2; rod_.position.x = -0.035; lever.add(rod_); lever.position.set(-0.1, 0.7, -0.115); t.body.add(lever); t.root.scale.setScalar(1.02); return t; });
  return new Troupe('toilets', 'choir', list, 0.35, (b, i, n) => { const part = Math.floor(b / 8) % 2, wave = part ? clamp(1.25 - Math.abs(((b * 1.5) % (n + 2)) - 1 - i)) : (Math.floor(b) + i) % 2 ? step(0, 0.2, b % 1) : step(0.2, 0, b % 1); return [0.1 * Math.abs(sin(PI * b)) * (part ? 0.6 : 1), 0.12 * sin(PI * b), 0, 0.35 * sin(PI * b * 0.5) * (i % 2 ? 1 : -1) * (part ? 0 : 1), -1.5 * wave, 0.14 * wave - 0.04]; }, { up: 'clack', land: 'clack' }, false);
};

// ---- Street lamps ----
/** A lamp post with a backbone. */
export class Post implements Dancer {
  readonly name = 'lamp'; readonly part: Part = 'claps'; readonly root = new THREE.Group(); readonly spot: THREE.Vector3; soaked = 0; hooked = false; on = 0;
  private readonly bend = { uBend: { value: new THREE.Vector4() } }; private readonly v = new THREE.Vector4(); private was = false; private flicker = 1; private readonly bulb: THREE.MeshBasicMaterial;
  constructor(at: P3, private readonly light: THREE.PointLight, private readonly glow: THREE.Vector3) {
    this.spot = new THREE.Vector3(...at); this.root.position.copy(this.spot);
    const bent = (m: THREE.Material): THREE.Material => { const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old.call(m, s, r); Object.assign(s.uniforms, this.bend); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uBend;\nvec3 bendAt(vec3 p){ float u = p.y / 3.5, a = uBend.x * u + uBend.z * sin(u * 6.2832), b = uBend.y * u; vec2 o = vec2(uBend.x * u * u * 1.75 + uBend.z * .55 * (1. - cos(u * 6.2832)), uBend.y * u * u * 1.75); p.y *= 1. - .10 * (uBend.x * uBend.x + uBend.y * uBend.y) * u - .06 * abs(uBend.z) + uBend.w * u; return vec3(p.x * cos(a) + o.x, p.y - p.x * sin(a) - p.z * sin(b), p.z * cos(b) + o.y); }').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = bendAt(transformed);'); }; const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `bent${key}`; return m; };
    const iron = bent(solid({ grain: [90, 60, 90], bump: 0.0009, roughness: 0.42, contrast: 0.5, metal: 0.8 })), kit = new Kit(), c: Rgb = [0.045, 0.055, 0.052];
    const line: [number, number][] = [[0.19, 0], [0.19, 0.06], [0.15, 0.09], [0.15, 0.3], [0.165, 0.33], [0.11, 0.42], [0.075, 0.5], [0.085, 0.54], [0.06, 0.6]]; for (let i = 1; i < 30; i++) line.push([0.06 - 0.018 * (i / 30) + (i === 14 ? 0.018 : 0), 0.6 + i * 0.076]); line.push([0.044, 2.9], [0.075, 2.93], [0.05, 2.97], [0.09, 3.03], [0.13, 3.05], [0.13, 3.07], [0, 3.07]);
    kit.turned('iron', 0, 0, 0, line, c, 20); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) kit.bar('iron', [s * i * 0.045, 2.72, 0], [s * (i + 1) * 0.045, 2.72, 0], 0.014, c, 0.014, 8);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, b = [Math.cos(a), Math.sin(a)] as const; kit.bar('iron', [b[0] * 0.115, 3.06, b[1] * 0.115], [b[0] * 0.165, 3.4, b[1] * 0.165], 0.009, c, 0.009, 6); } kit.turned('iron', 0, 0, 0, [[0.19, 3.39], [0.2, 3.41], [0.15, 3.47], [0.07, 3.54], [0.05, 3.57], [0.03, 3.6], [0.035, 3.63], [0, 3.68]], c, 6); kit.finish(this.root, { iron });
    const glass = mesh(new THREE.CylinderGeometry(0.158, 0.11, 0.33, 6, 1, true), bent(new THREE.MeshPhysicalMaterial({ color: 0xffdfae, transparent: true, opacity: 0.2, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false, emissive: 0xffa040, emissiveIntensity: 0.5 }))); glass.geometry.translate(0, 3.23, 0); glass.castShadow = false; this.root.add(glass);
    this.bulb = bent(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })) as THREE.MeshBasicMaterial; const b = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), this.bulb); b.geometry.translate(0, 3.2, 0); this.root.add(b);
    const d = bent(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })); this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.customDepthMaterial = d; o.frustumCulled = false; } }); this.power = light.intensity; this.shine = glow.clone(); }
  private readonly power: number; private readonly shine: THREE.Vector3;
  update(dt: number, s: Scene): void {
    const lit = Math.hypot(s.pool.x - this.spot.x, (s.pool.z - this.spot.z) * 0.7) < s.radius + 0.1, must = lit || this.hooked || s.all > 0; if (lit) { this.soaked += dt; if (this.soaked > SOAK && !this.hooked) { this.hooked = true; s.say('ding', this.spot, { vol: 0.5 }); } }
    if (must !== this.was) { this.was = must; s.say('creak', this.spot, { vol: 0.5, rate: must ? 1 : 0.8 }); }
    this.on += ((must ? 1 : 0) - this.on) * (1 - Math.exp(-dt * 6)); const b = s.beat, side = Math.floor(b / 4) % 2 ? 1 : -1, goal = new THREE.Vector4(0.62 * sin(PI * b), 0.32 * Math.max(0, sin(PI * b * 0.5)) + 0.1, 0.32 * side * sin(PI * b * 2 + 0.4) * (Math.floor(b / 8) % 2), -0.06 * Math.abs(sin(PI * b))).multiplyScalar(this.on), u = this.bend.uBend.value;
    if (lit && s.hold > 0.35) goal.set(0.2 * sin(s.t * 7), 0.12, 0.15 * sin(s.t * 9), 0.3);
    for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v.addScaledVector(goal.clone().sub(u), 330 * h).multiplyScalar(Math.exp(-11 * h)); u.addScaledVector(this.v, h); }
    const k = Math.random() < dt * 0.25 ? 0.4 : 1; this.flicker += (k - this.flicker) * Math.min(1, dt * 22); const bright = this.flicker * (1 + this.on * 0.7 * Math.exp(-(b % 1) * 4) - 0.25 * this.on);
    this.light.position.set(this.spot.x + u.x * 1.55, this.spot.y + 3.2 - 0.3 * (u.x * u.x + u.y * u.y), this.spot.z + 0.12 + u.y * 1.55); this.light.intensity = this.power * bright; this.glow.copy(this.shine).multiplyScalar(bright); this.bulb.color.setRGB(9 * bright, 5.6 * bright, 2.5 * bright); }
}

// ---- The car ----
/** A little old car on soft springs. Its bonnet is a mouth, and it knows one song. */
export class Car implements Dancer {
  readonly name = 'car'; readonly part: Part = 'horns'; readonly root = new THREE.Group(); readonly spot = new THREE.Vector3(); soaked = 0; hooked = false; on = 0;
  private readonly t: Thing; private readonly under = new THREE.Group(); private readonly wheels: THREE.Group[] = []; private readonly glass = new THREE.MeshStandardMaterial({ color: 0xfff1cf, roughness: 0.12, emissive: 0xffdf9e, emissiveIntensity: 0 }); private was = false; private gone = 0; private puffed = 0; private readonly from: THREE.Vector3;
  constructor(at: P3, yaw: number, private readonly party: P3, readonly lamp: { x: number; y: number; z: number; color: number; power: number; reach: number }) {
    this.head = yaw; const t = (this.t = new Thing(at, yaw)), R = 0.265; this.from = t.home.clone(); this.root.add(t.root); this.spot.copy(t.home); t.root.add(this.under); t.root.scale.setScalar(1.12);
    const round = (x: number, y: number, z: number, a: number, b: number, c: number, r: number): number => { const q = [Math.abs(x) - a + r, Math.abs(y) - b + r, Math.abs(z) - c + r] as const; return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(0, Math.max(...q)) - r; };
    const shell = (x: number, y: number, z: number): number => { const e = x / 1.2, a = Math.abs(x) - 0.8, w = Math.abs(z); let d = round(x, y + 0.10 * e * e - 0.57, z * (1 + 0.10 * e * e), 1.24, 0.27, 0.575, 0.2); d = smin(d, round(x + 0.12 + 0.12 * (y - 1), y - 0.98, z * (1 + 0.22 * Math.max(0, y - 0.8)), 0.64, 0.38, 0.52, 0.27), 0.09); d = smin(d, egg(a, y, w, 0, 0.42, 0.47, 0.37, 0.3, 0.17), 0.05); return smax(d, -Math.max(Math.hypot(a, y - R) - 0.315, 0.3 - w), 0.012); };
    const cream: Rgb = [0.40, 0.335, 0.215], mint: Rgb = [0.018, 0.13, 0.135], body = named('car', () => sculpt((x, y, z) => smax(shell(x, y, z), 0.2 - y, 0.02), [-1.34, 0.15, -0.72], [1.34, 1.42, 0.72], 0.0205, (x, y, z) => { const mud = step(0.42, 0.22, y + 0.05 * noise(x * 8, y * 8, z * 8)), c = y > 0.83 + 0.02 * Math.cos(x * 1.4) || (Math.abs(z) > 0.3 && y < 0.5) ? cream : mint; return [c[0] * (1 - mud * 0.7), c[1] * (1 - mud * 0.74), c[2] * (1 - mud * 0.8)]; }, 0.05));
    const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05 }), chrome = new THREE.MeshStandardMaterial({ color: 0xdadde0, metalness: 1, roughness: 0.13 }), pane = new THREE.MeshPhysicalMaterial({ color: 0x0b1114, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 }), black = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a0505, roughness: 0.6 });
    t.body.add(mesh(body, paint));
    /** Where a straight line from outside meets the shell. */
    const hit = (o: P3, d: P3): P3 => { const p: P3 = [...o]; for (let i = 0; i < 90; i++) { const v = shell(...p); if (v < 0.0008) break; for (const k of [0, 1, 2] as const) p[k] += d[k] * Math.max(0.0008, v * 0.8); } return p; };
    const patch = (at_: (u: number, v: number) => [P3, P3], off: number, m: THREE.Material, r = 0.35): THREE.Mesh => { const n = 16, p: number[] = [], ix: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { let u = (i / n) * 2 - 1, v = (j / n) * 2 - 1; const k = Math.max(0, Math.min(Math.abs(u), Math.abs(v)) - (1 - r)) / r; const s = 1 - 0.293 * r * k * k; u *= s; v *= s; const [o, d] = at_(u, v), q = hit(o, d); p.push(q[0] - d[0] * off, q[1] - d[1] * off, q[2] - d[2] * off); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide; return mesh(g, m); };
    for (const s of [-1, 1] as const) { t.body.add(patch((u, v) => [[0.14 + 0.24 * u - 0.05 * v, 1.06 + 0.145 * v, s], [0, 0, -s]], 0.005, pane), patch((u, v) => [[-0.42 + 0.22 * u + 0.05 * v, 1.06 + 0.145 * v, s], [0, 0, -s]], 0.005, pane)); }
    t.body.add(patch((u, v) => [[1.3, 1.07 + 0.155 * v, 0.37 * u], [-1, 0, 0]], 0.005, pane, 0.4), patch((u, v) => [[-1.3, 1.08 + 0.13 * v, 0.33 * u], [1, 0, 0]], 0.005, pane, 0.4), patch((u, v) => [[0.86 + 0.23 * u, 1.6, 0.34 * v], [0, -1, 0]], 0.003, dark, 0.5));
    const line = (list: [P3, P3][], r: number, m: THREE.Material): void => { t.body.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(list.map(([o, d]) => new THREE.Vector3(...hit(o, d)))), 50, r, 6), m)); }, along_ = (n: number, f: (u: number) => [P3, P3]): [P3, P3][] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    for (const s of [-1, 1] as const) { line(along_(20, (u) => [[-1.12 + 2.24 * u, 0.735, s], [0, 0, -s]]), 0.0085, chrome); for (const x of [0.44, -0.16]) line(along_(10, (u) => [[x - 0.03 * u, 0.40 + 0.5 * u, s], [0, 0, -s]]), 0.0035, black); const h = mesh(new THREE.CapsuleGeometry(0.009, 0.085, 4, 10), chrome), q = hit([-0.05, 0.8, s], [0, 0, -s]); h.rotation.z = PI / 2; h.position.set(q[0], q[1], q[2] + s * 0.018); t.body.add(h);
      const m = mesh(new THREE.SphereGeometry(0.05, 18, 14), chrome); m.scale.set(0.5, 0.8, 1); const w = hit([0.46, 0.93, s], [0, 0, -s]); m.position.set(w[0], w[1] + 0.05, w[2] + s * 0.09); t.body.add(m);
      // Eyes.
      const e = hit([1.6, 0.63, s * 0.39], [-1, 0, 0]), ring = mesh(new THREE.TorusGeometry(0.098, 0.014, 10, 32), chrome), lens = mesh(new THREE.SphereGeometry(0.096, 24, 16, 0, PI * 2, 0, PI / 2), this.glass), pot = mesh(new THREE.CylinderGeometry(0.1, 0.075, 0.12, 24), paint2(cream)); ring.rotation.y = PI / 2; ring.position.set(e[0] + 0.02, e[1], e[2]); lens.scale.y = 0.45; lens.rotation.z = -PI / 2; lens.position.copy(ring.position); pot.rotation.z = -PI / 2; pot.position.set(e[0] - 0.04, e[1], e[2]); t.body.add(ring, lens, pot);
      const tail = mesh(new THREE.SphereGeometry(0.036, 14, 10), new THREE.MeshStandardMaterial({ color: 0x7a0c08, roughness: 0.2, emissive: 0xff1a08, emissiveIntensity: 0.6 })), b = hit([-1.6, 0.6, s * 0.42], [1, 0, 0]); tail.position.set(...b); t.body.add(tail);
      const bar = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.6, 0.1], [-0.52, -0.02], [-0.25, -0.065], [0.25, -0.065], [0.52, -0.02], [0.6, 0.1]].map(([z, x]) => new THREE.Vector3(s * (1.3 - x!), 0.39, z))), 40, 0.028, 10); t.body.add(mesh(bar, chrome)); }
    t.body.add(patch((u, v) => [[1.6, 0.555 + 0.115 * v, 0.23 * u], [-1, 0, 0]], 0.004, black, 0.5));
    for (let k = 0; k < 6; k++) { const q = hit([1.6, 0.47 + k * 0.034, 0], [-1, 0, 0]), b = mesh(new THREE.CapsuleGeometry(0.008, 0.30 + 0.05 * sin((k / 5) * PI), 4, 8), chrome); b.rotation.x = PI / 2; b.position.set(q[0] + 0.006, q[1], 0); t.body.add(b); }
    // A rack with somebody's holiday on it.
    for (const s of [-1, 1]) { const b = mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.9, 8), chrome); b.rotation.x = PI / 2; b.position.set(-0.12 + s * 0.3, 1.415, 0); t.body.add(b); }
    { const kit = new Kit(), tan: Rgb = [0.34, 0.17, 0.07]; kit.box('leather', -0.16, 1.51, 0.05, 0.62, 0.17, 0.4, tan, { b: 0.03 }); for (const x of [-0.34, 0.02]) kit.box('leather', x, 1.51, 0.05, 0.035, 0.18, 0.412, [0.1, 0.05, 0.03], { b: 0.008 }); kit.box('leather', -0.10, 1.66, -0.02, 0.44, 0.13, 0.32, [0.08, 0.16, 0.22], { b: 0.03, ry: 0.2 }); kit.turned('leather', 0.27, 1.43, -0.18, [[0, 0], [0.1, 0], [0.11, 0.02], [0.11, 0.2], [0, 0.21]], [0.4, 0.06, 0.05], 24); kit.finish(t.body, { leather: solid({ grain: [90, 90, 90], bump: 0.0012, roughness: 0.5, contrast: 0.6 }) }); }
    { // The bonnet, which opens at the front.
      const pivot = new THREE.Group(), m = patch((u, v) => [[0.86 + 0.26 * u, 1.6, 0.38 * v], [0, -1, 0]], 0.012, paint2(mint), 0.45), hinge = hit([0.62, 1.6, 0], [0, -1, 0]); pivot.position.set(...hinge); m.position.set(-hinge[0], -hinge[1], -hinge[2]); t.lid.position.set(0, 0, 0); pivot.rotation.order = 'YXZ'; pivot.add(m); t.body.add(pivot); this.bonnet = pivot; }
    for (const x of [-0.8, 0.8]) for (const s of [-1, 1]) { const w = new THREE.Group(), tyre = mesh(new THREE.TorusGeometry(R - 0.062, 0.062, 16, 48), black), wall = mesh(new THREE.TorusGeometry(R - 0.072, 0.024, 10, 48), new THREE.MeshStandardMaterial({ color: 0xcfc8b6, roughness: 0.7 })), hub = mesh(new THREE.LatheGeometry([[0, 0.055], [0.05, 0.05], [0.07, 0.03], [0.12, 0.034], [0.155, 0.01], [0.165, -0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 36), chrome); hub.rotation.x = s * PI / 2; hub.position.z = s * 0.02; wall.position.z = s * 0.036; w.add(tyre, wall, hub); w.position.set(x, R, s * 0.5); this.under.add(w); this.wheels.push(w); }
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  }
  private readonly bonnet: THREE.Group; private readonly head: number;
  update(dt: number, s: Scene): void {
    const t = this.t, b = s.beat; let roll = 0;
    if (s.all > 0 && this.gone < 1) { const x = t.home.x; this.gone = Math.min(1, this.gone + dt / 6.5); const u = step(0, 1, this.gone); t.home.copy(this.from).lerp(new THREE.Vector3(...this.party), u); t.home.z += 0.9 * sin(PI * u); t.yaw = this.head + (PI + 0.5 - this.head) * step(0, 0.3, this.gone); roll = Math.abs(t.home.x - x) / 0.3; this.spot.copy(t.home); }
    const near = Math.hypot(s.pool.x - t.home.x, (s.pool.z - t.home.z) * 0.8) < s.radius + 0.75, must = near || this.hooked || s.all > 0;
    if (near) { this.soaked += dt; if (this.soaked > SOAK && !this.hooked) { this.hooked = true; s.say('ding', this.spot, { vol: 0.5 }); } }
    if (must !== this.was) { this.was = must; s.say(must ? 'honk' : 'creak', this.spot, { vol: must ? 0.7 : 0.4 }); }
    this.on += ((must ? 1 : 0) - this.on) * (1 - Math.exp(-dt * (must ? 9 : 5))); const k = this.on, part = Math.floor(b / 8) % 3, u = b - Math.floor(b), hit = Math.floor(b) % 2;
    const hop = part === 1 ? 0.2 * sin(PI * step(0, 0.75, u)) : 0.09 * Math.abs(sin(PI * b)), pitch = part === 2 ? 0.17 * (hit ? 1 : -1) * step(0, 0.25, u) : 0.10 * sin(PI * b), side = part === 0 ? 0.13 * sin(PI * b * 0.5) : 0.05 * sin(PI * b);
    t.go(dt, [hop * k, pitch * k, side * k, part === 1 ? 0.12 * sin(PI * b * 0.5) * k : 0, 0, (0.07 * sin(2 * PI * b) - 0.02) * k], near && s.hold > 0.35 ? 1.15 + 0.2 * sin(s.t * 1.6) : 0, s, 'clang');
    const free = clamp(t.high * 3 + t.tumble); this.under.rotation.set(t.body.rotation.x * free, t.body.rotation.y, t.body.rotation.z * free); for (const w of this.wheels) { w.rotation.z -= roll + (t.high > 0.05 ? dt * 9 : 0); w.position.y = 0.265 - 0.10 * clamp(t.high * 4) + 0.02 * k * Math.abs(sin(PI * b)); }
    // It sings with the horn: the bonnet is up while the horn sounds.
    const c = b % 4, sing = Math.max(...([[0, 0.7], [1, 0.4], [1.5, 0.4], [2, 0.9], [3, 0.4], [3.5, 0.4]] as const).map(([a, l]) => step(a - 0.05, a + 0.08, c) * step(a + l + 0.12, a + l - 0.05, c))); this.bonnet.rotation.z = 0.62 * sing * k;
    const bright = k * (0.35 + 0.65 * (part === 2 ? Math.exp(-u * 3) : 0.5 + 0.5 * sin(PI * b))); this.glass.emissiveIntensity = 14 * bright; const ahead = new THREE.Vector3(2.2, 0.75, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw + t.body.rotation.y).add(t.root.position); Object.assign(this.lamp, { x: ahead.x, y: ahead.y, z: ahead.z, power: 16 * bright });
    this.puffed += dt; if (k > 0.5 && hit && u < 0.2 && this.puffed > 0.6) { this.puffed = 0; s.puff(new THREE.Vector3(-1.5, 0.3, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw).add(t.root.position), 4); }
  }
}
const paint2 = (c: Rgb): THREE.MeshPhysicalMaterial => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...c), roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05 });
