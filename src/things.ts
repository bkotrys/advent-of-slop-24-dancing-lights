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
