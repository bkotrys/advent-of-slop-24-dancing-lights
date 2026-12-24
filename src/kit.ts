import * as THREE from 'three';

export type Rgb = [number, number, number];

const LEVEL = new Set(['brick', 'rubble', 'plaster', 'tilewall']);

/** Puts many small pieces that share a surface into one mesh. */
export class Kit {
  private readonly heaps = new Map<string, { p: number[]; n: number[]; c: number[]; l: number[]; i: number[] }>();
  /** Everything added next is moved by this. */
  readonly place = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly turn = new THREE.Matrix3();

  add(what: string, p: ArrayLike<number>, n: ArrayLike<number>, i: ArrayLike<number>, color: Rgb | ((x: number, y: number, z: number) => Rgb), m = new THREE.Matrix4(), loc?: ArrayLike<number>): void {
    // A long street is kept in pieces, so that what is out of sight costs nothing.
    const all = new THREE.Matrix4().multiplyMatrices(this.place, m), key = `${what}|${Math.floor(this.v.set(p[0]!, p[1]!, p[2]!).applyMatrix4(all).x / 13)}`;
    let h = this.heaps.get(key);
    if (!h) this.heaps.set(key, (h = { p: [], n: [], c: [], l: [], i: [] }));
    const from = h.p.length / 3;
    this.turn.getNormalMatrix(all);
    for (let k = 0; k < p.length; k += 3) {
      this.v.set(p[k]!, p[k + 1]!, p[k + 2]!).applyMatrix4(all);
      h.p.push(this.v.x, this.v.y, this.v.z);
      if (loc) h.l.push(loc[k]!, loc[k + 1]!, loc[k + 2]!); else h.l.push(this.v.x, this.v.y, this.v.z);
      h.c.push(...(typeof color === 'function' ? color(this.v.x, this.v.y, this.v.z) : color));
      this.v.set(n[k]!, n[k + 1]!, n[k + 2]!).applyMatrix3(this.turn).normalize();
      h.n.push(this.v.x, this.v.y, this.v.z);
    }
    for (let k = 0; k < i.length; k++) h.i.push(from + i[k]!);
  }

  shape(what: string, g: THREE.BufferGeometry, color: Rgb, m?: THREE.Matrix4): void {
    const p = g.getAttribute('position').array;
    this.add(what, p, g.getAttribute('normal').array, g.index ? g.index.array : Array.from({ length: p.length / 3 }, (_, k) => k), color, m);
  }

  /** A block whose edges are worn round by `b`. Turned by x, then y, then z. */
  box(what: string, x: number, y: number, z: number, w: number, h: number, d: number, color: Rgb, o: { b?: number; rx?: number; ry?: number; rz?: number } = {}): void {
    const { p, n, i } = block(w, h, d, Math.min(o.b ?? 0.012, w * 0.4, h * 0.4, d * 0.4));
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)).setPosition(x, y, z);
    // No two boards are quite the same.
    const own = 0.82 + 0.36 * Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 23.1));
    // The grain runs along the piece, and every piece was cut from another place. Masonry keeps its courses level.
    let loc: number[] | undefined;
    if (!LEVEL.has(what)) {
      const size = [w, h, d], order = what === 'sheet' ? [0, 2, 1] : [0, 1, 2].sort((a, b) => size[b]! - size[a]!), u = (own * 531.7) % 7, v = (own * 917.3) % 7;
      loc = p.map((_, k) => p[k - (k % 3) + order[k % 3]!]! + (k % 3 === 0 ? u : k % 3 === 1 ? v : 0));
    }
    this.add(what, p, n, i, [color[0] * own, color[1] * own, color[2] * own], m, loc);
  }

  /** A rod between two points. */
  bar(what: string, a: Rgb, b: Rgb, r: number, color: Rgb, r2 = r, sides = 10): void {
    const A = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(r2, r, way.length(), sides, 1);
    const m = new THREE.Matrix4().compose(A.addScaledVector(way, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), new THREE.Vector3(1, 1, 1));
    this.shape(what, g, color, m);
  }

  /** Turned on a lathe: pairs of radius and height. */
  turned(what: string, x: number, y: number, z: number, line: [number, number][], color: Rgb, sides = 24): void {
    this.shape(what, new THREE.LatheGeometry(line.map(([r, h]) => new THREE.Vector2(r, h)), sides), color, new THREE.Matrix4().makeTranslation(x, y, z));
  }

  /** An upright wall that looks to +z, with holes in it, and the thickness of the wall inside each. */
  wall(what: string, x: number, y: number, z: number, w: number, h: number, holes: [x: number, y: number, w: number, h: number][], color: Rgb, deep = 0.24): void {
    const cuts = (from: number, to: number, list: number[]): number[] => [...new Set([from, to, ...list.filter((v) => v > from && v < to)])].sort((a, b) => a - b);
    const xs = cuts(x, x + w, holes.flatMap((o) => [o[0], o[0] + o[2]])), ys = cuts(y, y + h, holes.flatMap((o) => [o[1], o[1] + o[3]]));
    const quad = (a: Rgb, b: Rgb, c: Rgb, d: Rgb, n: Rgb): void => this.add(what, [...a, ...b, ...c, ...d], [...n, ...n, ...n, ...n], [0, 1, 2, 0, 2, 3], color);
    for (let i = 0; i < xs.length - 1; i++)
      for (let j = 0; j < ys.length - 1; j++) {
        const [a, b, c, d] = [xs[i]!, xs[i + 1]!, ys[j]!, ys[j + 1]!], mx = (a + b) / 2, my = (c + d) / 2;
        if (holes.some((o) => mx > o[0] && mx < o[0] + o[2] && my > o[1] && my < o[1] + o[3])) continue;
        quad([a, c, z], [b, c, z], [b, d, z], [a, d, z], [0, 0, 1]);
      }
    for (const [a, c, ww, hh] of holes) {
      const b = a + ww, d = c + hh, q = z - deep;
      quad([a, c, q], [a, c, z], [a, d, z], [a, d, q], [1, 0, 0]);
      quad([b, c, z], [b, c, q], [b, d, q], [b, d, z], [-1, 0, 0]);
      quad([a, d, z], [b, d, z], [b, d, q], [a, d, q], [0, -1, 0]);
      quad([a, c, q], [b, c, q], [b, c, z], [a, c, z], [0, 1, 0]);
    }
  }

  finish(into: THREE.Object3D, surfaces: Record<string, THREE.Material>, quiet: string[] = []): void {
    for (const [key, h] of this.heaps) {
      const name = key.split('|')[0]!;
      const g = new THREE.BufferGeometry(), m = surfaces[name];
      if (!m) throw new Error(`No surface "${name}"`);
      g.setAttribute('position', new THREE.Float32BufferAttribute(h.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(h.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(h.c, 3));
      g.setAttribute('aLoc', new THREE.Float32BufferAttribute(h.l, 3));
      g.setIndex(h.i);
      const made = new THREE.Mesh(g, m);
      made.name = name;
      made.castShadow = !quiet.includes(name);
      made.receiveShadow = true;
      into.add(made);
    }
    this.heaps.clear();
  }
}

/** Twenty-four corners, three to each corner of the box, shared by the faces and the round edges between them. */
const block = (w: number, h: number, d: number, b: number): { p: number[]; n: number[]; i: number[] } => {
  const p: number[] = [], n: number[] = [], i: number[] = [], half = [w / 2, h / 2, d / 2];
  const at = (sx: number, sy: number, sz: number, axis: number): number => ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + axis;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let a = 0; a < 3; a++) {
    [sx, sy, sz].forEach((s, k) => p.push(s * (half[k]! - (k === a ? 0 : b))));
    [sx, sy, sz].forEach((s, k) => n.push(k === a ? s : 0));
  }
  const V = (k: number): THREE.Vector3 => new THREE.Vector3(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
  const face = (...c: number[]): void => {
    const out = new THREE.Vector3();
    c.forEach((k) => out.add(V(k)));
    const flip = new THREE.Vector3().crossVectors(V(c[1]!).sub(V(c[0]!)), V(c[2]!).sub(V(c[0]!))).dot(out) < 0;
    for (let k = 1; k < c.length - 1; k++) i.push(c[0]!, flip ? c[k + 1]! : c[k]!, flip ? c[k]! : c[k + 1]!);
  };
  const S = [-1, 1];
  for (const s of S) {
    face(at(s, -1, -1, 0), at(s, 1, -1, 0), at(s, 1, 1, 0), at(s, -1, 1, 0));
    face(at(-1, s, -1, 1), at(1, s, -1, 1), at(1, s, 1, 1), at(-1, s, 1, 1));
    face(at(-1, -1, s, 2), at(1, -1, s, 2), at(1, 1, s, 2), at(-1, 1, s, 2));
    for (const t of S) {
      face(at(s, t, -1, 0), at(s, t, 1, 0), at(s, t, 1, 1), at(s, t, -1, 1));
      face(at(s, -1, t, 0), at(s, 1, t, 0), at(s, 1, t, 2), at(s, -1, t, 2));
      face(at(-1, s, t, 1), at(1, s, t, 1), at(1, s, t, 2), at(-1, s, t, 2));
      for (const u of S) face(at(s, t, u, 0), at(s, t, u, 1), at(s, t, u, 2));
    }
  }
  return { p, n, i };
};
