import * as THREE from 'three';
import { gaze } from './eyes';
import { strands } from './hair';
import type { Actor } from './people';
import { Person, Rig, clamp, step } from './rig';
import type { Move, P3 } from './rig';
import { egg, named, noise, rod, sculpt, smax, smin, solid } from './sdf';
import type { Paint, Sdf } from './sdf';

type Rgb = [number, number, number];
const times = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Four legs, a neck, ears that flap and a tail. The names are those of a person, so that it can stand up like one. */
const frame = (): Rig => {
  const list: ConstructorParameters<typeof Rig>[0] = [], J = (name: string, from: string | null, at: P3, tip: P3, r: number): void => { list.push({ name, from, at, tip, r }); };
  J('hips', null, [0, 1.08, -0.48], [0, 1.09, -0.2], 0.24); J('spine', 'hips', [0, 1.08, -0.1], [0, 1.07, 0.1], 0.26); J('chest', 'spine', [0, 1.06, 0.24], [0, 1.1, 0.45], 0.22);
  J('neck', 'chest', [0, 1.2, 0.52], [0, 1.36, 0.7], 0.13); J('head', 'neck', [0, 1.5, 0.84], [0, 1.4, 1.2], 0.09); J('jaw', 'head', [0, 1.4, 0.93], [0, 1.33, 1.2], 0.04);
  for (const s of [1, -1]) { const k = s > 0 ? 'L' : 'R';
    J(`arm${k}`, 'chest', [0.17 * s, 0.88, 0.35], [0.17 * s, 0.5, 0.33], 0.07); J(`fore${k}`, `arm${k}`, [0.17 * s, 0.5, 0.33], [0.17 * s, 0.1, 0.36], 0.045); J(`hand${k}`, `fore${k}`, [0.17 * s, 0.1, 0.36], [0.17 * s, 0.02, 0.39], 0.045);
    J(`thigh${k}`, 'hips', [0.16 * s, 0.98, -0.48], [0.18 * s, 0.54, -0.44], 0.1); J(`shin${k}`, `thigh${k}`, [0.18 * s, 0.54, -0.44], [0.17 * s, 0.1, -0.54], 0.05); J(`foot${k}`, `shin${k}`, [0.17 * s, 0.1, -0.54], [0.17 * s, 0.02, -0.5], 0.045);
    J(`ear${k}`, 'head', [0.105 * s, 1.52, 0.86], [0.27 * s, 1.5, 0.83], 0.03); }
  J('tail0', 'hips', [0, 1.24, -0.7], [0, 1.0, -0.78], 0.025); J('tail1', 'tail0', [0, 1.0, -0.78], [0, 0.76, -0.79], 0.02); J('tail2', 'tail1', [0, 0.76, -0.79], [0, 0.5, -0.79], 0.02);
  const rig = new Rig(list);
  for (const k of ['L', 'R']) { rig.poles.set(`arm${k}`, new THREE.Vector3(0, 0, -1)); rig.poles.set(`thigh${k}`, new THREE.Vector3(0, 0, 1)); }
  return rig;
};

class Beast extends Person {
  private readonly soft: Record<string, { x: number; z: number; vx: number; vz: number }> = {};
  private readonly seen: Record<string, THREE.Vector3> = {};
  wag = 0; private time = Math.random() * 9;
  override pose(dt: number, to: Move): void {
    super.pose(dt, to);
    this.time += dt;
    const r = this.rig, back = r.root.quaternion.clone().invert();
    // Tail and ears hang from what moves them, and come after.
    for (const [name, from, heavy, bend] of [['tail0', 'hips', 60, 1.0], ['tail1', 'tail0', 42, 0.8], ['tail2', 'tail1', 30, 0.8], ['earL', 'head', 130, 0.6], ['earR', 'head', 130, 0.6]] as const) {
      const ear = name.startsWith('ear'), up = r.turned(from), tip = r.spot(from).clone().applyQuaternion(r.root.quaternion).add(r.root.position), was = this.seen[name] ?? tip.clone(), v = tip.clone().sub(was).divideScalar(Math.max(dt, 0.004)); this.seen[name] = tip; if (v.length() > 14) v.set(0, 0, 0);
      const local = v.applyQuaternion(back).applyQuaternion(up.clone().invert()), s = (this.soft[name] ??= { x: 0, z: 0, vx: 0, vz: 0 }), down = new THREE.Vector3(0, -1, 0).applyQuaternion(back).applyQuaternion(up.clone().invert());
      const swish = ear ? 0 : (0.16 + this.wag) * Math.sin(this.time * (1.6 + this.wag * 6) - (name === 'tail1' ? 0.7 : name === 'tail2' ? 1.4 : 0));
      const gx = ear ? local.z * 0.05 : -local.z * 0.12 * bend - (name === 'tail0' ? down.z * 1.25 : down.z * 0.2), gz = ear ? (name === 'earL' ? -1 : 1) * (0.25 - down.y * 0.1 + local.y * 0.16) : local.x * 0.14 * bend + swish;
      for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); s.vx += ((gx - s.x) * heavy - s.vx * 6) * h; s.vz += ((gz - s.z) * heavy - s.vz * 6) * h; s.x = clamp(s.x + s.vx * h, -1.7, 1.7); s.z = clamp(s.z + s.vz * h, -1.5, 1.5); }
      r.set(name, up.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(s.x, 0, s.z))));
    }
  }
}

export type Animal = Actor & { person: Person };
const NECK: P3 = [0, 1.5, 0.84];

export const beast = (kind: 'cow' | 'sheep'): Animal => named(kind, () => {
  const rig = frame(), cow = kind === 'cow', wool = !cow, person = new Beast(rig, 1);
  const hide = solid({ grain: [90, 60, 90], bump: 0.0012, roughness: 0.78, contrast: 0.4 }), bare = solid({ grain: [200, 180, 200], bump: 0.0008, roughness: 0.42, contrast: 0.35, flesh: 1 });
  const patch = (x: number, y: number, z: number): number => step(-0.02, 0.05, noise(x * 2.1 + 3.4, y * 2.1 + 1, z * 2.1 + 5) + 0.3 * noise(x * 5, y * 5, z * 5));
  const legs = (a: number, y: number, z: number, fat: number): number => {
    let d = smin(rod(a, y, z, 0.17, 0.92, 0.34, 0.105 * fat, 0.17, 0.5, 0.33, 0.056), rod(a, y, z, 0.17, 0.5, 0.33, 0.056, 0.17, 0.12, 0.355, 0.04), 0.04); d = smin(d, egg(a, y, z, 0.17, 0.49, 0.345, 0.055, 0.06, 0.055), 0.03);
    let h = smin(rod(a, y, z, 0.15, 0.98, -0.47, 0.17 * fat, 0.18, 0.56, -0.45, 0.075), rod(a, y, z, 0.18, 0.54, -0.45, 0.064, 0.17, 0.12, -0.535, 0.041), 0.05); h = smin(h, egg(a, y, z, 0.18, 0.52, -0.49, 0.045, 0.06, 0.05), 0.03); d = Math.min(d, h);
    for (const hz of [0.375, -0.52]) { const hoof = smax(smin(egg(a, y, z, 0.17, 0.05, hz, 0.062, 0.07, 0.07), egg(a, y, z, 0.17, 0.1, hz - 0.015, 0.047, 0.04, 0.05), 0.02), 0.004 - y, 0.004); d = smin(d, smax(hoof, -(Math.abs(a - 0.17) - 0.005 + (z < hz ? 1 : 0)), 0.006), 0.012); }
    return d; };
  const body: Sdf = cow ? (x, y, z) => { const a = Math.abs(x);
    let d = egg(x, y, z, 0, 1.0, -0.06, 0.285, 0.31, 0.6); d = smin(d, egg(x, y, z, 0, 1.12, -0.5, 0.235, 0.19, 0.22), 0.1); d = smin(d, egg(x, y, z, 0, 1.06, 0.34, 0.2, 0.28, 0.22), 0.12); d = smin(d, egg(a, y, z, 0.13, 1.23, -0.52, 0.055, 0.05, 0.08), 0.06);
    d = smin(d, rod(x, y, z, 0, 1.12, 0.42, 0.185, 0, 1.45, 0.8, 0.105), 0.1); d = smin(d, rod(x, y, z, 0, 0.93, 0.5, 0.05, 0, 1.22, 0.78, 0.035), 0.1); d = smin(d, legs(a, y, z, 1), 0.07);
    d = smin(d, egg(x, y, z, 0, 0.71, -0.3, 0.135, 0.1, 0.15), 0.04); for (const q of [-0.36, -0.235]) d = smin(d, rod(a, y, z, 0.055, 0.64, q, 0.021, 0.062, 0.565, q, 0.014), 0.018);
    d = smin(d, smin(rod(x, y, z, 0, 1.24, -0.68, 0.034, 0, 1.0, -0.78, 0.021), rod(x, y, z, 0, 1.0, -0.78, 0.021, 0, 0.6, -0.79, 0.016), 0.02), 0.03);
    return d + 0.006 * noise(x * 9, y * 9, z * 9) + 0.0045 * Math.sin(z * 62) * step(0.9, 1.1, y) * step(0.12, 0.2, a) * step(0.3, 0.15, Math.abs(z)); }
    : (x, y, z) => { const a = Math.abs(x); let d = egg(x, y, z, 0, 1.0, -0.08, 0.36, 0.36, 0.62); d = smin(d, egg(x, y, z, 0, 1.12, 0.42, 0.24, 0.27, 0.24), 0.16); d = smin(d, rod(x, y, z, 0, 1.2, 0.5, 0.17, 0, 1.44, 0.76, 0.125), 0.1); d += 0.03 * noise(x * 9, y * 9, z * 9) + 0.014 * noise(x * 19, y * 19, z * 19); d = Math.min(d, legs(a, y, z, 0.62)); return Math.min(d, egg(x, y, z, 0, 1.12, -0.76, 0.05, 0.12, 0.06)); };
  const coat: Paint = (x, y, z) => { const a = Math.abs(x), n = 0.86 + 0.28 * noise(x * 20, y * 20, z * 20);
    if (y < 0.085) return [0.035 * n, 0.03 * n, 0.026 * n];
    if (wool) { const leg = y < 0.58 || (y < 0.72 && Math.min(Math.hypot(a - 0.17, z - 0.34), Math.hypot(a - 0.17, z + 0.46)) < 0.085); return leg ? [0.028 * n, 0.024 * n, 0.024 * n] : times([0.42, 0.36, 0.27], n); }
    const bag = step(0.17, 0.12, Math.hypot(x, (y - 0.7) * 1.1, z + 0.3)) * step(0.8, 0.74, y) * step(0.14, 0.1, a);
    return mix(mix(times([0.6, 0.57, 0.5], n), times([0.022, 0.02, 0.022], n), patch(x, y, z)), [0.62 * n, 0.31 * n, 0.28 * n], bag); };
  const trunk = sculpt(body, [-0.42, -0.01, -0.86], [0.42, 1.62, 0.95], 0.0165, coat, 0.08);
  const only = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'tail0', 'tail1', 'tail2'];
  // The belly and what hangs from it go with the back, not with the legs.
  rig.skin(trunk, hide, { only, soft: 0.05, also: (x, y, z, w) => { if (y < 0.5) return; const a = Math.abs(x); for (const [axis, to, bones] of [[-0.47, 'hips', ['thigh', 'shin']], [0.34, 'chest', ['arm', 'fore']]] as const) { const k = step(0.1, 0.17, Math.hypot(a - 0.17, (z - axis) * 0.8)) * step(0.5, 0.56, y); for (const b of bones) for (const s of ['L', 'R']) { const v = w.get(b + s) ?? 0; if (v > 0) { w.set(b + s, v * (1 - k)); w.set(to, (w.get(to) ?? 0) + v * k); } } } } });
  rig.root.add(strands(`${kind}-coat`, trunk, cow
    ? { count: 42000, length: 0.021, width: 0.0014, fall: 0.15, lie: 0.75, out: 0.3, tuft: 0.4, curl: 0.3, colors: [[0.52, 0.49, 0.43], [0.74, 0.71, 0.64]], tone: (x, y, z) => 1 - 0.95 * patch(x, y, z), rough: 0.5, keep: (x, y, z) => y > 0.1 && !(Math.hypot(x, (y - 0.7) * 1.1, z + 0.3) < 0.18 && y < 0.8) }
    : { count: 34000, length: 0.075, width: 0.0042, fall: 0.2, lie: 0.1, out: 0.7, tuft: 1.1, curl: 1.9, colors: [[0.4, 0.35, 0.26], [0.74, 0.68, 0.55]], rough: 0.85, keep: (x, y, z) => y > 0.6 && (y > 0.7 || Math.min(Math.hypot(Math.abs(x) - 0.17, z - 0.34), Math.hypot(Math.abs(x) - 0.17, z + 0.46)) > 0.075) }, rig.skeleton));
  if (cow) rig.root.add(strands('cow-tail', trunk, { count: 90000, length: 0.24, width: 0.0016, fall: 0.5, lie: 0.6, out: 0.4, tuft: 0.1, curl: 0.3, colors: [[0.03, 0.028, 0.03], [0.1, 0.09, 0.09]], keep: (_x, y, z) => z < -0.755 && y < 0.72 }, rig.skeleton));

  // The head, in its own measure: the poll at zero, the nose along z.
  const EYE: P3 = cow ? [0.088, 0.012, 0.125] : [0.082, -0.01, 0.12], R = cow ? 0.034 : 0.03;
  const face: Sdf = (x, y, z) => { const a = Math.abs(x);
    let d = egg(x, y, z, 0, -0.01, 0.045, 0.112, 0.105, 0.13); d = smin(d, rod(x, y, z, 0, -0.045, 0.08, 0.096, 0, -0.112, 0.32, 0.066), 0.05); d = smin(d, egg(x, y, z, 0, -0.118, 0.365, cow ? 0.088 : 0.062, cow ? 0.066 : 0.055, 0.07), 0.05); d = smin(d, rod(x, y, z, 0, -0.115, 0.1, 0.062, 0, -0.172, 0.33, 0.043), 0.045);
    d = smin(d, egg(a, y, z, EYE[0] - 0.014, EYE[1] + 0.032, EYE[2] - 0.002, 0.035, 0.018, 0.045), 0.03); d = smax(d, -egg(a, y, z, EYE[0] + 0.014, EYE[1], EYE[2] + 0.004, R * 1.15, R * 1.0, R * 1.2), 0.012);
    d = smax(d, -egg(a, y, z, 0.043 * (cow ? 1 : 0.7), -0.1, 0.43, 0.014, 0.017, 0.022), 0.008); d = smax(d, -egg(x, y + 0.4 * a * a, z, 0, -0.152, 0.36, 0.068, 0.0055, 0.09), 0.006);
    if (cow) d = smin(d, rod(a, y, z, 0.075, 0.07, 0.01, 0.024, 0.1, 0.09, 0.0, 0.02), 0.02); return d; };
  const mask: Paint = (x, y, z) => { const n = 0.88 + 0.24 * noise(x * 40, y * 40, z * 40), a = Math.abs(x); if (z > 0.2 && z < 0.44 && Math.abs(y + 0.152 + 0.4 * a * a) < 0.007) return [0.05, 0.015, 0.015]; if (!cow) return times([0.03, 0.026, 0.025], n * (1 + 1.2 * step(0.33, 0.42, z))); const nose = step(0.33, 0.37, z + 0.1 * (y + 0.12)), blaze = step(0.045, 0.03, a + 0.1 * noise(x * 9, y * 9, z * 9) * 0.3); return mix(mix(times([0.026, 0.022, 0.024], n), times([0.6, 0.57, 0.5], n), blaze), [0.44 * n, 0.24 * n, 0.215 * n], nose); };
  const own = sculpt(face, [-0.15, -0.24, -0.11], [0.15, 0.13, 0.46], 0.0075, mask, 0.03), g = own.clone(); g.translate(...NECK);
  rig.skin(g, bare, { only: ['head', 'jaw', 'neck'], soft: 0.03, also: (x, y, z, w) => { const px = x, py = y - NECK[1], pz = z - NECK[2], line = -0.153 - 0.4 * px * px, k = step(line + 0.003, line - 0.004, py) * step(0.08, 0.2, pz), n = step(0.0, -0.09, pz) * step(0.0, -0.06, py); w.clear(); w.set('jaw', k); w.set('neck', n * (1 - k)); w.set('head', (1 - k) * (1 - n)); } });
  const onHead = <T extends THREE.Object3D>(o: T, bone = 'head'): T => { o.position.add(new THREE.Vector3(...NECK)); return rig.hold(bone, o); };
  onHead(strands(`${kind}-face`, own, cow ? { count: 9000, length: 0.015, width: 0.0011, fall: 0.1, lie: 0.8, out: 0.3, tuft: 0.3, colors: [[0.05, 0.045, 0.045], [0.1, 0.09, 0.09]], tone: (x, y, z) => (Math.abs(x) + 0.03 * noise(x * 9, y * 9, z * 9) < 0.04 ? 7 : 1), keep: (_x, y, z) => z + 0.1 * (y + 0.12) < 0.34 } : { count: 5200, length: 0.075, width: 0.004, fall: 0.1, lie: 0, out: 0.8, tuft: 1.1, curl: 1.9, colors: [[0.4, 0.35, 0.26], [0.74, 0.68, 0.55]], rough: 0.85, keep: (_x, y, z) => y > 0.035 && z < 0.12 }));
  if (cow) onHead(strands('cow-top', own, { count: 5000, length: 0.085, width: 0.0014, fall: 0.35, lie: 0.3, out: 0.7, tuft: 0.5, curl: 0.8, colors: [[0.45, 0.42, 0.36], [0.74, 0.7, 0.62]], keep: (x, y, z) => y > 0.065 && Math.abs(x) < 0.06 && z < 0.07 && z > -0.05 }));
  // Eyes, with lids and lashes to flutter.
  const look = gaze(cow ? 'cow' : 'goat'), eyes: THREE.Object3D[] = [], up: THREE.Object3D[] = [], low: THREE.Object3D[] = [], tone: Rgb = cow ? [0.03, 0.026, 0.028] : [0.035, 0.03, 0.029];
  for (const s of [1, -1]) { const at = new THREE.Group(); at.position.set(EYE[0] * s, EYE[1], EYE[2]); at.rotation.y = s * 0.72; const e = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), look); e.userData.cast = false; at.add(e); eyes.push(e);
    for (const flip of [false, true]) { const q = new THREE.SphereGeometry(R * 1.1, 26, 10, 0, Math.PI * 2, 0, Math.PI / 2); if (flip) q.rotateX(Math.PI); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.getAttribute('position').count * 3).map((_, i) => tone[i % 3]!), 3)); const l = new THREE.Mesh(q, bare); at.add(l); (flip ? low : up).push(l);
      if (!flip) { const p: number[] = [], n: number[] = []; for (let i = 0; i < 40; i++) { const a = -1.1 + (2.2 * i) / 39; p.push(Math.sin(a) * R * 1.1, 0, Math.cos(a) * R * 1.1); n.push(Math.sin(a), 0.55, Math.cos(a)); } const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); l.add(strands(`${kind}-lash`, f, { count: 90, length: cow ? 0.05 : 0.02, width: 0.0014, fall: -0.4, lie: 0, out: 1, tuft: 0, curl: 0, colors: [[0.01, 0.01, 0.01], [0.02, 0.02, 0.02]] })); } }
    onHead(at); }
  for (const s of [1, -1]) { // Ears, and horns for the cow.
    const ear = sculpt((x, y, z) => { const t = clamp((x - 0.0) / 0.19), w = 0.052 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) + 0.004; const r = Math.hypot(y / 0.55, z) - w; return Math.max(smax(r * 0.6, -(Math.hypot((y - 0.0) / 0.5, z - 0.03 - 0.01) - w * 0.92), 0.008), -x - 0.01, x - 0.19); }, [-0.02, -0.05, -0.07], [0.2, 0.05, 0.075], 0.006, (_x, _y, z) => (z > 0.0 ? [0.3, 0.16, 0.145] : cow ? [0.03, 0.027, 0.028] : [0.034, 0.03, 0.029]), 0.02);
    if (s < 0) { ear.scale(-1, 1, 1); const i = Array.from(ear.index!.array); for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2]!, i[k + 1]!]; ear.setIndex(i); }
    const em = new THREE.Mesh(ear, bare); em.position.set(0.1 * s, 0.022, 0.015); em.rotation.set(-0.25, 0, 0); onHead(em, s > 0 ? 'earL' : 'earR');
    em.add(strands(`${kind}-ear${s}`, ear, { count: 1300, length: 0.03, width: 0.0012, fall: 0.2, lie: 0.4, out: 0.6, tuft: 0.3, colors: [times(tone, 1.5), times(tone, 3)] }));
    if (cow) { const c = new THREE.CatmullRomCurve3([[0.08, 0.075, 0.0], [0.125, 0.095, 0.0], [0.155, 0.135, 0.01], [0.15, 0.185, 0.02]].map(([a, b, d]) => new THREE.Vector3(a! * s, b, d))), t = new THREE.TubeGeometry(c, 18, 0.02, 12), p = t.getAttribute('position'), col = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { const u = Math.floor(k / 13) / 18, m = c.getPoint(u), w = 1 - u * 0.86; p.setXYZ(k, m.x + (p.getX(k) - m.x) * w, m.y + (p.getY(k) - m.y) * w, m.z + (p.getZ(k) - m.z) * w); col.set(mix([0.5, 0.42, 0.28], [0.06, 0.045, 0.035], step(0.45, 0.95, u)), k * 3); } t.setAttribute('color', new THREE.BufferAttribute(col, 3)); onHead(new THREE.Mesh(t, solid({ grain: [150, 150, 150], bump: 0.0006, roughness: 0.35, contrast: 0.4 }))); } }
  { const t = new THREE.Mesh(new THREE.SphereGeometry(0.04, 18, 12), new THREE.MeshStandardMaterial({ color: 0x9a4a48, roughness: 0.35 })); t.scale.set(0.95, 0.28, 2); t.position.set(0, -0.168, 0.33); onHead(t, 'jaw'); }
  let tutu: THREE.Object3D | undefined;
  if (cow) {
    // Her bell.
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.014, 8, 40), new THREE.MeshStandardMaterial({ color: 0x3a1d0d, roughness: 0.6 })); strap.scale.set(1, 1.12, 1.6); strap.position.set(0, 1.3, 0.62); strap.rotation.x = -0.75; rig.hold('neck', strap);
    const bell = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.075], [0.03, 0.073], [0.043, 0.055], [0.05, 0.01], [0.062, -0.03], [0.056, -0.03], [0.045, 0.01]].map(([a, b]) => new THREE.Vector2(a, b)), 28), new THREE.MeshStandardMaterial({ color: 0xc08a3a, metalness: 1, roughness: 0.3, side: THREE.DoubleSide })); bell.position.set(0, 1.085, 0.74); rig.hold('neck', bell);
    // What every ballerina needs.
    tutu = new THREE.Group(); const net = (r: number, y: number, k: number): THREE.Mesh => { const q = new THREE.RingGeometry(0.2, r, 120, 10), p = q.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getY(i), l = Math.hypot(x, z), a = Math.atan2(x, z), u = (l - 0.2) / (r - 0.2); p.setXYZ(i, x, y + u * 0.05 + 0.032 * u * Math.sin(a * 21 + k) + 0.018 * u * Math.sin(a * 47 + k * 3), z); } q.computeVertexNormals(); const m = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.40, 0.13, 0.2), roughness: 0.8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); m.userData.cast = false; return m; };
    for (let i = 0; i < 5; i++) tutu.add(net(0.72 - i * 0.045, 0.02 * i - 0.04, i * 1.7)); const band = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.024, 10, 50), new THREE.MeshStandardMaterial({ color: 0xc66a86, roughness: 0.35 })); band.rotation.x = Math.PI / 2; tutu.add(band);
    tutu.rotation.x = Math.PI / 2; tutu.position.set(0, 1.03, -0.27); rig.hold('hips', tutu); tutu.scale.setScalar(0.001);
  }
  person.face = (f) => { eyes.forEach((e, i) => { e.rotation.set(-f[5]! * 0.4, f[4]! * 0.5 + (i ? 0.5 : -0.5) * (0.6 + 0.4 * f[0]!), 0); }); const o = 0.42 + 0.45 * f[0]! - 0.15 * f[1]!, l = -o + f[2]! * (o + 0.35); up.forEach((u) => { u.rotation.x = l; }); low.forEach((u) => { u.rotation.x = 0.55 + 0.2 * f[0]! - 0.3 * f[2]!; }); };
  rig.root.scale.setScalar(cow ? 1 : 0.62);
  return { rig, person, hands: () => {}, extra: (tutu ? { tutu } : {}) as Record<string, THREE.Object3D> };
});
