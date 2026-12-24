import * as THREE from 'three';
import { gaze } from './eyes';
import { strands } from './hair';
import type { Coat } from './hair';
import { Person, human, step } from './rig';
import type { P3, Rig } from './rig';
import { ball, egg, named, noise, rod, sculpt, smax, smin, solid } from './sdf';
import type { Paint, Sdf, Solid } from './sdf';

type Rgb = [number, number, number];
export type Who = 'police' | 'cook' | 'grandma' | 'thief' | 'straw' | 'statue';
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const times = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
const mesh = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
const S: P3 = [0.175, 1.385, -0.01], L: P3 = [0.36, 1.195, -0.02], W: P3 = [0.53, 1.02, 0], T: P3 = [0.09, 0.87, 0], K: P3 = [0.105, 0.48, 0.012], A: P3 = [0.11, 0.085, -0.015];
const along = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const EYE: P3 = [0.0345, 0.024, 0.068], R = 0.0235;

const bronze: Solid = { grain: [40, 34, 40], bump: 0.0012, roughness: 0.4, contrast: 0.55, metal: 0.92 };
/** Bronze that has stood in the rain for a hundred years: green where water runs, bright where people touch it. */
const patina: Paint = (x, y, z) => { const run = 0.5 + 0.5 * noise(x * 16, y * 2.6, z * 16), fine = 0.5 + 0.5 * noise(x * 50, y * 30, z * 50), k = step(0.45, 0.75, run * 0.75 + fine * 0.35); return blend([0.36, 0.2, 0.085], [0.1, 0.24, 0.18], k * 0.8); };

type Face = { wide?: number; jaw?: number; cheek?: number; nose: number; long?: number; chin: number; ear?: number; old?: number; tone: Rgb; paint?: (x: number, y: number, z: number, c: Rgb) => Rgb; mask?: boolean; sack?: boolean };
const faceShape = (o: Face): Sdf => (x, y, z) => {
  const a = Math.abs(x), w = o.wide ?? 1, j = o.jaw ?? 1, n = o.nose, q = o.cheek ?? 1, old = o.old ?? 0;
  if (o.sack) {
    // A head of sacking, stuffed, tied at the neck.
    const f = Math.atan2(x, z), gather = step(-0.03, -0.11, y);
    let d = smin(egg(x, y, z, 0, 0.03, 0, 0.108, 0.118, 0.108), egg(x, y, z, 0, -0.06, 0.01, 0.08, 0.07, 0.08), 0.06);
    d = smin(d, rod(x, y, z, 0, -0.1, -0.005, 0.046, 0, -0.2, -0.015, 0.06), 0.03) + gather * 0.006 * Math.sin(f * 13) + 0.005 * noise(x * 24, y * 18, z * 24);
    d = smin(d, egg(x, y, z, 0, -0.005, 0.108, 0.021, 0.019, 0.02), 0.02);
    return smax(d, -egg(x, y + 1.6 * x * x - 0.004, z, 0, -0.062, 0.082, 0.052, 0.007, 0.03), 0.006);
  }
  let d = egg(x, y, z, 0, 0.055, -0.02, 0.089 * w, 0.094, 0.104);
  d = smin(d, egg(x, y, z, 0, -0.026, 0.02, 0.07 * j, 0.088, 0.07), 0.05);
  d = smin(d, egg(a, y, z, 0.046, -0.024, 0.052, 0.029 * q, 0.027 * q, 0.029), 0.03);
  if (q > 1.1) d = smin(d, egg(a, y, z, 0.045, -0.075, 0.03, 0.032 * q, 0.03, 0.03), 0.03);
  d = smin(d, rod(a, y, z, 0.012, 0.053, 0.087, 0.009, 0.058, 0.055, 0.064, 0.009), 0.02);
  d = smax(d, -egg(a, y, z, EYE[0], EYE[1] - 0.001, EYE[2] + 0.012, R * 1.22, R * 0.98, R * 1.25), 0.008);
  const len = o.long ?? 1;
  d = smin(d, rod(x, y, z, 0, 0.034, 0.086, 0.0085, 0, -0.008, 0.098 + 0.014 * n * len, 0.0115 * n), 0.014);
  d = smin(d, egg(x, y, z, 0, -0.012 - 0.004 * old, 0.102 + 0.017 * n * len, 0.0155 * n, 0.0145 * n, 0.0165 * n), 0.01);
  d = smin(d, egg(a, y, z, 0.0145 * n, -0.017, 0.096 + 0.004 * n, 0.0095 * n, 0.0085 * n, 0.012), 0.008);
  d = smin(d, egg(x, y, z, 0, -0.05, 0.078, 0.03, 0.009, 0.0145), 0.012);
  d = smin(d, egg(x, y, z, 0, -0.073, 0.074, 0.025, 0.0095, 0.0135), 0.01);
  d = smin(d, egg(x, y, z, 0, -0.103, 0.05 + 0.008 * o.chin, 0.025 * o.chin, 0.019, 0.022 * o.chin), 0.02);
  if (old) d += old * (0.0022 * noise(x * 55, y * 95, z * 55) + 0.0032 * step(0.012, 0, Math.abs(Math.hypot(a - 0.012, y + 0.035) - 0.034)) * step(0.02, 0.04, a) * step(0.03, 0.06, z));
  d = smin(d, egg(a, y, z, 0.092 * w, 0.004, -0.012, 0.0125 * (o.ear ?? 1), 0.032 * (o.ear ?? 1), 0.021 * (o.ear ?? 1)), 0.008);
  d = smax(d, -egg(a, y, z, 0.104 * w, 0.006, -0.004, 0.0085, 0.019 * (o.ear ?? 1), 0.0105), 0.006);
  d = smin(d, rod(x, y, z, 0, -0.07, -0.02, 0.048, 0, -0.21, -0.025, 0.054), 0.03);
  if (o.mask) d -= 0.0035 * step(0.0, 0.006, 0.026 - Math.abs(y - 0.026) + 0.012 * step(0.03, 0.07, a) * 0);
  d = smax(d, -egg(x, y + 1.1 * a * a, z, 0, -0.0605, 0.072, 0.026, 0.0058, 0.034), 0.004);
  return d;
};
const faceTone = (o: Face): Paint => (x, y, z) => {
  const a = Math.abs(x), n = (k: number): number => 0.5 + 0.5 * noise(x * k, y * k, z * k);
  let c = blend(times(o.tone, 0.82), times(o.tone, 1.12), n(38));
  if (o.sack) { c = blend(c, [0.2, 0.12, 0.05], step(0.55, 0.9, n(20)) * 0.6); if (z > 0.03 && Math.abs(y + 0.062 + 1.6 * x * x - 0.004) < 0.0085 && a < 0.056) c = [0.03, 0.015, 0.008]; return c; }
  const red = Math.max(step(0.034 * o.nose, 0.01, Math.hypot(x, y + 0.012, z - 0.108)), 0.75 * step(0.036, 0.012, Math.hypot(a - 0.047, y + 0.022, z - 0.068)), 0.7 * step(0.084, 0.094, a) * step(0.05, 0.03, Math.abs(y)));
  c = blend(c, [o.tone[0] * 1.02, o.tone[1] * 0.5, o.tone[2] * 0.42], red * 0.62);
  c = blend(c, [o.tone[0] * 0.62, o.tone[1] * 0.42, o.tone[2] * 0.42], step(0.02, 0.008, Math.abs(Math.hypot(a - EYE[0], y - EYE[1]) - 0.029)) * step(0.01, 0.05, z) * 0.45);
  if (z > 0.045 && a < 0.031 && y < -0.042 && y > -0.084) c = blend(c, [0.38, 0.1, 0.085], step(0.031, 0.024, a) * step(-0.084, -0.076, y) * step(-0.042, -0.05, y) * 0.72);
  if (z < 0.074 && z > 0.02 && a < 0.027 && Math.abs(y + 0.0605) < 0.0085) c = [0.045, 0.008, 0.008];
  if (o.mask && Math.abs(y - 0.026) < 0.027) c = [0.012, 0.012, 0.014];
  return o.paint ? o.paint(x, y, z, c) : c;
};

/** Eyes with lids, brows, teeth and a tongue. Returns what moves them. */
const features = (rig: Rig, o: Face, k: number, w: { brow?: Rgb | null; brows?: number; metal?: boolean; look: THREE.Material; skin: THREE.Material; button?: boolean }): ((f: number[]) => void) => {
  const head = new THREE.Group(), jaw = new THREE.Group(), base = rig.at.get('head')!, c = new THREE.Vector3(0, 0.1, 0.015);
  head.position.copy(base); head.scale.setScalar(k); jaw.position.copy(base); jaw.scale.setScalar(k);
  const eyes: THREE.Object3D[] = [], up: THREE.Object3D[] = [], low: THREE.Object3D[] = [], brows: THREE.Object3D[] = [];
  for (const s of [1, -1]) {
    const at = new THREE.Group(); at.position.set(EYE[0] * s, EYE[1], EYE[2]).add(c); head.add(at);
    if (w.button) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.008, 28), new THREE.MeshStandardMaterial({ color: s > 0 ? 0x11100f : 0x23303c, roughness: 0.25 })); b.rotation.x = Math.PI / 2; b.position.set(0, 0.008, 0.036); at.add(b); eyes.push(b);
      for (const [p, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.002, 8), new THREE.MeshStandardMaterial({ color: 0xb59a62 })); h.position.set(p * 0.006, 0.0045, q * 0.006); b.add(h); }
      continue;
    }
    const e = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), w.look); e.userData.cast = false; at.add(e); eyes.push(e);
    const lid = (flip: boolean): THREE.Mesh => { const g = new THREE.SphereGeometry(R * 1.1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2); if (flip) g.rotateX(Math.PI); const n = g.getAttribute('position').count, col = new Float32Array(n * 3), t = o.mask ? ([0.02, 0.02, 0.022] as Rgb) : w.metal ? ([0.2, 0.22, 0.15] as Rgb) : times(o.tone, 0.8); for (let i = 0; i < n; i++) col.set(t, i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return new THREE.Mesh(g, w.skin); };
    const u = lid(false), l = lid(true); at.add(u, l); up.push(u); low.push(l);
    if (w.brow !== null) {
      const line = new THREE.CatmullRomCurve3([new THREE.Vector3(s * -0.02, -0.002, 0.008), new THREE.Vector3(0, 0.006, 0.01), new THREE.Vector3(s * 0.024, 0.0, -0.002)]), g = new THREE.TubeGeometry(line, 14, 0.0042 * (w.brows ?? 1), 7), b = new THREE.Group(), core = new THREE.Mesh(g, w.metal ? w.skin : new THREE.MeshStandardMaterial({ color: new THREE.Color(...(w.brow ?? [0.05, 0.03, 0.02])), roughness: 0.8 }));
      if (w.metal) { const n = g.getAttribute('position').count, col = new Float32Array(n * 3).fill(0.2); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
      b.add(core); if (!w.metal) b.add(strands('', g, { count: 420, length: 0.013 * (w.brows ?? 1), width: 0.0007, fall: 0.1, lie: 0.1, out: 0.8, tuft: 0.3, colors: [times(w.brow ?? [0.05, 0.03, 0.02], 0.8), times(w.brow ?? [0.05, 0.03, 0.02], 1.7)], rough: 0.6 }));
      b.position.set(0, 0.033, 0.02); at.add(b); brows.push(b);
    }
  }
  if (!o.sack && !w.metal) {
    const white = new THREE.MeshStandardMaterial({ color: 0xd9cdb4, roughness: 0.25 }), teeth = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0045, 8, 24, Math.PI), white); teeth.rotation.x = Math.PI / 2; teeth.scale.set(1, 1.6, 1.5); teeth.position.set(0, -0.0555, 0.05).add(c); head.add(teeth);
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.018, 18, 12), new THREE.MeshStandardMaterial({ color: 0x8c2a28, roughness: 0.4 })); tongue.scale.set(0.9, 0.35, 1.4); tongue.position.set(0, -0.071, 0.048).add(c); jaw.add(tongue);
  }
  rig.hold('head', head); rig.hold('jaw', jaw);
  return (f) => {
    const raise = f[0]!, cross = f[1]!, shut = f[2]!, x = f[4]!, y = f[5]!;
    eyes.forEach((e) => { if (w.button) e.rotation.set(Math.PI / 2 - y * 0.3, 0, -x * 0.6); else e.rotation.set(-y * 0.5, x * 0.62, 0); });
    const open = 0.33 + 0.5 * raise - 0.12 * cross + y * 0.24, lid = -open + shut * (open + 0.32);
    up.forEach((u) => { u.rotation.x = lid; }); low.forEach((l) => { l.rotation.x = 0.33 + 0.24 * raise - shut * 0.25 + y * 0.1; });
    brows.forEach((b, i) => { const s = i ? -1 : 1; b.position.y = 0.033 + 0.013 * raise - 0.006 * cross; b.rotation.z = s * (cross * 0.42 - raise * 0.16); });
  };
};

const headOn = (rig: Rig, o: Face, k: number, m: THREE.Material, paint?: Paint): { mesh: THREE.SkinnedMesh; own: THREE.BufferGeometry } => {
  const own = sculpt(faceShape(o), [-0.125, -0.2, -0.14], [0.125, 0.165, 0.155], 0.0048, paint ?? faceTone(o), 0.018), g = own.clone(), base = rig.at.get('head')!;
  g.translate(0, 0.1, 0.015); g.scale(k, k, k); g.translate(base.x, base.y, base.z);
  const mesh = rig.skin(g, m, { only: ['neck', 'head', 'jaw', 'chest'], soft: 0.02, also: (x, y, z, w) => {
    const py = (y - base.y) / k - 0.1, pz = (z - base.z) / k - 0.015, low = step(-0.0585, -0.0635, py) * step(-0.02, 0.05, pz) * step(-0.17, -0.13, py) + 0;
    const neck = step(-0.09, -0.17, py) * step(0.06, 0.02, pz); w.clear(); w.set('jaw', low * (1 - neck)); w.set('neck', neck); w.set('head', Math.max(0, 1 - low * (1 - neck) - neck)); } });
  return { mesh, own };
};
/** Something in the measure of the head, fixed to it. */
const onHead = <T extends THREE.Object3D>(rig: Rig, k: number, o: T, bone = 'head'): T => { const g = new THREE.Group(); g.position.copy(rig.at.get('head')!); g.scale.setScalar(k); o.position.add(new THREE.Vector3(0, 0.1, 0.015)); g.add(o); rig.hold(bone, g); return o; };

// ---- Hands and feet ----
type Grip = 'open' | 'point' | 'fist' | 'hold';
const handShape = (grip: Grip): THREE.BufferGeometry => {
  const curl = { open: [0.2, 0.16, 0.2, 0.28], point: [0.02, 1.45, 1.5, 1.5], fist: [1.45, 1.45, 1.45, 1.45], hold: [0.95, 1.0, 1.05, 1.1] }[grip], bones: [P3, P3, number, number][] = [];
  [0.07, 0.078, 0.072, 0.056].forEach((l, i) => {
    let p: P3 = [0, -0.08 + (i === 3 ? 0.008 : 0) + (i === 0 ? 0.003 : 0), 0.0285 - 0.0195 * i], a = 0, r = 0.0104 - (i === 3 ? 0.0012 : 0); const spread = grip === 'open' ? 0.13 * (1.4 - i) : 0;
    [0.44, 0.31, 0.25].forEach((q) => { a += curl[i]!; const e: P3 = [p[0] - Math.sin(a) * l * q, p[1] - Math.cos(a) * l * q, p[2] + spread * l * q]; bones.push([p, e, r, r * 0.92]); p = e; r *= 0.92; });
  });
  const th: P3[] = grip === 'open' ? [[-0.004, -0.022, 0.026], [-0.014, -0.052, 0.051], [-0.02, -0.084, 0.063]] : [[-0.006, -0.022, 0.026], [-0.03, -0.052, 0.036], [-0.044, -0.072, 0.012]];
  bones.push([th[0]!, th[1]!, 0.0135, 0.0118], [th[1]!, th[2]!, 0.0118, 0.0092]);
  return sculpt((x, y, z) => {
    let d = smin(egg(x, y, z, 0.001, -0.048, 0, 0.0165, 0.046, 0.039), rod(x, y, z, 0, 0.045, 0, 0.024, 0, -0.01, 0, 0.0235), 0.025);
    for (const [a, b, r, q] of bones) d = smin(d, rod(x, y, z, ...a, r, ...b, q), 0.007);
    return d;
  }, [-0.085, -0.185, -0.06], [0.04, 0.07, 0.085], 0.0047, (x, y, z) => { const n = 0.86 + 0.24 * noise(x * 60, y * 60, z * 60), k = step(-0.075, -0.09, y) * 0.12; return [n, n * (0.94 - k), n * (0.92 - k)]; }, 0.012);
};
const mirror = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const o = g.clone(); o.scale(-1, 1, 1); const i = o.index!; const a = Array.from(i.array); for (let k = 0; k < a.length; k += 3) [a[k + 1], a[k + 2]] = [a[k + 2]!, a[k + 1]!]; o.setIndex(a); return o; };
const hands = (rig: Rig, m: THREE.Material, k: number): ((l: Grip, r: Grip) => void) => {
  const shapes = named('hands', () => ({ open: handShape('open'), point: handShape('point'), fist: handShape('fist'), hold: handShape('hold') })), all: Record<string, THREE.Object3D>[] = [];
  for (const s of [1, -1]) {
    const b = s > 0 ? 'handL' : 'handR', d = new THREE.Vector3((W[0] - L[0]) * s, W[1] - L[1], W[2] - L[2]).normalize(), y = d.clone().negate(), z = new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize(), x = new THREE.Vector3().crossVectors(y, z), set: Record<string, THREE.Object3D> = {};
    for (const [n, g] of Object.entries(shapes)) { const h = mesh(s > 0 ? g : mirror(g), m), at = new THREE.Group(); at.add(h); at.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); at.position.set(W[0] * s, W[1], W[2]); at.scale.setScalar(k); rig.hold(b, at); at.visible = n === 'open'; set[n] = at; }
    all.push(set);
  }
  return (l, r) => { for (const [i, g] of [[0, l], [1, r]] as const) for (const n in all[i]!) all[i]![n]!.visible = n === g; };
};
const shoes = (rig: Rig, name: string, m: THREE.Material, color: Rgb, o: { long?: number; high?: number; soft?: boolean; fat?: number } = {}): THREE.Object3D[] => {
  const long = o.long ?? 1, high = o.high ?? 0.05, fat = o.fat ?? 1, g = named(`shoe-${name}`, () => sculpt((x, y, z) => {
    let d = smin(egg(x, y, z, 0, -0.045, -0.005, 0.043 * fat, 0.046, 0.055), egg(x, y, z, 0.002, -0.054, 0.09 * long, 0.049 * fat, 0.036 * fat, 0.078 * long), 0.05);
    d = smin(d, rod(x, y, z, 0, -0.03, -0.004, 0.044, 0, high, 0, 0.049), 0.03) + 0.002 * noise(x * 40, y * 60, z * 30);
    const sole = Math.max(Math.hypot(Math.max(0, Math.abs(z - 0.045 * long) - 0.055 * long) * 1, x) - 0.05 * fat, Math.abs(y + 0.0775) - 0.0085);
    d = smax(d, -0.0835 - y, 0.004); d = o.soft ? d : Math.min(d, sole);
    return smax(d, y - high + 0.006, 0.006);
  }, [-0.075, -0.095, -0.08], [0.075, high + 0.01, 0.19 * long + 0.01], 0.0062, (x, y, z) => { const n = 0.8 + 0.4 * noise(x * 30, y * 30, z * 30), mud = step(-0.05, -0.085, y); return blend(times(color, n), [0.07, 0.05, 0.035], mud * 0.6); }, 0.03));
  return [1, -1].map((s) => { const h = mesh(g, m); h.position.set(A[0] * s, A[1], A[2]); return rig.hold(s > 0 ? 'footL' : 'footR', h); });
};

// ---- Clothes ----
const crease = (x: number, y: number, z: number, k = 1): number => k * (0.0065 * noise(x * 10, y * 17, z * 10) + 0.0035 * noise(x * 23, y * 31, z * 23));
/** Folds where an arm or a leg bends. */
const rings = (x: number, y: number, z: number, at: P3, wide: number, k: number): number => k * Math.sin((y - at[1]) * 105 + 5 * noise(x * 14, y * 8, z * 14)) * Math.exp(-(((y - at[1]) / wide) ** 2));
const sleeve = (x: number, y: number, z: number, r1: number, r2: number, end: number): number => { const a = Math.abs(x), e = along(L, W, end); return smin(rod(a, y, z, ...S, r1, ...L, r2), rod(a, y, z, ...L, r2, ...e, r2 * 0.98), 0.02) + rings(a, y, z, L, 0.09, 0.0045) + crease(x, y, z, 0.8); };
const trousers = (rig: Rig, m: THREE.Material, paint: Paint, o: { hip?: number; leg?: number; cuff?: number; end?: number; belly?: number } = {}): THREE.SkinnedMesh => {
  const h = o.hip ?? 1, l = o.leg ?? 1, end = o.end ?? 0.02, c = o.cuff ?? 1;
  return rig.skin(sculpt((x, y, z) => { const a = Math.abs(x); let d = egg(x, y, z, 0, 0.93, 0, 0.16 * h, 0.11, 0.125 * h); d = smin(d, egg(a, y, z, 0.075, 0.87, -0.05, 0.085 * h, 0.09, 0.09 * h), 0.05);
    d = smin(d, smin(rod(a, y, z, ...T, 0.092 * l, ...K, 0.068 * l), rod(a, y, z, ...K, 0.068 * l, A[0], A[1] - 0.04, A[2], 0.064 * l * c), 0.03), 0.05) + rings(a, y, z, K, 0.07, 0.004) + rings(a, y, z, [0, 0.13, 0], 0.07, 0.007) + crease(x, y, z, 0.9); return smax(d, end - y + 0.03, 0.008); },
  [-0.24, 0.02, -0.2], [0.24, 1.06, 0.2], 0.0125, paint, 0.05), m);
};
/** How far forward a surface is at a place. */
const front = (f: Sdf, x: number, y: number): number => { let z = 0.5; for (let i = 0; i < 60; i++) { const d = f(x, y, z); if (d < 0.001) break; z -= Math.max(0.001, d * 0.8); } return z; };
const hairOn = (key: string, g: THREE.BufferGeometry, o: Coat): THREE.Mesh => strands(`${key}:${o.count}`, g, o);
/** A soft pad that hair grows on: for moustaches, buns and tufts. */
const pad = (f: Sdf, min: P3, max: P3, cell: number, c: Rgb): THREE.BufferGeometry => sculpt(f, min, max, cell, () => c, 0.02);

export type Actor = { rig: Rig; person: Person; hands: (l: Grip, r: Grip) => void; extra: Record<string, THREE.Object3D> };

const cloth = (o: Partial<Solid> = {}): THREE.MeshStandardMaterial => solid({ grain: [330, 330, 330], bump: 0.0007, roughness: 0.94, contrast: 0.45, scan: { name: 'tweed', size: 0.3, deep: 1.3 }, fuzz: 0.5, ...o });
const skinny = (): THREE.MeshStandardMaterial => solid({ grain: [260, 220, 260], bump: 0.0005, roughness: 0.46, contrast: 0.3, flesh: 1 });
const leather = solid({ grain: [120, 120, 120], bump: 0.0007, roughness: 0.36, contrast: 0.5 });
const shine = (color: number, roughness = 0.25): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness });

const police = (rig: Rig): Pick<Actor, 'hands' | 'extra'> & { face: (f: number[]) => void } => {
  const navy: Paint = (x, y, z) => { const n = 0.8 + 0.35 * noise(x * 7, y * 5, z * 7); if (Math.abs(y - 0.985) < 0.024 && Math.abs(x) < 0.3) return [0.022, 0.017, 0.014]; return [0.022 * n, 0.036 * n, 0.088 * n]; };
  const coat: Sdf = (x, y, z) => { const a = Math.abs(x); let d = egg(x, y, z, 0, 1.25, -0.005, 0.185, 0.2, 0.125); d = smin(d, egg(x, y, z, 0, 1.06, 0.055, 0.195, 0.185, 0.185), 0.1); d = smin(d, egg(x, y, z, 0, 0.9, 0, 0.185, 0.17, 0.155), 0.07);
    d = smin(d, rod(x, y, z, -0.14, 1.375, -0.012, 0.062, 0.14, 1.375, -0.012, 0.062), 0.06); d = smax(d, 0.79 + 0.01 * noise(x * 9, 1, z * 9) - y, 0.012); d += crease(x, y, z, 0.7) * step(1.0, 0.8, y) + crease(x, y, z, 0.5);
    d = smin(d, sleeve(x, y, z, 0.062, 0.05, 0.9), 0.035);
    // Belt, collar, the overlap in front, and pockets.
    d -= 0.007 * step(0.026, 0.02, Math.abs(y - 0.985)) * step(0.3, 0.26, a); d = smin(d, Math.max(Math.abs(Math.hypot(x, (z + 0.012) * 1.05) - 0.068 - (1.5 - y) * 0.2) - 0.008, Math.abs(y - 1.465) - 0.034), 0.012);
    if (z > 0) { d -= 0.0045 * step(0.004, 0.0, Math.max(x - 0.052, y - 1.42)) * step(0.8, 0.82, y); d -= 0.004 * step(0.002, 0, Math.max(Math.abs(a - 0.095) - 0.034, Math.abs(y - 1.265) - 0.036)); }
    return d; };
  rig.skin(sculpt(coat, [-0.62, 0.76, -0.24], [0.62, 1.52, 0.29], 0.0115, navy, 0.05), cloth());
  trousers(rig, cloth(), (x, y, z) => { const n = 0.8 + 0.35 * noise(x * 7, y * 5, z * 7), red = Math.abs(z - 0.004) < 0.011 && Math.abs(x) > 0.12; return red ? [0.3, 0.02, 0.02] : [0.016 * n, 0.025 * n, 0.062 * n]; }, { hip: 1.02, leg: 1.04, end: 0.06 });
  shoes(rig, 'boot', leather, [0.02, 0.018, 0.017], { high: 0.09, long: 1.06 });
  const gold = shine(0xd8a53c, 0.42), silver = shine(0xc9ccd2);
  for (const y of [1.385, 1.29, 1.19, 1.085, 0.9]) for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 16, 12), gold); b.scale.z = 0.55; b.position.set(s * 0.047 - 0.0, y, front(coat, s * 0.047, y) + 0.003); rig.hold(y > 1.15 ? 'chest' : y > 1 ? 'spine' : 'hips', b); }
  { const b = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0055, 8, 4), gold); b.rotation.z = Math.PI / 4; b.position.set(0, 0.985, front(coat, 0, 0.985) + 0.006); rig.hold('spine', b); }
  { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.007, 5), silver); b.rotation.set(Math.PI / 2, 0, 0); b.position.set(0.1, 1.35, front(coat, 0.1, 1.35) + 0.006); rig.hold('chest', b); }
  // Shoulder straps, whistle on a chain.
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.075, 4, 12), cloth()); b.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.geometry.getAttribute('position').count * 3).fill(0.05), 3)); b.scale.z = 0.35; b.rotation.set(Math.PI / 2, 0, Math.PI / 2 + s * 0.22); b.position.set(s * 0.135, 1.445, -0.01); rig.hold('chest', b); }
  { const c = new THREE.CatmullRomCurve3([[-0.05, 1.29, 0.004], [-0.07, 1.23, 0.012], [-0.1, 1.24, 0.012], [-0.115, 1.29, 0.008]].map(([x, y, o]) => new THREE.Vector3(x, y, front(coat, x!, y!) + o!))); rig.hold('chest', new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.0028, 6), silver)); }
  const o: Face = { wide: 1.04, jaw: 1.2, cheek: 1.35, nose: 1.45, chin: 1.05, ear: 1.1, tone: [0.5, 0.29, 0.2] }, k = 1.3, skin = skinny(), h = headOn(rig, o, k, skin);
  const face = features(rig, o, k, { brow: [0.09, 0.045, 0.02], brows: 1.35, look: gaze('human'), skin });
  const ginger: [Rgb, Rgb] = [[0.075, 0.032, 0.012], [0.27, 0.12, 0.04]];
  // A moustache to be proud of.
  const mo = pad((x, y, z) => { const a = Math.abs(x); return smin(rod(a, y, z, 0.006, -0.036, 0.094, 0.0105, 0.036, -0.044, 0.082, 0.011), rod(a, y, z, 0.036, -0.044, 0.082, 0.011, 0.06, -0.034, 0.062, 0.004), 0.01); }, [-0.07, -0.06, 0.05], [0.07, -0.02, 0.11], 0.004, ginger[0]);
  onHead(rig, k, mesh(mo, solid({ grain: [300, 90, 300], bump: 0.001, roughness: 0.8 }))); onHead(rig, k, hairOn('police-mo', mo, { count: 2600, length: 0.026, width: 0.0008, fall: 0.35, lie: 0.55, out: 0.5, tuft: 0.4, colors: ginger }));
  onHead(rig, k, hairOn('police-hair', h.own, { count: 5200, length: 0.02, width: 0.0008, fall: 0.2, lie: 0.7, out: 0.35, tuft: 0.4, colors: ginger, keep: (x, y, z) => y < 0.075 && y > -0.045 && z < 0.03 - 0.4 * Math.abs(y - 0.03) && !(Math.abs(x) > 0.09 && Math.abs(y) < 0.03) }));
  // The cap.
  const cap = new THREE.Group(), crown = sculpt((x, y, z) => { const r = Math.hypot(x, z * 0.94); let d = Math.max(r - 0.101, Math.abs(y - 0.02) - 0.026); d = smin(d, egg(x, y - z * 0.1, z, 0, 0.066, 0.006, 0.142, 0.032, 0.142), 0.02); return d + 0.0025 * noise(x * 22, y * 30, z * 22); }, [-0.16, -0.02, -0.165], [0.16, 0.125, 0.17], 0.0065, (_x, y) => (y < 0.04 ? [0.3, 0.022, 0.02] : [0.024, 0.038, 0.09]), 0.03);
  cap.add(mesh(crown, cloth()));
  // The peak grows out of the band, longest in front, and dips.
  const pg = new THREE.PlaneGeometry(1, 1, 36, 8), pp = pg.getAttribute('position'); for (let i = 0; i < pp.count; i++) { const a = pp.getX(i) * 2.7, v = pp.getY(i) + 0.5, l = Math.max(0, Math.cos(a * 1.16)) ** 0.7, r = 0.1 + 0.062 * l * v; pp.setXYZ(i, Math.sin(a) * (0.1 + 0.022 * l * v), 0.004 - 0.026 * l * v ** 1.5 - 0.004 * v + 0.006 * Math.sin(a) ** 2, Math.cos(a) * r * 1.064); } pg.computeVertexNormals();
  const peak = new THREE.Mesh(pg, new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.24, clearcoat: 1, side: THREE.DoubleSide })); cap.add(peak);
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 6), gold); badge.rotation.x = Math.PI / 2 - 0.2; badge.position.set(0, 0.05, 0.125); cap.add(badge); const strap = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.0035, 8, 40, Math.PI), gold); strap.rotation.set(-Math.PI / 2, 0, Math.PI); strap.position.y = 0.002; cap.add(strap);
  cap.position.set(0, 0.087, -0.014); cap.rotation.x = -0.1; onHead(rig, k, cap);
  return { hands: hands(rig, (() => { const m = cloth({ scan: { name: 'linen', size: 0.12, deep: 1 } }); m.color.setRGB(0.82, 0.8, 0.74); return m; })(), 1.28), face, extra: { cap } };
};

const grandma = (rig: Rig): Pick<Actor, 'hands' | 'extra'> & { face: (f: number[]) => void } => {
  const print: Paint = (x, y, z) => { const n = 0.88 + 0.2 * noise(x * 6, y * 4, z * 6), a = Math.atan2(x, z) * 0.22, u = a / 0.058, v = y / 0.058, row = Math.floor(v), fx = u + (row % 2) * 0.5, cx = fx - Math.floor(fx) - 0.5, cy = v - row - 0.5, r = Math.hypot(cx, cy); if (r < 0.1) return [0.62, 0.42, 0.08]; if (r < 0.23 + 0.05 * Math.sin(Math.atan2(cy, cx) * 5)) return [0.42 * n, 0.11 * n, 0.17 * n]; return [0.52 * n, 0.5 * n, 0.55 * n]; };
  const gown: Sdf = (x, y, z) => { const t = step(1.05, 0.3, y), f = Math.atan2(x, z), amp = 0.004 + 0.019 * t; let r = 0.15 + 0.115 * step(1.0, 0.28, y); r += amp * Math.sin(f * 11 + 1.6 * noise(x * 4, y * 2, z * 4)) + amp * 0.4 * Math.sin(f * 23);
    let d = (Math.hypot(x, z * 1.12) - r) * 0.8; d = smax(d, y - 1.02, 0.05); d = smin(d, egg(x, y, z, 0, 1.03, 0.02, 0.17, 0.16, 0.145), 0.06); d = smin(d, egg(Math.abs(x), y, z, 0.07, 1.17, 0.07, 0.095, 0.095, 0.085), 0.06); d = smin(d, egg(x, y, z, 0, 1.27, -0.02, 0.165, 0.16, 0.11), 0.06);
    // A frill at the hem.
    const hem = step(0.36, 0.33, y); d -= hem * (0.012 + 0.012 * Math.sin(f * 34)); d = smin(d, sleeve(x, y, z, 0.056, 0.05, 0.92), 0.03) + crease(x, y, z, 0.6); return smax(d, 0.27 - y, 0.008); };
  rig.skin(sculpt(gown, [-0.62, 0.25, -0.33], [0.62, 1.46, 0.33], 0.0115, print, 0.05), cloth({ roughness: 0.9 }), { also: (x, y, z, w) => {
    if (y > 0.95) return; const k = step(0.95, 0.72, y), f = (Math.atan2(x, z) / (Math.PI * 2)) * 6 + 6, i = Math.floor(f) % 6, u = f - Math.floor(f); for (const [n, v] of [...w]) w.set(n, n === 'hips' ? 1 - k : v * (1 - k) * 0.3); w.set(`skirt${i}`, k * (1 - u)); w.set(`skirt${(i + 1) % 6}`, k * u); } });
  // A shawl, crocheted, thrown over.
  const shawl: Sdf = (x, y, z) => { const a = Math.abs(x), low = 1.13 + 0.75 * a - 0.05 * step(0, 0.1, z); let d = smin(egg(x, y, z, 0, 1.3, -0.012, 0.215, 0.17, 0.145), rod(a, y, z, ...S, 0.078, 0.27, 1.29, -0.015, 0.078), 0.05); d = smax(d, low - y + 0.012 * Math.sin(Math.atan2(x, z) * 40), 0.01); d = smax(d, -(Math.hypot(x * 1.1, z - 0.02 - (1.46 - y) * 0.1) - 0.062 - (y < 1.4 ? (1.4 - y) * 0.42 * step(-0.02, 0.05, z) : 0)), 0.02); return d + 0.004 * Math.sin(y * 190 + a * 60) * Math.sin(Math.atan2(x, z) * 34) + crease(x, y, z); };
  rig.skin(sculpt(shawl, [-0.4, 1.02, -0.2], [0.4, 1.48, 0.2], 0.0082, (x, y, z) => { const n = 0.75 + 0.5 * noise(x * 40, y * 40, z * 40), e = step(1.19, 1.15, y - 0.75 * Math.abs(x)); return blend([0.08 * n, 0.24 * n, 0.23 * n], [0.4 * n, 0.33 * n, 0.2 * n], e); }, 0.03), cloth({ bump: 0.0014, roughness: 1 }));
  const o: Face = { wide: 0.97, jaw: 1.02, cheek: 1.12, nose: 1.15, long: 1.35, chin: 1.25, ear: 1.15, old: 1, tone: [0.52, 0.33, 0.255] }, k = 1.32, skin = skinny(), h = headOn(rig, o, k, skin);
  const face = features(rig, o, k, { brow: [0.42, 0.4, 0.38], brows: 0.9, look: gaze('human'), skin });
  const silver: [Rgb, Rgb] = [[0.3, 0.29, 0.29], [0.72, 0.71, 0.7]], where = (x: number, y: number, z: number): boolean => y > 0.115 - 0.55 * Math.max(0, z) - 0 * x || (z < 0.02 && y > -0.03 && !(Math.abs(x) > 0.088 && y < 0.035));
  onHead(rig, k, hairOn('gran-hair', h.own, { count: 15000, length: 0.03, width: 0.0009, fall: 0.1, lie: 0.3, out: 0.4, tuft: 0.75, curl: 1.1, colors: silver, rough: 0.4, keep: where }));
  const bun = pad((x, y, z) => ball(x, y, z, 0, 0.165, -0.035, 0.046) + 0.004 * Math.sin(Math.atan2(y - 0.165, x) * 5 + z * 90), [-0.06, 0.1, -0.1], [0.06, 0.225, 0.03], 0.006, [0.3, 0.3, 0.3]);
  onHead(rig, k, mesh(bun, new THREE.MeshStandardMaterial({ color: 0x8d8a88, roughness: 0.8 }))); onHead(rig, k, hairOn('gran-bun', bun, { count: 5200, length: 0.03, width: 0.0009, fall: 0.1, lie: 0.5, out: 0.35, tuft: 0.9, curl: 1, colors: silver, rough: 0.4 }));
  // Curlers.
  for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.42, c = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.056, 18, 1), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xc5597c : 0x5aa3a8, roughness: 0.45 })); c.position.set(Math.sin(a) * 0.098, 0.125 + Math.cos(a) * 0.036, 0.052 + 0.022 * Math.cos(a * 2)); c.rotation.set(0.3, 0, Math.PI / 2 - a); onHead(rig, k, c); }
  // Glasses.
  { const g = new THREE.Group(), wire = shine(0xb8923f, 0.3); for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0295, 0.0024, 8, 32), wire); r.position.set(s * 0.037, 0.018, 0.106); r.rotation.y = s * 0.16; const l = new THREE.Mesh(new THREE.CircleGeometry(0.0285, 28), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.09, roughness: 0.02, envMapIntensity: 4, clearcoat: 1, depthWrite: false })); l.position.copy(r.position); l.rotation.copy(r.rotation); l.userData.cast = false; const t = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.1, 6), wire); t.rotation.set(Math.PI / 2, 0, -s * 0.24); t.position.set(s * 0.078, 0.02, 0.054); g.add(r, l, t); } const b = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.002, 6, 14, Math.PI), wire); b.position.set(0, 0.02, 0.11); g.add(b); onHead(rig, k, g); }
  // Legs, and slippers that used to be rabbits.
  rig.skin(sculpt((x, y, z) => { const a = Math.abs(x); return smin(rod(a, y, z, ...T, 0.07, ...K, 0.05), rod(a, y, z, ...K, 0.05, ...A, 0.037), 0.03) + rings(a, y, z, [0, 0.16, 0], 0.08, 0.005); }, [-0.2, 0.04, -0.12], [0.2, 0.9, 0.12], 0.011, (_x, y) => (y < 0.36 ? [0.36, 0.3, 0.24] : [0.5, 0.33, 0.26])), cloth());
  const pink: Rgb = [0.62, 0.3, 0.36]; shoes(rig, 'slipper', cloth(), pink, { soft: true, high: 0.0, fat: 1.25, long: 1.02 }).forEach((f) => { const g = (f as THREE.Mesh).geometry; f.add(hairOn('slipper', g, { count: 5200, length: 0.024, width: 0.0011, fall: 0.2, lie: 0.3, out: 0.9, tuft: 0.4, colors: [times(pink, 0.7), times(pink, 1.5)], rough: 0.8 }));
    for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.062, 5, 12), new THREE.MeshStandardMaterial({ color: 0xd99aa6, roughness: 0.9 })); ear.scale.z = 0.5; ear.position.set(s * 0.02, 0.012, 0.1); ear.rotation.set(-0.7, 0, -s * 0.3); const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 10, 8), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1 })); eye.position.set(s * 0.021, -0.028, 0.158); f.add(ear, eye); } const nose = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 8), new THREE.MeshStandardMaterial({ color: 0x2a0c10, roughness: 0.3 })); nose.position.set(0, -0.042, 0.176); f.add(nose); });
  // The stick.
  const stick = new THREE.Group(), wood = solid({ grain: [60, 9, 60], bump: 0.0015, roughness: 0.42, contrast: 0.6 }), c = new THREE.CatmullRomCurve3([[0, -0.78, 0], [0, -0.3, 0.003], [0, 0.02, 0], [0, 0.07, 0.012], [0, 0.1, 0.05], [0, 0.078, 0.092], [0, 0.03, 0.1]].map((p) => new THREE.Vector3(...(p as P3)))), sg = new THREE.TubeGeometry(c, 60, 0.0125, 10); sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sg.getAttribute('position').count * 3).map((_, i) => [0.24, 0.11, 0.045][i % 3]!), 3));
  stick.add(mesh(sg, wood)); const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.035, 14), new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.9 })); tip.position.y = -0.785; stick.add(tip);
  const w = rig.at.get('handR')!, d = new THREE.Vector3(-(W[0] - L[0]), W[1] - L[1], 0).normalize(); stick.position.copy(w).addScaledVector(d, 0.09).add(new THREE.Vector3(0.02, 0, 0)); rig.hold('handR', stick);
  const skinHands = skinny(); skinHands.color.setRGB(0.56, 0.35, 0.27);
  return { hands: hands(rig, skinHands, 1.1), face, extra: { stick } };
};

const cook = (rig: Rig): Pick<Actor, 'hands' | 'extra'> & { face: (f: number[]) => void } => {
  const white: Paint = (x, y, z) => { const n = 0.86 + 0.2 * noise(x * 9, y * 7, z * 9), soup = noise(x * 13 + 3, y * 13, z * 13) > 0.66 && z > 0.05 && y < 1.3; return soup ? [0.33 * n, 0.14 * n, 0.045 * n] : [0.52 * n, 0.43 * n, 0.3 * n]; };
  const coat: Sdf = (x, y, z) => { const a = Math.abs(x); let d = egg(x, y, z, 0, 1.27, 0, 0.165, 0.2, 0.108); d = smin(d, egg(x, y, z, 0, 1.05, 0.03, 0.155, 0.18, 0.135), 0.09); d = smin(d, egg(x, y, z, 0, 0.9, 0, 0.19, 0.16, 0.158), 0.07); d = smin(d, rod(x, y, z, -0.135, 1.38, -0.012, 0.056, 0.135, 1.38, -0.012, 0.056), 0.06); d = smax(d, 0.8 + 0.01 * noise(x * 9, 1, z * 9) - y, 0.012); d += crease(x, y, z, 1); d = smin(d, sleeve(x, y, z, 0.056, 0.05, 0.82), 0.03); d = smin(d, Math.max(Math.abs(Math.hypot(x, (z + 0.012) * 1.05) - 0.066 - (1.5 - y) * 0.2) - 0.008, Math.abs(y - 1.46) - 0.026), 0.012); if (z > 0) d -= 0.004 * step(0.004, 0, Math.max(x - 0.06, y - 1.42)) * step(0.8, 0.82, y); return d - 0.0 * a; };
  rig.skin(sculpt(coat, [-0.6, 0.76, -0.2], [0.6, 1.52, 0.22], 0.0108, white, 0.05), cloth({ scan: { name: 'linen', size: 0.24, deep: 1 } }));
  // An apron down to the knee, tied behind.
  rig.skin(sculpt((x, y, z) => { const w = 0.19 + 0.05 * step(0.95, 0.6, y), shell = Math.abs(coat(x, Math.max(y, 0.86), z) - 0.012 - 0.03 * step(0.9, 0.55, y)) - 0.0045; let d = smax(smax(shell, 0.02 - z, 0.01), Math.abs(x) - w, 0.01); d = smax(d, 0.5 + 0.012 * Math.sin(x * 40) - y, 0.006); d = smax(d, y - 1.02, 0.006); const tie = Math.max(Math.abs(coat(x, y, z) - 0.008) - 0.005, Math.abs(y - 1.01) - 0.014); return Math.min(d + 0.004 * noise(x * 14, y * 9, z * 14), tie); }, [-0.27, 0.47, -0.2], [0.27, 1.05, 0.3], 0.0098, (x, y, z) => { const n = 0.8 + 0.3 * noise(x * 8, y * 6, z * 8), s = noise(x * 9 + 7, y * 9, z * 9) + 0.4 * noise(x * 22, y * 22, z * 22); return s > 1.12 ? [0.24 * n, 0.12 * n, 0.05 * n] : [0.44 * n, 0.37 * n, 0.26 * n]; }, 0.04), cloth({ scan: { name: 'linen', size: 0.3, deep: 1 } }));
  trousers(rig, cloth(), (x, y, z) => { const n = 0.8 + 0.3 * noise(x * 9, y * 6, z * 9), a = Math.atan2(z, Math.abs(x) - 0.09) * 0.085, c = (Math.floor(a / 0.024) + Math.floor(y / 0.024)) % 2; return c ? [0.5 * n, 0.5 * n, 0.5 * n] : [0.05 * n, 0.07 * n, 0.12 * n]; }, { hip: 0.84, leg: 0.94, end: 0.06 });
  shoes(rig, 'clog', leather, [0.3, 0.16, 0.07], { high: 0.0, long: 1.12, fat: 1.12 });
  const o: Face = { wide: 1.0, jaw: 1.0, cheek: 1.5, nose: 1.6, chin: 0.9, ear: 1.15, tone: [0.54, 0.31, 0.215] }, k = 1.3, skin = skinny(), h = headOn(rig, o, k, skin), face = features(rig, o, k, { brow: [0.025, 0.016, 0.012], brows: 1.3, look: gaze('human'), skin }), black: [Rgb, Rgb] = [[0.012, 0.009, 0.008], [0.05, 0.034, 0.026]];
  // A moustache with its ends in the air.
  const mo = pad((x, y, z) => { const a = Math.abs(x); return smin(rod(a, y, z, 0.004, -0.035, 0.096, 0.009, 0.04, -0.042, 0.084, 0.0085), rod(a, y, z, 0.04, -0.042, 0.084, 0.0085, 0.078, -0.016, 0.064, 0.0032), 0.008); }, [-0.09, -0.06, 0.05], [0.09, 0.0, 0.112], 0.0036, black[0]); onHead(rig, k, mesh(mo, solid({ grain: [300, 90, 300], bump: 0.001, roughness: 0.7 }))); onHead(rig, k, hairOn('cook-mo', mo, { count: 2400, length: 0.013, width: 0.0008, fall: 0, lie: 0.85, out: 0.25, tuft: 0.4, colors: black }));
  { const p = h.own.getAttribute('position'), g = h.own.clone(), i: number[] = [], ix = g.index!; for (let q = 0; q < ix.count; q += 3) { const v = ix.getX(q), x = Math.abs(p.getX(v)), y = p.getY(v), z = p.getZ(v); if (y > -0.01 && y < 0.075 && z < 0.02 && x > 0.05 - Math.max(0, -z) && Math.hypot(y - 0.005, z + 0.005) > 0.03) i.push(ix.getX(q), ix.getX(q + 1), ix.getX(q + 2)); } g.setIndex(i); onHead(rig, k, hairOn('cook-hair', g, { count: 5200, length: 0.024, width: 0.0008, fall: 0.6, lie: 0.7, out: 0.4, tuft: 0.4, curl: 0.4, colors: black })); }
  // The hat: starched below, a cloud above.
  const hat = sculpt((x, y, z) => { const q = z + 0.015, a = Math.atan2(x, q), r = Math.hypot(x, q), band = Math.max(Math.abs(r - 0.098 - 0.06 * (y - 0.06)) - 0.0035, Math.abs(y - 0.125) - 0.062); let top = egg(x, y, q, 0.012, 0.235, 0, 0.135, 0.075, 0.13); top = smin(top, rod(x, y, q, 0, 0.17, 0, 0.099, 0, 0.21, 0, 0.115), 0.03); top += 0.0065 * Math.sin(a * 17) * step(0.32, 0.2, y) * step(0.02, 0.09, r) + 0.006 * noise(x * 18, y * 18, z * 18); return smin(band, smax(top, 0.165 - y, 0.01), 0.008); }, [-0.16, 0.05, -0.17], [0.17, 0.33, 0.14], 0.0058, (x, y, z) => times([0.56, 0.47, 0.34], 0.88 + 0.2 * noise(x * 12, y * 12, z * 12)), 0.03), cap = mesh(hat, cloth({ scan: { name: 'linen', size: 0.2, deep: 1 } })); cap.rotation.set(-0.1, 0, -0.07); onHead(rig, k, cap);
  { const scarf = sculpt((x, y, z) => { let d = Math.hypot(Math.hypot(x, (z + 0.005) * 1.02) - 0.078, (y - 1.478) * 0.8) - 0.016; d = smin(d, rod(Math.abs(x), y, z, 0.004, 1.455, 0.088, 0.012, 0.036, 1.405, 0.105, 0.017), 0.01); return d + 0.003 * noise(x * 40, y * 40, z * 40); }, [-0.12, 1.37, -0.12], [0.12, 1.52, 0.14], 0.0058, (x, y, z) => times([0.42, 0.03, 0.025], 0.8 + 0.4 * noise(x * 30, y * 30, z * 30)), 0.02); rig.hold('chest', mesh(scarf, cloth())); }
  // His instrument.
  const pan = new THREE.Group(), iron = new THREE.MeshStandardMaterial({ color: 0x17181a, metalness: 0.7, roughness: 0.42 }), dish = mesh(new THREE.LatheGeometry([[0, 0], [0.115, 0], [0.128, 0.006], [0.152, 0.042], [0.158, 0.043], [0.133, -0.001], [0.118, -0.007], [0, -0.007]].map(([a, b]) => new THREE.Vector2(a, b)), 48), iron), grip = mesh(new THREE.CapsuleGeometry(0.0125, 0.2, 6, 14), iron); dish.rotation.x = Math.PI / 2; dish.position.set(0, -0.33, 0); grip.scale.z = 0.55; grip.position.set(0, -0.09, 0); pan.add(dish, grip); { const w = rig.at.get('handR')!; pan.position.copy(w).add(new THREE.Vector3(-0.03, -0.08, 0.028)); pan.rotation.set(-1.35, 0, 0.25); rig.hold('handR', pan); }
  return { hands: hands(rig, skin, 1.2), face, extra: { pan } };
};

const thief = (rig: Rig): Pick<Actor, 'hands' | 'extra'> & { face: (f: number[]) => void } => {
  const jersey: Paint = (x, y, z) => { const n = 0.85 + 0.3 * noise(x * 12, y * 12, z * 12), a = Math.abs(x), t = a > 0.2 ? ((a - 0.2) * 0.72 - (y - 1.36) * 0.7) / 0.075 : (1.4 - y) / 0.075; return t - Math.floor(t) < 0.5 ? [0.55 * n, 0.52 * n, 0.45 * n] : [0.02 * n, 0.021 * n, 0.026 * n]; };
  const top: Sdf = (x, y, z) => { let d = egg(x, y, z, 0, 1.26, 0, 0.17, 0.2, 0.108); d = smin(d, egg(x, y, z, 0, 1.04, 0.01, 0.142, 0.16, 0.108), 0.09); d = smin(d, rod(x, y, z, -0.135, 1.378, -0.012, 0.054, 0.135, 1.378, -0.012, 0.054), 0.06); d = smin(d, sleeve(x, y, z, 0.053, 0.043, 0.93), 0.03); d = smin(d, rod(x, y, z, 0, 1.4, -0.015, 0.066, 0, 1.49, -0.012, 0.06), 0.03); return smax(d + crease(x, y, z, 0.9), 0.93 - y, 0.01); };
  rig.skin(sculpt(top, [-0.6, 0.9, -0.17], [0.6, 1.56, 0.17], 0.0105, jersey, 0.045), cloth({ roughness: 1 }));
  trousers(rig, cloth(), (x, y, z) => { const n = 0.8 + 0.4 * noise(x * 9, y * 6, z * 9), knee = Math.hypot(x + 0.105, y - 0.5) < 0.06 && z > 0; return knee ? [0.09 * n, 0.06 * n, 0.04 * n] : [0.035 * n, 0.033 * n, 0.036 * n]; }, { hip: 0.95, leg: 0.88, end: 0.07 });
  shoes(rig, 'plimsoll', leather, [0.05, 0.045, 0.045], { high: 0.02, long: 1.18 });
  const o: Face = { wide: 0.95, jaw: 0.9, cheek: 0.95, nose: 1.25, long: 1.7, chin: 1.4, ear: 1.2, tone: [0.47, 0.3, 0.215], mask: true, paint: (_x, y, z, c) => (y < -0.028 && z > -0.02 ? blend(c, [0.1, 0.085, 0.08], 0.42) : c) }, k = 1.28, skin = skinny(); headOn(rig, o, k, skin);
  const face = features(rig, o, k, { brow: [0.02, 0.015, 0.012], brows: 1.1, look: gaze('human'), skin });
  // A knitted cap, and the ends of the mask behind.
  const cap = sculpt((x, y, z) => { let d = egg(x, y, z, 0, 0.066, -0.022, 0.099, 0.101, 0.113); d = smax(d, 0.064 + 0.2 * z - y, 0.008); const r = Math.max(Math.abs(Math.hypot(x, (z + 0.022) * 0.88) - 0.098) - 0.009, Math.abs(y - 0.075 - 0.2 * z) - 0.017); d = smin(d, r, 0.008); return d + 0.0022 * Math.sin(Math.atan2(x, z + 0.02) * 60); }, [-0.125, 0.02, -0.15], [0.125, 0.18, 0.12], 0.0052, (x, y, z) => times([0.045, 0.047, 0.055], 0.8 + 0.4 * noise(x * 50, y * 50, z * 50)), 0.02); onHead(rig, k, mesh(cap, cloth({ roughness: 1 })));
  // The sack, and what is in it.
  const sack = new THREE.Group(), bag = sculpt((x, y, z) => { const f = Math.atan2(x, z), neck = step(-0.12, 0.0, y); let d = smin(egg(x, y, z, 0, -0.27, 0, 0.17, 0.17, 0.155), egg(x, y, z, 0.03, -0.15, 0, 0.1, 0.13, 0.1), 0.08); d = smin(d, egg(x, y, z, -0.09, -0.3, 0.06, 0.08, 0.07, 0.08), 0.05); d = smin(d, rod(x, y, z, 0, -0.08, 0, 0.036, 0, 0.05, 0, 0.055), 0.04); return smax(d + 0.007 * neck * Math.sin(f * 11) + 0.009 * noise(x * 13, y * 13, z * 13), y - 0.055, 0.01); }, [-0.21, -0.46, -0.19], [0.21, 0.07, 0.19], 0.0095, (x, y, z) => times([0.36, 0.26, 0.14], 0.72 + 0.45 * noise(x * 14, y * 14, z * 14)), 0.05); sack.add(mesh(bag, cloth({ scan: { name: 'linen', size: 0.4, deep: 1 } })));
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.006, 8, 24), new THREE.MeshStandardMaterial({ color: 0x4a3418, roughness: 1 })); cord.rotation.x = Math.PI / 2; cord.position.y = -0.055; sack.add(cord);
  { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.008, 0.3, 8), shine(0xd8b257, 0.2)); g.position.set(0.05, 0.04, 0.0); g.rotation.z = -0.5; const cup = new THREE.Mesh(new THREE.LatheGeometry([[0.004, 0], [0.012, 0.01], [0.034, 0.03], [0.03, 0.055], [0.034, 0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 20), shine(0xd8b257, 0.2)); cup.position.set(0.115, 0.165, 0); cup.rotation.z = -0.5; sack.add(g, cup); }
  const w = rig.at.get('handL')!; sack.position.copy(w).add(new THREE.Vector3(0.05, -0.07, 0.01)); rig.hold('handL', sack);
  const glove = cloth(); glove.color.setRGB(0.05, 0.05, 0.055);
  return { hands: hands(rig, glove, 1.18), face, extra: { sack } };
};

const straw = (rig: Rig): Pick<Actor, 'hands' | 'extra'> & { face: (f: number[]) => void } => {
  const plaid: Paint = (x, y, z) => { const n = 0.75 + 0.4 * noise(x * 9, y * 9, z * 9), a = Math.abs(x), u = (a > 0.2 ? a * 0.7 - y * 0.7 : y) / 0.085, v = (a > 0.2 ? a * 0.7 + y * 0.7 : Math.atan2(x, z) * 0.17) / 0.085, p = u - Math.floor(u) < 0.42, q = v - Math.floor(v) < 0.42; const patch = Math.max(Math.abs(x + 0.07), Math.abs(y - 1.14)) < 0.048 && z > 0; if (patch) return [0.13 * n, 0.2 * n, 0.3 * n]; return p && q ? [0.2 * n, 0.02 * n, 0.018 * n] : p || q ? [0.32 * n, 0.045 * n, 0.035 * n] : [0.42 * n, 0.33 * n, 0.2 * n]; };
  const shirt: Sdf = (x, y, z) => { let d = egg(x, y, z, 0, 1.24, 0, 0.165, 0.2, 0.115); d = smin(d, egg(x, y, z, 0, 1.03, 0.01, 0.155, 0.16, 0.12), 0.09); d = smin(d, rod(x, y, z, -0.14, 1.38, -0.012, 0.055, 0.14, 1.38, -0.012, 0.055), 0.06); d = smin(d, sleeve(x, y, z, 0.06, 0.055, 0.82), 0.03); return smax(d + crease(x, y, z, 1.7), 0.86 + 0.02 * noise(x * 14, 2, z * 14) - y, 0.01); };
  const g = sculpt(shirt, [-0.62, 0.82, -0.19], [0.62, 1.47, 0.19], 0.0115, plaid, 0.05); rig.skin(g, cloth());
  trousers(rig, cloth(), (x, y, z) => { const n = 0.75 + 0.45 * noise(x * 8, y * 6, z * 8), p = Math.max(Math.abs(x - 0.1), Math.abs(y - 0.5)) < 0.052 && z > 0; return p ? [0.36 * n, 0.1 * n, 0.06 * n] : [0.09 * n, 0.105 * n, 0.14 * n]; }, { leg: 1.0, cuff: 1.2, end: 0.1 });
  shoes(rig, 'boot', leather, [0.02, 0.018, 0.017], { high: 0.09, long: 1.06 });
  const gold: [Rgb, Rgb] = [[0.3, 0.19, 0.05], [0.66, 0.47, 0.16]], tuft = (key: string, at: P3, dir: P3, bone: string, r: number, n: number, l: number): void => { const p: number[] = [], q: number[] = []; for (let i = 0; i < 160; i++) { const a = Math.random() * 6.283, s = Math.sqrt(Math.random()) * r, u = new THREE.Vector3(...dir).normalize(), e = new THREE.Vector3(Math.cos(a), Math.sin(a * 1.3), Math.sin(a)).addScaledVector(u, -new THREE.Vector3(Math.cos(a), Math.sin(a * 1.3), Math.sin(a)).dot(u)).normalize(); p.push(at[0] + e.x * s, at[1] + e.y * s, at[2] + e.z * s); const k = u.addScaledVector(e, 0.5 * s / r).normalize(); q.push(k.x, k.y, k.z); } const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); const m = strands(key, f, { count: n, length: l, width: 0.0021, fall: 0.12, lie: 0, out: 1, tuft: 0.1, curl: 0.2, colors: gold, rough: 0.45, cast: true }); rig.hold(bone, m); };
  for (const s of [-1, 1]) { const e = along(L, W, 0.8); tuft(`cuff${s}`, [e[0] * s, e[1], e[2]], [0.17 * s, -0.175, 0.02], s > 0 ? 'foreL' : 'foreR', 0.04, 420, 0.13); tuft(`leg${s}`, [A[0] * s, 0.15, A[2]], [0, -1, 0.1], s > 0 ? 'shinL' : 'shinR', 0.055, 260, 0.1); }
  tuft('neck', [0, 1.46, 0], [0, 1, 0.5], 'chest', 0.07, 420, 0.09); tuft('waist', [0, 0.9, 0.11], [0, -0.5, 1], 'hips', 0.06, 130, 0.09);
  const o: Face = { nose: 1, chin: 1, tone: [0.46, 0.33, 0.17], sack: true }, k = 1.3, m = cloth({ scan: { name: 'linen', size: 0.36, deep: 1 } }); headOn(rig, o, k, m);
  const face = features(rig, o, k, { look: m, skin: m, button: true, brow: null });
  // Stitches across the mouth.
  for (let i = -3; i <= 3; i++) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.0021, 0.017, 3, 6), new THREE.MeshStandardMaterial({ color: 0x0d0a08, roughness: 0.9 })); c.position.set(i * 0.0145, -0.057 - 1.6 * (i * 0.0145) ** 2, 0.0945 - 3.2 * (i * 0.0145) ** 2); c.rotation.z = i * 0.09; onHead(rig, k, c); }
  // The hat.
  const hat = sculpt((x, y, z) => { const r = Math.hypot(x, z), f = Math.atan2(x, z), wave = 0.014 * Math.sin(f * 2 + 0.6) + 0.007 * Math.sin(f * 5); let d = Math.max(Math.abs(y - wave * step(0.1, 0.19, r) + 0.02 * step(0.12, 0.2, r)) - 0.0065, r - 0.2 - 0.008 * noise(x * 20, 0, z * 20)); d = smin(d, smin(rod(x, y, z, 0, 0.0, 0, 0.098, 0, 0.045, 0, 0.088), rod(x, y, z, 0, 0.07, 0, 0.07, 0.035, 0.155, -0.02, 0.028), 0.05), 0.02); return smax(d, -egg(x, y, z, 0, -0.03, 0, 0.088, 0.075, 0.088), 0.01) + 0.004 * noise(x * 25, y * 25, z * 25); }, [-0.23, -0.06, -0.23], [0.23, 0.2, 0.23], 0.0085, (x, y, z) => { const n = 0.7 + 0.5 * noise(x * 12, y * 12, z * 12); return Math.abs(y - 0.03) < 0.014 && Math.hypot(x, z) < 0.12 ? [0.2 * n, 0.03 * n, 0.025 * n] : [0.13 * n, 0.09 * n, 0.05 * n]; }, 0.03);
  const hm = mesh(hat, cloth({ roughness: 1 })); hm.position.set(0, 0.105, -0.012); hm.rotation.set(-0.12, 0, 0.09); onHead(rig, k, hm); { const p: number[] = [], q: number[] = []; for (let i = 0; i < 200; i++) { const a = Math.random() * 6.283; if (Math.cos(a) > 0.72) continue; p.push(Math.sin(a) * 0.1, 0.095, Math.cos(a) * 0.1 - 0.01); q.push(Math.sin(a) * 0.8, -0.5, Math.cos(a) * 0.8); } const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); onHead(rig, k, strands('strawhair', f, { count: 360, length: 0.1, width: 0.002, fall: 0.3, lie: 0.2, out: 1, tuft: 0.1, curl: 0.2, colors: gold })); }
  const glove = cloth(); glove.color.setRGB(0.42, 0.33, 0.2);
  return { hands: hands(rig, glove, 1.2), face, extra: {} };
};

const statue = (rig: Rig): Pick<Actor, 'hands' | 'extra'> & { face: (f: number[]) => void } => {
  const m = solid(bronze);
  const coat: Sdf = (x, y, z) => { const a = Math.abs(x), f = Math.atan2(x, z); let d = egg(x, y, z, 0, 1.26, 0, 0.18, 0.2, 0.115); d = smin(d, egg(x, y, z, 0, 1.06, 0.01, 0.142, 0.15, 0.112), 0.08); d = smin(d, rod(x, y, z, -0.14, 1.38, -0.012, 0.06, 0.14, 1.38, -0.012, 0.06), 0.06);
    let s = (Math.hypot(x, z * 1.2) - 0.145 - 0.12 * step(1.0, 0.6, y) - 0.009 * Math.sin(f * 9) * step(0.95, 0.6, y)) * 0.8; s = smax(s, y - 1.02, 0.04); s = smax(s, 0.6 - y, 0.01); s = smax(s, -(a - 0.05 - (1.0 - y) * 0.35) * (z > 0 ? 1 : -9), 0.02); s = Math.max(s, -(Math.hypot(x, z * 1.2) - 0.12 - 0.12 * step(1.0, 0.6, y))); d = smin(d, s, 0.03);
    d = smin(d, sleeve(x, y, z, 0.06, 0.05, 0.9), 0.03); if (z > 0) { d -= 0.008 * step(0.006, 0, Math.abs(a - 0.03 - (1.45 - y) * 0.09) - 0.026) * step(1.05, 1.15, y); } d = smin(d, egg(x, y, z, 0, 1.43, 0.055, 0.035, 0.03, 0.02), 0.01); d = smin(d, Math.max(Math.abs(Math.hypot(x, z + 0.012) - 0.064) - 0.01, Math.abs(y - 1.47) - 0.036), 0.012); return d + crease(x, y, z, 0.8); };
  rig.skin(sculpt(coat, [-0.62, 0.58, -0.25], [0.62, 1.54, 0.25], 0.0115, patina, 0.04), m); trousers(rig, m, patina, { hip: 0.95, leg: 0.92, end: 0.06 }); shoes(rig, 'bronze', m, [0.3, 0.17, 0.075], { high: 0.09 });
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), shine(0xb87a38, 0.3)); b.scale.z = 0.5; b.position.set(0, 1.34 - i * 0.08, front(coat, 0, 1.34 - i * 0.08) + 0.003); rig.hold(i < 3 ? 'chest' : 'spine', b); }
  const o: Face = { wide: 1, jaw: 1.1, cheek: 1, nose: 1.3, long: 1.2, chin: 1.35, tone: [0.3, 0.2, 0.1] }, k = 1.28; headOn(rig, o, k, m, patina);
  const blank = new THREE.MeshStandardMaterial({ color: 0x8a7a50, metalness: 0.9, roughness: 0.28 }); blank.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = normalize(position);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float a = acos(clamp(vAt.z, -1., 1.)); diffuseColor.rgb *= mix(1.25, .10, smoothstep(.36, .30, a)) + 2. * smoothstep(.13, .10, length(vAt.xy - vec2(-.1, .14))) * step(0., vAt.z); }'); };
  const face = features(rig, o, k, { look: blank, skin: m, metal: true, brows: 1.7 });
  const mo = pad((x, y, z) => { const a = Math.abs(x); return smin(smin(rod(a, y, z, 0.004, -0.036, 0.094, 0.012, 0.04, -0.046, 0.078, 0.0125), rod(a, y, z, 0.04, -0.046, 0.078, 0.0125, 0.078, -0.022, 0.05, 0.004), 0.01), egg(a, y, z, 0.078, -0.04, 0.012, 0.014, 0.045, 0.03), 0.01) + 0.0016 * Math.sin((y * 1.6 + a * 0.7) * 420); }, [-0.1, -0.1, -0.03], [0.1, 0.01, 0.12], 0.0042, [0.26, 0.17, 0.08]); onHead(rig, k, mesh(mo, m));
  const hair = pad((x, y, z) => smax(egg(x, y, z, 0, 0.055, -0.03, 0.1, 0.104, 0.112), 0.075 * step(-0.02, 0.05, z) - 0.05 * step(0.0, -0.05, z) - y + 0.0, 0.015) + 0.0011 * Math.sin((Math.atan2(x, z) * 0.1 + y * 0.6) * 150 + 2 * noise(x * 30, y * 20, z * 30)), [-0.12, -0.07, -0.16], [0.12, 0.175, 0.1], 0.006, [0.26, 0.18, 0.08]); onHead(rig, k, mesh(hair, m));
  // A top hat, and the pigeon who lives there.
  const hat = new THREE.Group(), hg = new THREE.LatheGeometry([[0, 0.17], [0.1, 0.17], [0.112, 0.162], [0.1, 0.08], [0.104, 0.012], [0.15, 0.006], [0.168, 0.016], [0.17, 0.008], [0.15, -0.006], [0.09, -0.006]].map(([a, b]) => new THREE.Vector2(a, b)), 44), cs = new Float32Array(hg.getAttribute('position').count * 3); for (let i = 0; i < cs.length / 3; i++) { const p = hg.getAttribute('position'); cs.set(patina(p.getX(i), p.getY(i) * 2, p.getZ(i)), i * 3); } hg.setAttribute('color', new THREE.BufferAttribute(cs, 3)); hat.add(mesh(hg, m)); hat.position.set(0, 0.122, -0.02); hat.rotation.x = -0.08; onHead(rig, k, hat);
  const bird = new THREE.Group(), grey: Paint = (x, y, z) => { const n = 0.85 + 0.3 * noise(x * 60, y * 60, z * 60); return z > 0.028 && y > 0.05 ? [0.08 * n, 0.2 * n, 0.17 * n] : Math.abs(z + 0.035) < 0.006 || Math.abs(z + 0.055) < 0.006 ? [0.03, 0.03, 0.035] : [0.26 * n, 0.28 * n, 0.33 * n]; };
  bird.add(mesh(sculpt((x, y, z) => { let d = egg(x, y, z, 0, 0.042, -0.01, 0.033, 0.034, 0.055); d = smin(d, rod(x, y, z, 0, 0.055, 0.03, 0.021, 0, 0.094, 0.044, 0.0165), 0.02); d = smin(d, egg(x, y, z, 0, 0.034, -0.085, 0.017, 0.006, 0.045), 0.02); return smin(d, egg(Math.abs(x), y, z, 0.03, 0.045, -0.03, 0.008, 0.02, 0.05), 0.008); }, [-0.05, 0, -0.14], [0.05, 0.12, 0.075], 0.0045, grey, 0.015), solid({ grain: [200, 200, 90], bump: 0.0008, roughness: 0.6, contrast: 0.4 }))); { const beak = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.02, 8), new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.5 })); beak.rotation.x = Math.PI / 2 + 0.15; beak.position.set(0, 0.092, 0.068); bird.add(beak); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd2501c, roughness: 0.1 })); e.position.set(s * 0.0145, 0.099, 0.049); bird.add(e); } }
  bird.scale.setScalar(1.25); bird.position.set(0.02, 0.17, 0); bird.rotation.y = 0.7; hat.add(bird);
  const hm = solid(bronze); hm.color.setRGB(0.36, 0.21, 0.095);
  return { hands: hands(rig, hm, 1.2), face, extra: { hat, bird } };
};

/** Somebody. `size`: how tall next to a grown man. */
export const actor = (who: Who): Actor => named(who, () => {
  const rig = human(), made = { police, cook, grandma, thief, straw, statue }[who](rig), size = { police: 1.06, cook: 1.08, grandma: 0.9, thief: 1.02, straw: 1.02, statue: 1.12 }[who];
  rig.root.scale.setScalar(size);
  const person = new Person(rig, size);
  person.face = made.face;
  return { rig, person, hands: made.hands, extra: made.extra };
});
