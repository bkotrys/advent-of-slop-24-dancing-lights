import * as THREE from 'three';
import { rod } from './sdf';

export type P3 = [number, number, number];
type Joint = { name: string; from: string | null; at: P3; tip: P3; r: number };
export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const step = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Bones, and the skins, clothes and coats that go with them. Everything is made in the stance the bones start in. */
export class Rig {
  /** Stands in the world. */
  readonly root = new THREE.Group();
  readonly bones = new Map<string, THREE.Bone>();
  readonly skeleton: THREE.Skeleton;
  readonly at = new Map<string, THREE.Vector3>();
  private readonly order: string[];
  private readonly turn = new Map<string, THREE.Quaternion>();
  private readonly place = new Map<string, THREE.Vector3>();

  constructor(private readonly joints: Joint[]) {
    for (const j of joints) {
      const b = new THREE.Bone();
      b.name = j.name;
      this.bones.set(j.name, b);
      this.at.set(j.name, new THREE.Vector3(...j.at));
      this.turn.set(j.name, new THREE.Quaternion());
      this.place.set(j.name, new THREE.Vector3(...j.at));
      if (j.from) { b.position.set(...j.at).sub(this.at.get(j.from)!); this.bones.get(j.from)!.add(b); } else { b.position.set(...j.at); this.root.add(b); }
    }
    this.order = joints.map((j) => j.name);
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton([...this.bones.values()]);
  }

  /** Each point goes with the bone it is nearest to, and near a joint with both. */
  weigh(g: THREE.BufferGeometry, o: { only?: string[]; soft?: number; also?: (x: number, y: number, z: number, w: Map<string, number>) => void } = {}): THREE.BufferGeometry {
    const p = g.getAttribute('position'), n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), soft = o.soft ?? 0.026;
    const list = this.joints.map((j, i) => ({ ...j, i })).filter((j) => (o.only ? o.only.includes(j.name) : !j.name.startsWith('skirt') && j.name !== 'jaw'));
    for (let k = 0; k < n; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k), d = list.map((j) => rod(x, y, z, ...j.at, j.r, ...j.tip, j.r));
      let best = 0;
      d.forEach((v, i) => { if (v < d[best]!) best = i; });
      const b = list[best]!, w = new Map<string, number>();
      list.forEach((j, i) => { if (i === best || j.from === b.name || j.name === b.from) w.set(j.name, Math.exp(-Math.max(0, d[i]! - d[best]!) / soft)); });
      o.also?.(x, y, z, w);
      const top = [...w].sort((a, c) => c[1] - a[1]).slice(0, 4), sum = top.reduce((a, c) => a + c[1], 0) || 1;
      top.forEach(([name, v], i) => { si[k * 4 + i] = this.order.indexOf(name); sw[k * 4 + i] = v / sum; });
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    return g;
  }

  skin(g: THREE.BufferGeometry, m: THREE.Material, o?: Parameters<Rig['weigh']>[1]): THREE.SkinnedMesh {
    const made = new THREE.SkinnedMesh(this.weigh(g, o), m);
    made.bind(this.skeleton, new THREE.Matrix4());
    made.frustumCulled = false;
    made.castShadow = made.receiveShadow = true;
    this.root.add(made);
    return made;
  }

  /** Hangs a thing on a bone, where it was made. */
  hold<T extends THREE.Object3D>(bone: string, o: T): T {
    o.position.sub(this.at.get(bone)!);
    this.bones.get(bone)!.add(o);
    o.traverse((c) => { if (c instanceof THREE.Mesh) { c.castShadow = c.castShadow || c.userData.cast !== false; c.receiveShadow = true; } });
    return o;
  }

  // The rest works in the space of the root: where a joint is, and how it is turned from the way it was made.
  spot(name: string): THREE.Vector3 { return this.place.get(name)!; }
  turned(name: string): THREE.Quaternion { return this.turn.get(name)!; }
  /** Turns a bone, given in the space of the root, and works out where it now is. */
  set(name: string, q: THREE.Quaternion, move?: THREE.Vector3): void {
    const b = this.bones.get(name)!, j = this.joints.find((v) => v.name === name)!, mine = this.turn.get(name)!, here = this.place.get(name)!;
    mine.copy(q);
    if (j.from) {
      const up = this.turn.get(j.from)!;
      b.quaternion.copy(up).invert().multiply(q);
      here.copy(this.at.get(name)!).sub(this.at.get(j.from)!).applyQuaternion(up).add(this.place.get(j.from)!);
    } else {
      b.quaternion.copy(q);
      here.copy(this.at.get(name)!);
      if (move) here.add(move);
      b.position.copy(here);
    }
  }

  /** Two bones reach for a point; `pole` is the way the joint between them bends. */
  reach(a: string, b: string, end: THREE.Vector3, tip: THREE.Vector3, pole: THREE.Vector3): void {
    const A0 = this.at.get(a)!, B0 = this.at.get(b)!, l1 = A0.distanceTo(B0), l2 = B0.distanceTo(tip);
    const up = this.joints.find((v) => v.name === a)!.from!;
    const S = A0.clone().sub(this.at.get(up)!).applyQuaternion(this.turn.get(up)!).add(this.place.get(up)!);
    const way = end.clone().sub(S), l = clamp(way.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
    way.normalize();
    const c = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), s = Math.sqrt(1 - c * c);
    const bend = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
    const elbow = S.clone().addScaledVector(way, c * l1).addScaledVector(bend, s * l1), wrist = S.clone().addScaledVector(way, l);
    // The way the joint bent when it was made.
    const d1 = B0.clone().sub(A0).normalize(), d2 = tip.clone().sub(B0).normalize(), rest = this.poles.get(a) ?? new THREE.Vector3(0, 0, 1);
    this.set(a, turnTo(d1, rest, elbow.clone().sub(S).normalize(), bend));
    this.set(b, turnTo(d2, rest, wrist.clone().sub(elbow).normalize(), bend));
  }
  readonly poles = new Map<string, THREE.Vector3>();
}

const basis = (d: THREE.Vector3, p: THREE.Vector3): THREE.Matrix4 => { const z = p.clone().addScaledVector(d, -p.dot(d)).normalize(), x = new THREE.Vector3().crossVectors(d, z); return new THREE.Matrix4().makeBasis(x, d, z); };
const turnTo = (d0: THREE.Vector3, p0: THREE.Vector3, d1: THREE.Vector3, p1: THREE.Vector3): THREE.Quaternion => new THREE.Quaternion().setFromRotationMatrix(basis(d1, p1).multiply(basis(d0, p0).transpose()));

/** A whole stance in numbers. Hands: out to the side, up, and forward from the shoulder, in arm lengths. Feet: the same from where they stand, in metres, then how far on the toes and how far turned out. */
export const REST = {
  hip: [0, 0, 0], turn: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0],
  lh: [0.18, -0.92, 0.1], rh: [0.18, -0.92, 0.1], lw: [0, 0, 0], rw: [0, 0, 0],
  lf: [0, 0, 0, 0, 0.15], rf: [0, 0, 0, 0, 0.15],
  /** Brows up, brows angry, lids shut, jaw open, look aside, look up. */
  face: [0, 0, 0, 0, 0, 0],
  at: [0, 0, 0], spin: [0, 0, 0],
};
export type Stance = { [K in keyof typeof REST]: number[] };
export type Move = Partial<Stance>;
const KEYS = Object.keys(REST) as (keyof Stance)[];
const SIZE = KEYS.reduce((n, k) => n + REST[k].length, 0);
/** How stiff each part is: feet hold the ground, hands trail behind. */
const FIRM: Record<keyof Stance, [number, number]> = { hip: [7, 0.62], turn: [6, 0.55], chest: [5.5, 0.5], head: [4.6, 0.42], lh: [6, 0.52], rh: [6, 0.52], lw: [5, 0.4], rw: [5, 0.4], lf: [13, 0.9], rf: [13, 0.9], face: [9, 0.8], at: [9, 0.95], spin: [9, 0.95] };

/** Carries every number of a stance to where it should be, with weight: late, and a little too far. */
export class Muscles {
  readonly now = new Float32Array(SIZE);
  private readonly speed = new Float32Array(SIZE);
  readonly stance = structuredClone(REST) as Stance;
  /** 0 to 1: how much the will has to say. Below 1 everything is limp. */
  firm = 1;
  constructor() { this.jump(REST); }
  jump(to: Move): void { let i = 0; for (const k of KEYS) REST[k].forEach((v, j) => { this.now[i] = to[k]?.[j] ?? v; this.speed[i++] = 0; }); this.read(); }
  go(dt: number, to: Move): Stance {
    let i = 0;
    for (const k of KEYS) {
      const [f, z] = FIRM[k], w = f * 6.2832 * (0.35 + 0.65 * this.firm);
      REST[k].forEach((v, j) => {
        let goal = to[k]?.[j] ?? v;
        // The short way round.
        if (k === 'spin') goal = this.now[i]! + Math.atan2(Math.sin(goal - this.now[i]!), Math.cos(goal - this.now[i]!));
        for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.speed[i]! += ((goal - this.now[i]!) * w * w - 2 * z * w * this.speed[i]!) * h; this.now[i]! += this.speed[i]! * h; }
        i++;
      });
    }
    return this.read();
  }
  private read(): Stance { let i = 0; for (const k of KEYS) for (let j = 0; j < REST[k].length; j++) this.stance[k][j] = this.now[i++]!; return this.stance; }
  /** Everything in between two stances. */
  static mix(a: Move, b: Move, t: number): Move { const out: Move = {}; for (const k of KEYS) { const p = a[k] ?? REST[k], q = b[k] ?? REST[k]; out[k] = REST[k].map((v, j) => lerp(p[j] ?? v, q[j] ?? v, t)); } return out; }
}

const E = new THREE.Euler(), Q = (v: number[], order: THREE.EulerOrder = 'YXZ'): THREE.Quaternion => new THREE.Quaternion().setFromEuler(E.set(v[0]!, v[1]!, v[2]!, order));

/** Where the joints of somebody 1.7 m tall are, with the arms held a little out. */
export const human = (o: { tall?: number; wide?: number } = {}): Rig => {
  const t = o.tall ?? 1, w = o.wide ?? 1, two = [1, -1] as const, J = (name: string, from: string | null, at: P3, tip: P3, r: number): Joint => ({ name, from, at, tip, r });
  const m = (p: P3): P3 => [p[0] * w, p[1] * t, p[2]];
  const list: Joint[] = [
    J('hips', null, m([0, 0.92, 0]), m([0, 0.98, 0]), 0.13 * w), J('spine', 'hips', m([0, 1.04, 0]), m([0, 1.14, 0]), 0.13 * w), J('chest', 'spine', m([0, 1.2, 0]), m([0, 1.34, 0]), 0.14 * w),
    J('neck', 'chest', m([0, 1.45, -0.015]), m([0, 1.5, -0.01]), 0.05), J('head', 'neck', m([0, 1.53, 0]), [0, 1.53 * t + 0.16, 0], 0.09), J('jaw', 'head', [0, 1.53 * t + 0.1, 0], [0, 1.53 * t + 0.02, 0.07], 0.03),
  ];
  for (const s of two) { const k = s > 0 ? 'L' : 'R', p = (a: P3): P3 => m([a[0] * s, a[1], a[2]]);
    list.push(J(`arm${k}`, 'chest', p([0.175, 1.385, -0.01]), p([0.36, 1.195, -0.02]), 0.05), J(`fore${k}`, `arm${k}`, p([0.36, 1.195, -0.02]), p([0.53, 1.02, 0]), 0.042), J(`hand${k}`, `fore${k}`, p([0.53, 1.02, 0]), p([0.6, 0.95, 0.01]), 0.035),
      J(`thigh${k}`, 'hips', p([0.09, 0.87, 0]), p([0.105, 0.48, 0.012]), 0.075), J(`shin${k}`, `thigh${k}`, p([0.105, 0.48, 0.012]), p([0.11, 0.085, -0.015]), 0.05), J(`foot${k}`, `shin${k}`, p([0.11, 0.085, -0.015]), p([0.115, 0.03, 0.12]), 0.04)); }
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; list.push(J(`skirt${k}`, 'hips', m([Math.sin(a) * 0.13, 0.86, Math.cos(a) * 0.11]), m([Math.sin(a) * 0.24, 0.3, Math.cos(a) * 0.22]), 0.05)); }
  const rig = new Rig(list);
  for (const k of ['L', 'R']) { rig.poles.set(`arm${k}`, new THREE.Vector3(0, 0, -1)); rig.poles.set(`thigh${k}`, new THREE.Vector3(0, 0, 1)); }
  return rig;
};

/** Puts somebody into a stance. */
export class Person {
  readonly muscles = new Muscles();
  private readonly swing = Array.from({ length: 6 }, () => ({ a: 0, v: 0, b: 0, u: 0 }));
  private readonly was = new THREE.Vector3();
  private readonly drift = new THREE.Vector3();
  /** A face, if there is one. */
  face: ((f: number[]) => void) | null = null;
  constructor(readonly rig: Rig, private readonly size = 1) {}

  pose(dt: number, to: Move): void {
    const s = this.muscles.go(dt, to), r = this.rig, v = (a: number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);
    r.root.children[0]!.visible = true;
    const hips = Q(s.turn);
    r.set('hips', hips, v(s.hip));
    const half = Q(s.chest.map((c) => c * 0.5));
    r.set('spine', hips.clone().multiply(half));
    const chest = hips.clone().multiply(half).multiply(half);
    r.set('chest', chest);
    const nod = Q(s.head.map((c) => c * 0.4)), rest = Q(s.head.map((c) => c * 0.6));
    r.set('neck', chest.clone().multiply(nod)); r.set('head', chest.clone().multiply(nod).multiply(rest));
    if (r.bones.has('jaw')) r.set('jaw', r.turned('head').clone().multiply(Q([s.face[3]! * 0.42, 0, 0])));
    for (const [k, sd, h, w, f] of [['L', 1, s.lh, s.lw, s.lf], ['R', -1, s.rh, s.rw, s.rf]] as const) {
      const S = r.at.get(`arm${k}`)!.clone().sub(r.at.get('chest')!).applyQuaternion(chest).add(r.spot('chest')), W = r.at.get(`hand${k}`)!, l = r.at.get(`arm${k}`)!.distanceTo(r.at.get(`fore${k}`)!) + r.at.get(`fore${k}`)!.distanceTo(W);
      const to3 = new THREE.Vector3(h[0]! * sd, h[1], h[2]).multiplyScalar(l).applyQuaternion(chest).add(S);
      // Elbows point back and down, and out when the hands go up.
      const pole = new THREE.Vector3(sd * (0.45 + 0.7 * step(-0.4, 0.5, h[1]!)), -0.55 + 0.2 * step(0, 1, h[1]!), -0.8 + 0.5 * step(0, 0.9, h[1]!)).applyQuaternion(chest);
      r.reach(`arm${k}`, `fore${k}`, to3, W, pole);
      r.set(`hand${k}`, r.turned(`fore${k}`).clone().multiply(Q([w[0]!, w[1]! * sd, w[2]! * sd])));
      const A = r.at.get(`foot${k}`)!, foot = A.clone().add(new THREE.Vector3(f[0]! * sd, f[1], f[2]));
      const yaw = f[4]! * sd, knee = new THREE.Vector3(Math.sin(yaw) + sd * 0.12, 0.15, Math.cos(yaw)).applyQuaternion(new THREE.Quaternion().slerp(hips, 0.5));
      // On the toes the heel comes up, and the ankle with it.
      foot.y += Math.sin(Math.max(0, f[3]!)) * 0.12 * this.size;
      r.reach(`thigh${k}`, `shin${k}`, foot, A, knee);
      r.set(`foot${k}`, Q([f[3]!, yaw, 0]));
    }
    r.root.position.copy(v(s.at)); r.root.quaternion.copy(Q(s.spin));
    if (r.bones.has('skirt0')) {
      // The skirt swings behind the hips and is pushed out by the legs.
      const p = r.spot('hips').clone().applyQuaternion(r.root.quaternion).add(r.root.position), d = p.clone().sub(this.was).divideScalar(Math.max(dt, 0.004)); this.was.copy(p); if (d.length() > 12) d.set(0, 0, 0);
      this.drift.lerp(d, 1 - Math.exp(-dt * 18));
      const back = r.root.quaternion.clone().multiply(hips).invert(), local = this.drift.clone().applyQuaternion(back), down = new THREE.Vector3(0, -1, 0).applyQuaternion(back);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), w = this.swing[k]!;
        let push = 0;
        for (const q of ['L', 'R']) { const leg = r.spot(`shin${q}`).clone().sub(r.spot(`thigh${q}`)).applyQuaternion(hips.clone().invert()).normalize(); push = Math.max(push, out.dot(leg) * 1.05); }
        const goal = -local.dot(out) * 0.16 + down.dot(out) * 0.9 + (down.y > 0 ? 1.4 * down.y : 0);
        for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); w.v += ((goal - w.a) * 95 - w.v * 7) * h; w.a += w.v * h; if (w.a < push) { w.a = push; w.v = Math.max(0, w.v); } }
        const tilt = clamp(w.a, -0.22, 1.9), axis = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
        r.set(`skirt${k}`, hips.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis, -tilt)));
      }
    }
    this.face?.(s.face);
  }
}
