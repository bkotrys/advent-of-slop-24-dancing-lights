import * as THREE from 'three';
import { prop, scanned, shadeOf } from './clad';
import type { Leaf } from './clad';
import { scans } from './sdf';
import type { Kit, Rgb } from './kit';

const some = (a: number): number => (Math.random() * 2 - 1) * a, pick = <T>(l: T[]): T => l[Math.floor(Math.random() * l.length)]!;
type P = [number, number, number];
export type Spot = { x: number; y?: number; z: number; s?: number; ry?: number; lean?: number; tone?: Rgb; high?: number };

/** Many of one thing, kept in pieces of the street. */
export const crowd = (into: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, spots: Spot[], o: { cast?: boolean; shade?: THREE.Material; wide?: number } = {}): THREE.InstancedMesh[] => {
  const cells = new Map<number, Spot[]>(); for (const s of spots) { const k = Math.floor(s.x / (o.wide ?? 13)); cells.set(k, [...(cells.get(k) ?? []), s]); }
  return [...cells.values()].map((list) => {
    const all = new THREE.InstancedMesh(g, m, list.length), q = new THREE.Matrix4(), e = new THREE.Euler(), t = new THREE.Vector3(), r = new THREE.Quaternion(), k = new THREE.Vector3();
    list.forEach((s, i) => { const z = s.s ?? 1; all.setMatrixAt(i, q.compose(t.set(s.x, s.y ?? 0, s.z), r.setFromEuler(e.set(some(s.lean ?? 0), s.ry ?? Math.random() * 6.28, some(s.lean ?? 0))), k.set(z, z * (s.high ?? 1), z))); if (s.tone) all.setColorAt(i, new THREE.Color(...s.tone)); });
    all.computeBoundingSphere(); all.castShadow = o.cast ?? true; all.receiveShadow = true; if (o.shade) all.customDepthMaterial = o.shade; into.add(all);
    return all;
  });
};

const looks = new Map<string, THREE.MeshStandardMaterial>();
export const look = (o: Leaf): THREE.MeshStandardMaterial => { const k = JSON.stringify(o); if (!looks.has(k)) looks.set(k, scanned(o)); return looks.get(k)!; };
/** Spreads the given spots over all the plants of one scan. */
export const plants = (into: THREE.Object3D, name: string, kinds: number[], o: Leaf, spots: Spot[], cast = true): THREE.InstancedMesh[] => {
  const by = kinds.map(() => [] as Spot[]); spots.forEach((s, i) => by[i % kinds.length]!.push(s));
  return kinds.flatMap((k, i) => (by[i]!.length ? crowd(into, prop(`${name}.${k}`), look(o), by[i]!, { cast, shade: shadeOf(o.scan) }) : []));
};

/** Cards that show parts of one picture: each has a foot, a way to grow, a side, a size, and its place in the picture. */
class Cards {
  readonly p: number[] = []; readonly n: number[] = []; readonly t: number[] = []; readonly i: number[] = [];
  add(foot: THREE.Vector3, way: THREE.Vector3, side: THREE.Vector3, long: number, rect: [x0: number, y0: number, x1: number, y1: number, stem: number], bow = 0, soft?: THREE.Vector3): void {
    const [x0, y0, x1, y1, stem] = rect, wide = long * ((x1 - x0) / (y1 - y0)), face = new THREE.Vector3().crossVectors(side, way).normalize(), from = this.p.length / 3, off = (stem - x0) / (x1 - x0);
    for (const v of [0, 0.5, 1]) for (const u of [0, 1]) {
      const q = foot.clone().addScaledVector(way, v * long).addScaledVector(side, (u - off) * wide).addScaledVector(face, -bow * long * v * v);
      this.p.push(q.x, q.y, q.z); const f = face.clone().addScaledVector(way, bow * v * 1.6).addScaledVector(side, (u - 0.5) * 0.5); if (soft) f.lerp(soft, 0.5); f.normalize(); this.n.push(f.x, f.y, f.z); this.t.push(x0 + (x1 - x0) * u, 1 - (y1 + (y0 - y1) * v));
    }
    for (const a of [0, 2]) this.i.push(from + a, from + a + 1, from + a + 3, from + a, from + a + 3, from + a + 2);
  }
  geometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setIndex(this.i); return g; }
}

const LEAVES = ([[5, 5, 43, 152, 21], [50, 9, 101, 117, 86], [107, 8, 146, 112, 128], [154, 11, 196, 114, 172], [207, 5, 247, 123, 230], [4, 188, 54, 299, 20], [63, 173, 108, 299, 95], [126, 180, 169, 299, 148]] as const).map((r) => r.map((v) => v / 300) as [number, number, number, number, number]);
/** A twig with its leaves, thirty centimetres long. */
const spray = (): THREE.BufferGeometry => {
  const c = new Cards(), up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < 9; k++) { const u = (k + 0.5) / 9, a = k * 2.4 + some(0.4), out = new THREE.Vector3(Math.cos(a), 0.35 + 0.9 * u, Math.sin(a)).normalize(), side = new THREE.Vector3().crossVectors(out, up).normalize(); side.applyAxisAngle(out, some(0.7)); c.add(new THREE.Vector3(0, u * 0.27, 0), out, side, 0.12 + Math.random() * 0.06, LEAVES[k % 8]!, 0.22 + Math.random() * 0.25); }
  return c.geometry();
};

/** A broad old tree: it forks until it is thin enough for leaves. */
export const oak = (into: THREE.Object3D, kit: Kit, x: number, z: number, high: number, strong: boolean): THREE.InstancedMesh[] => {
  const tips: { at: THREE.Vector3; way: THREE.Vector3; s: number }[] = [], heart = new THREE.Vector3(x, high * 0.98, z), bark: Rgb = [0.12, 0.1, 0.085];
  const grow = (from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, deep: number): void => {
    const steps = deep < 2 ? 4 : 2, line = [from.clone()], w = way.clone(), at = from.clone();
    for (let k = 0; k < steps; k++) { w.add(new THREE.Vector3(some(0.17), some(0.1) + 0.05 * deep, some(0.17))).normalize(); at.addScaledVector(w, long / steps); line.push(at.clone()); }
    if (deep < 5) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), steps * (deep < 2 ? 5 : 2), thick, deep < 2 ? 12 : 6), p = g.getAttribute('position'), ring = (deep < 2 ? 12 : 6) + 1, n = p.count / ring, c = new THREE.CatmullRomCurve3(line);
      for (let r = 0; r < n; r++) { const u = r / (n - 1), m = c.getPointAt(u), s = (1 - 0.36 * u) * (deep === 0 ? 1 + 1.1 * Math.exp(-u * 7) : 1); for (let k = 0; k < ring; k++) { const i = r * ring + k, b = 1 + (deep < 2 ? 0.1 * Math.sin((k / 12) * 6.283 * 3 + r * 0.4) + 0.07 * Math.sin((k / 12) * 6.283 * 5 - r * 0.9) : 0); p.setXYZ(i, m.x + (p.getX(i) - m.x) * s * b, m.y + (p.getY(i) - m.y) * s, m.z + (p.getZ(i) - m.z) * s * b); } }
      g.computeVertexNormals(); kit.shape('limb', g, bark); }
    if (deep >= 3) for (let k = 0; k < (deep === 3 ? 4 : 8); k++) { const u = 0.25 + 0.75 * Math.random(); tips.push({ at: line[0]!.clone().lerp(at, u).add(new THREE.Vector3(some(0.11), some(0.09), some(0.11))), way: new THREE.Vector3(some(1), some(0.8) + 0.25, some(1)).addScaledVector(w, 0.7).normalize(), s: 0.85 + Math.random() * 0.5 }); }
    if (deep >= 4) return;
    const forks = deep === 0 ? 6 : deep === 1 ? 5 : deep === 2 ? 4 : 3, turn = Math.random() * 6.28;
    for (let k = 0; k < forks; k++) {
      const u = deep === 0 ? 0.62 + 0.38 * (k / (forks - 1)) : 0.42 + 0.58 * (k / (forks - 1)), a = turn + k * 2.4, open = deep === 0 ? 0.95 - 0.35 * (k / forks) : 0.8, f = line[0]!.clone().lerp(at, u); const c = new THREE.CatmullRomCurve3(line).getPointAt(u); f.copy(c);
      const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), q = w.clone().multiplyScalar(Math.cos(open)).addScaledVector(side, Math.sin(open)); if (q.y < -0.1) q.y *= 0.3;
      grow(f, q.normalize(), long * (deep === 0 ? 0.56 : 0.66) * (0.85 + Math.random() * 0.3), thick * (1 - 0.36 * u) * 0.62, deep + 1);
    }
  };
  grow(new THREE.Vector3(x, -0.12, z), new THREE.Vector3(some(0.06), 1, some(0.05)).normalize(), high * 0.62, high * 0.05, 0);
  const g = spray(), list = strong ? tips : tips.filter((_, i) => i % 2), all = new THREE.InstancedMesh(g, look({ scan: 'leaf', cut: true, thin: 0.55, rough: 0.52, wind: 0.09 }), list.length), up = new THREE.Vector3(0, 1, 0), q = new THREE.Matrix4();
  list.forEach((t, i) => { all.setMatrixAt(i, q.compose(t.at, new THREE.Quaternion().setFromUnitVectors(up, t.way), new THREE.Vector3(t.s, t.s, t.s).multiplyScalar(strong ? 1.25 : 1.6))); const deep = Math.min(1, t.at.distanceTo(heart) / (high * 0.42)), l = (0.28 + 0.62 * deep) * (0.8 + 0.4 * Math.random()); all.setColorAt(i, new THREE.Color(l * 0.8, l * 0.92, l * 0.75)); });
  all.computeBoundingSphere(); all.castShadow = all.receiveShadow = true; all.customDepthMaterial = shadeOf('leaf'); into.add(all);
  return [all];
};

const TWIGS = ([[215, 282, 450, 546, 338], [458, 28, 657, 259, 566], [444, 317, 669, 582, 552]] as const).map((r) => r.map((v) => v / 700) as [number, number, number, number, number]);
/** A fir, ten metres high, out of real twigs. `fine`: how many boughs. */
export const fir = (rings: number, fine: number, twist = 0.8): THREE.BufferGeometry => {
  const c = new Cards(), up = new THREE.Vector3(0, 1, 0);
  for (let r = 0; r < rings; r++) {
    const u = (r + Math.random() * 0.5) / rings, y = 0.7 + 9.1 * u, reach = 2.5 * (1 - u) ** 0.88 + 0.13, n = Math.max(3, Math.round(fine * (1 - 0.45 * u)));
    for (let k = 0; k < n; k++) {
      const a = r * 1.1 + (k / n) * 6.283 + some(0.25), long = reach * (0.8 + Math.random() * 0.35), sag = 0.36 - 0.42 * u + some(0.08), out = new THREE.Vector3(Math.cos(a), -sag, Math.sin(a)).normalize(), side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), soft = new THREE.Vector3(Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7), foot = new THREE.Vector3(0, y, 0), parts = fine > 6 ? 3 : 2;
      for (let j = 0; j < parts; j++) { const t = j / parts, size = (long / parts) * (1.7 - 0.45 * t), at = foot.clone().addScaledVector(out, long * t * 0.86); at.y -= long * 0.12 * t * t; const tilt = side.clone().applyAxisAngle(out, some(twist));
        c.add(at, out.clone().addScaledVector(up, some(0.12)).normalize(), tilt, size, pick(TWIGS), 0.14, soft);
        if (fine > 6 && j < 2) for (const s of [-1, 1]) c.add(at, out.clone().addScaledVector(side, s * 0.9).addScaledVector(up, -0.12).normalize(), side.clone().addScaledVector(out, -s * 0.9).normalize(), size * 0.62, pick(TWIGS), 0.18, soft); }
    }
  }
  // Dark inside, so that no sky shows through the middle.
  for (const [thick, foot, top] of [[0.62, 0.5, 8.6], [0.15, 0, 10.05]] as const) { const from = c.p.length / 3, spot = [338 / 700, 1 - 432 / 700]; for (let k = 0; k <= 6; k++) { const a = (k / 6) * 6.283; c.p.push(Math.cos(a) * thick, foot, Math.sin(a) * thick, 0, top, 0); c.n.push(Math.cos(a), 0.2, Math.sin(a), Math.cos(a), 0.2, Math.sin(a)); c.t.push(...spot, ...spot); } for (let k = 0; k < 6; k++) c.i.push(from + k * 2, from + k * 2 + 1, from + k * 2 + 2); }
  for (const a of [0, 2.1, 4.2]) c.add(new THREE.Vector3(0, 9.2, 0), up, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 0.95, [312 / 700, 282 / 700, 366 / 700, 546 / 700, 338 / 700], 0);
  return c.geometry();
};

const WIDE = 5.8, HIGH = 10.6;
/** A whole forest cannot be made of twigs: two firs sit for their portraits, and the forest is made of those. */
export const forest = (renderer: THREE.WebGLRenderer): THREE.BufferGeometry[] => {
  const views = 3, scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-WIDE / 2, WIDE * (views - 0.5), HIGH - 0.1, -0.1, -20, 20), mode = { value: 0 };
  const paint = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tCol: { value: scans.fir!.d }, tRel: { value: scans.fir!.n }, uMode: mode },
    vertexShader: 'varying vec2 vPic; varying vec3 vAt, vN; void main(){ vPic = uv; vAt = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tCol, tRel; uniform float uMode; varying vec2 vPic; varying vec3 vAt, vN;
      void main(){ if (texture2D(tRel, vPic).z < .42) discard; float reach = 2.5 * pow(max(.02, 1. - vAt.y / 9.8), .82) + .2, out_ = clamp(length(vAt.xz) / reach, 0., 1.);
        vec3 c = texture2D(tCol, vPic).rgb * mix(.16, 1.25, out_ * out_) * (.72 + .4 * clamp(vN.y, 0., 1.)); gl_FragColor = uMode > .5 ? vec4(.5, .5, 1., 1.) : vec4(c, 1.); }` });
  for (let k = 0; k < views; k++) { const m = new THREE.Mesh(fir(30, 13, 1.45), paint); m.position.x = k * WIDE; m.rotation.y = k * 2; m.frustumCulled = false; scene.add(m); }
  const to = (color: number, on: number): THREE.Texture => {
    const t = new THREE.WebGLRenderTarget(512 * views, 1024, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }), old = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha();
    mode.value = on; renderer.setClearColor(new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace), 1); renderer.setRenderTarget(t); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(null); renderer.setClearColor(old, a); return t.texture;
  };
  scans.forest = { d: to(0x0b1208, 0), n: to(0x808000, 1) };
  scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  // One card for each portrait. They are so far away that they may all look down the street.
  return Array.from({ length: views }, (_, k) => {
    const g = new THREE.BufferGeometry(), at = [[0, 0], [1, 0], [0, 1], [1, 1]] as const;
    g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([u, v]) => [(u - 0.5) * WIDE, v * HIGH - 0.1, 0]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.flatMap(([u]) => new THREE.Vector3((u - 0.5) * 1.8, 0.55, 0.5).normalize().toArray()), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(at.flatMap(([u, v]) => [(k + u) / views, v]), 2)); g.setIndex([0, 1, 3, 0, 3, 2]); return g;
  });
};
