import * as THREE from 'three';
import type { Actor } from './people';
import { clamp, lerp, step } from './rig';
import type { Move, P3 } from './rig';

/** What is going on, as each dancer sees it. */
export type Scene = { t: number; beat: number; pool: THREE.Vector3; radius: number; hold: number; /** The whole town dances. */ all: number; /** Where you are. */ ship: THREE.Vector3; say: (what: string, at: THREE.Vector3, o?: { vol?: number; rate?: number; delay?: number }) => void; puff: (at: THREE.Vector3, n: number) => void };
export type Part = 'bass' | 'drums' | 'accordion' | 'brass' | 'banjo' | 'choir' | 'bells' | 'tuba' | 'strings' | 'sheep' | 'claps' | 'horns' | 'harp' | 'clarinet';
/** Anything that cannot help itself. */
export interface Dancer {
  readonly name: string; readonly part: Part; readonly root: THREE.Object3D;
  /** Where the light has to fall. */
  readonly spot: THREE.Vector3;
  /** Seconds in the light so far, and whether it will never stop again. */
  soaked: number; hooked: boolean;
  /** 0 to 1: how much it dances. */
  on: number;
  update(dt: number, s: Scene): void;
}
export const SOAK = 5.5;

const PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, fl = Math.floor;
const fr = (x: number): number => x - fl(x);
/** Goes from one count to the next quickly, and waits there. */
export const snap = (b: number, k = 0.38): number => fl(b) + step(0, k, fr(b));
/** One way and the other, a count each, with a stop at both ends. */
const flip = (b: number, k = 0.45): number => { const n = fl(b), a = n % 2 ? 1 : -1; return lerp(-a, a, step(0, k, fr(b))); };
const dip = (b: number): number => abs(sin(PI * b));
const every = (b: number, n: number): number => fl(b / n);

type Way = (b: number, t: number, a: Actor, own: { [k: string]: number }) => Move & { l?: 'open' | 'point' | 'fist' | 'hold'; r?: 'open' | 'point' | 'fist' | 'hold' };

/** Hips that have made up their own mind. */
const police: Way = (b, t) => {
  const s = sin(PI * b), q = sin(PI * b + 0.5), part = every(b, 8) % 3, c = fr(b / 8) * 8;
  const base: Move = { hip: [0.1 * s, -0.075 + 0.035 * dip(b), 0.03 * sin(2 * PI * b)], turn: [0.05, 0.42 * q, 0.3 * s], chest: [0.02, -0.5 * q, -0.4 * s], lf: [0.07 + 0.05 * Math.max(0, s), 0.05 * Math.max(0, -s), 0, 0.5 * Math.max(0, -s), 0.35 - 0.5 * q], rf: [0.07 + 0.05 * Math.max(0, -s), 0.05 * Math.max(0, s), 0, 0.5 * Math.max(0, s), 0.35 + 0.5 * q] };
  if (part === 0) { // Halt! In the name of the... oh no.
    const down = step(3.6, 4, c) * step(6.2, 5.6, c);
    return { ...base, rh: [0.12, 0.28 + 0.05 * s, 0.86], rw: [-1.15, 0, 0.1], lh: lerp3([0.5, -0.52, 0.12], [0.42, -0.1, 0.62], down), lw: [-0.4 * down, 0, 0], head: [0.55 * down - 0.1, 0.2 * s, 0.12 * s], face: [down, 1 - 2 * down, 0, 0.35 + 0.3 * down + 0.15 * sin(9 * t), 0.2 * s, -0.8 * down], r: 'open', l: 'open' }; }
  if (part === 1) { // Saturday night.
    const up = step(0, 0.35, fr(b / 2)) * step(1, 0.62, fr(b / 2)), side = every(b, 4) % 2;
    const high: P3 = [0.58, 0.8, 0.22], low: P3 = [-0.42, -0.62, 0.45], arm = lerp3(low, high, up), rest: P3 = [0.62, -0.5, 0.0];
    return { ...base, [side ? 'lh' : 'rh']: arm, [side ? 'rh' : 'lh']: rest, head: [-0.25 * up + 0.1, (side ? 0.6 : -0.6) * (up - 0.3), 0.1 * s], face: [0.7, 0, 0.1, 0.25, (side ? 0.7 : -0.7) * up, 0.4 * up], l: side ? 'point' : 'fist', r: side ? 'fist' : 'point' }; }
  // Traffic, directed on the beat.
  const n = fl(b) % 4, L = ([[0.98, 0.02, 0.05], [0.1, 0.98, 0.1], [0.3, 0.1, 0.9], [0.55, -0.2, 0.7]] as P3[])[n]!, R0 = ([[0.1, 0.98, 0.1], [0.98, 0.02, 0.05], [0.55, -0.2, 0.7], [0.3, 0.1, 0.9]] as P3[])[n]!;
  return { ...base, lh: L, rh: R0, lw: [n === 2 ? -1.2 : 0, 0, 0], rw: [n === 3 ? -1.2 : 0, 0, 0], head: [-0.05, n === 0 ? 0.8 : n === 1 ? -0.8 : 0, 0.1 * s], face: [0.3, 0.6, 0, 0.55 * dip(b * 2), n === 0 ? 0.8 : n === 1 ? -0.8 : 0, 0], l: 'open', r: 'open' };
};

/** Seventy-nine, and on her head. */
const grandma: Way = (b) => {
  const c = fr(b / 16) * 16, s = sin(PI * b), n = fl(b) % 2, u = fr(b), kick = step(0, 0.3, u) * step(1, 0.6, u);
  if (c < 7.2) {
    const L = n ? 0 : kick, R = n ? kick : 0;
    return { hip: [(n ? 0.07 : -0.07) * kick, -0.07 + 0.05 * dip(b), 0], turn: [-0.16 * kick, (n ? 0.5 : -0.5) * kick, 0.08 * s], chest: [0.24 * kick, (n ? -0.8 : 0.8) * kick, 0], head: [-0.05, 0.3 * s, 0.1 * s],
      lf: [0.06 - 0.2 * L, 0.3 * L, 0.42 * L - 0.1 * R, -0.3 * L, 0.2], rf: [0.06 - 0.2 * R, 0.3 * R, 0.42 * R - 0.1 * L, -0.3 * R, 0.2], lh: [0.55 + 0.3 * R, 0.0 + 0.5 * L, 0.35], rh: [0.5 + 0.35 * L, 0.05 + 0.4 * R, 0.4], rw: [0.4 * s, 0, 1.3 * R], face: [0.4, 0.3, 0, 0.3 + 0.3 * dip(b), 0, 0], r: 'hold', l: 'fist' };
  }
  if (c < 14.4) {
    // Up she goes.
    const v = step(7.2, 8.4, c) * step(14.4, 13.7, c), whirl = (c - 7.4) * 2.7, w = sin(PI * b), legs = 0.5 + 0.5 * v;
    return { at: [0, 1.585 * v + 0.12 * sin(PI * v), 0], spin: [PI * v, whirl * step(7.4, 8.6, c), 0.05 * w], hip: [0, 0, 0], turn: [0.05, 0, 0.09 * w], chest: [0, 0, -0.1 * w], head: [-0.1, 0, 0],
      lf: [0.3 * legs + 0.1 * w, 0.16 + 0.12 * w, 0.32 * sin(PI * b * 0.5), 0.7, 0.5], rf: [0.3 * legs - 0.1 * w, 0.16 - 0.12 * w, -0.32 * sin(PI * b * 0.5), 0.7, 0.5], lh: [0.82, 0.32, 0.1], rh: [0.82, 0.28, 0.1], rw: [0, 0, 0.6], face: [1, 0, 0, 0.8, 0, 0.6], r: 'hold', l: 'open' };
  }
  // And a pose, as if nothing had been easier.
  return { hip: [0.05, -0.05, 0], turn: [0, 0.45, 0.12], chest: [-0.18, 0.2, -0.1], head: [-0.12, -0.5, 0.18], lh: [-0.42, -0.08, 0.36], rh: [-0.38, -0.02, 0.42], lf: [0.16, 0, 0.1, 0, 0.5], rf: [0.02, 0, -0.04, 0, 0.4], face: [0.7, 0.35, 0.25, 0.2, -0.3, 0], r: 'hold', l: 'fist' };
};

/** On tiptoe with the silver, and then the Cossacks. */
const thief: Way = (b) => {
  const c = fr(b / 16) * 16, u = fr(b), n = fl(b) % 2, s = sin(PI * b);
  if (c < 8) {
    const way = c < 4 ? 1 : -1, k = c < 4 ? c : 8 - c, up = sin(PI * u), L = n ? up : 0, R = n ? 0 : up, fw = lerp(-0.2, 0.24, step(0.1, 0.9, u));
    return { at: [way > 0 ? k * 0.3 - 0.6 : k * 0.3 - 0.6, 0, 0], spin: [0, way * 1.15, 0], hip: [0, -0.02 + 0.06 * up, 0], turn: [0.24, 0, 0], chest: [0.12 + 0.1 * up, 0, 0.05 * s], head: [-0.32, -way * 0.75, 0.1 * s],
      lf: [0, 0.36 * L, n ? fw + 0.12 * up : -fw * 0.85, 0.7 - 0.2 * L, 0.05], rf: [0, 0.36 * R, n ? -fw * 0.85 : fw + 0.12 * up, 0.7 - 0.2 * R, 0.05], lh: [0.12, 0.12, -0.2], rh: [0.2, -0.02 + 0.2 * up, 0.55], rw: [-1.2 + 0.6 * up, 0, 0], face: [0.8, 0, 0, 0.1, -way * 0.9, 0], l: 'fist', r: 'open' };
  }
  const kick = step(0, 0.28, u) * step(1, 0.7, u), L = n ? kick : 0, R = n ? 0 : kick, wide = c > 14 ? 1 : 0;
  if (wide) return { hip: [0, -0.02, 0], chest: [-0.2, 0, 0], lh: [0.85, 0.5, 0.1], rh: [0.85, 0.5, 0.1], head: [-0.25, 0, 0], lf: [0.3, 0, 0, 0, 0.5], rf: [0.3, 0, 0, 0, 0.5], face: [1, 0, 0, 0.9, 0, 0.2], l: 'open', r: 'open' };
  return { hip: [0, -0.43 + 0.08 * kick, -0.02], turn: [0.05, 0.12 * s, 0], chest: [0.1, 0, 0.06 * s], head: [-0.12, 0.15 * s, 0.12 * s], lh: [-0.5, -0.2, 0.42], rh: [-0.46, -0.08, 0.5], lf: [0.02 + 0.08 * L, 0.14 * L, 0.03 + 0.52 * L, L ? -0.5 * L : 0.6, 0.35], rf: [0.02 + 0.08 * R, 0.14 * R, 0.03 + 0.52 * R, R ? -0.5 * R : 0.6, 0.35], face: [0.9, 0, 0, 0.35 + 0.4 * kick, 0.4 * s, 0], l: 'fist', r: 'fist' };
};

/** No bones to hold it back. */
const straw: Way = (b, t) => {
  const s = sin(PI * b), q = cos(PI * b), part = every(b, 8) % 2, d = dip(b);
  if (part === 0) return { hip: [0.13 * s, -0.16 + 0.14 * d, 0.05 * q], turn: [0.1 * q, 0.5 * s, 0.34 * s], chest: [0.35 * sin(2 * PI * b), -0.5 * s, -0.75 * s], head: [0.5 * sin(2 * PI * b + 1), 0.4 * s, 0.8 * sin(PI * b + 0.9)], lh: [0.55 + 0.3 * q, 0.62 + 0.5 * sin(2 * PI * b), 0.2], rh: [0.55 - 0.3 * q, 0.62 + 0.5 * sin(2 * PI * b + 1.4), 0.2], lw: [1.2 * sin(2 * PI * b + 0.8), 0, 0], rw: [1.2 * sin(2 * PI * b + 2.2), 0, 0], lf: [0.12, 0.2 * Math.max(0, s), 0.1 * s, 0.4 * Math.max(0, s), 0.8 * s], rf: [0.12, 0.2 * Math.max(0, -s), -0.1 * s, 0.4 * Math.max(0, -s), -0.8 * s], face: [0, 0, 0, 0.5 + 0.5 * sin(3 * t), 0, 0], l: 'open', r: 'open' };
  // Like a machine, if a machine were made of hay.
  const n = fl(b * 1) % 4, f = flip(b, 0.18), A: P3[] = [[0.62, 0.35, 0.12], [0.62, -0.52, 0.12], [0.4, 0.05, 0.72], [0.95, 0.0, 0.1]], B: P3[] = [[0.62, -0.52, 0.12], [0.62, 0.35, 0.12], [0.95, 0, 0.1], [0.4, 0.05, 0.72]];
  return { hip: [0.05 * f, -0.06, 0], turn: [0, 0.3 * f, 0.06 * f], chest: [0.05, -0.55 * f, 0.18 * f], head: [0.1, [0.8, -0.8, 0, 0.4][n]!, 0.3 * f], lh: A[n]!, rh: B[n]!, lf: [0.12, 0, 0.06 * f, 0, 0.4], rf: [0.12, 0, -0.06 * f, 0, 0.4], face: [0, 0, 0, n % 2 ? 1 : 0, 0, 0], l: 'open', r: 'open' };
};

/** The founder of the town. */
const statue: Way = (b, _t, _a, own) => {
  const c = fr(b / 8) * 8, turn = every(b, 8) % 2 ? 1 : -1, u = fr(b), n = fl(b) % 2, e = step(0.05, 0.95, u);
  if (c < 6) {
    const slide = lerp(-1.25, 1.25, c / 6) * turn, z1 = lerp(0.17, -0.19, e), z2 = lerp(-0.19, 0.17, e);
    own.x = slide;
    return { at: [slide, 0, 0], spin: [0, -turn * 1.42, 0], hip: [0, -0.055 + 0.018 * sin(2 * PI * b), 0.0], turn: [0.13, 0, 0], chest: [0.06, turn * 0.25, 0], head: [0.2 + 0.1 * sin(2 * PI * b), turn * 0.62, 0], lf: n ? [0, 0, z1, 0, 0.04] : [0, 0, z2, 0.85 * step(1.1, 0.75, u), 0.04], rf: n ? [0, 0, z2, 0.85 * step(1.1, 0.75, u), 0.04] : [0, 0, z1, 0, 0.04], lh: [0.22, -0.75, 0.2 + 0.2 * sin(PI * b)], rh: [0.14, 0.62, 0.36], rw: [-0.6, 0, -0.4], face: [0.5, 0, 0.35, 0.1, turn * 0.8, 0], l: 'open', r: 'hold' };
  }
  // Round he goes, up on his toes, and points at the moon.
  const w = step(6, 7.05, c), pose = step(7.0, 7.2, c);
  return { at: [1.25 * turn, 0, 0], spin: [0, -turn * 1.42 + (w * 4 * PI + turn * 1.42) * 1, 0], hip: [0, 0.02 + 0.05 * pose, 0], turn: [0, 0, 0.12 * pose], chest: [-0.1 * pose, 0, -0.1 * pose], head: [-0.2 * pose, 0.4 * pose, 0], lf: [0.02 + 0.22 * pose, 0, 0, 1.0, 0.1], rf: [0.0, 0, 0, 1.0, 0.5 * pose], lh: pose ? [0.62, 0.85, 0.1] : [0.05, -0.5, 0.35], rh: pose ? [0.42, -0.4, 0.25] : [0.05, -0.45, 0.35], face: [1, 0, 0, 0.6 * pose, 0, 0.5], l: pose ? 'point' : 'fist', r: 'fist' };
};

// Four legs, standing on two of them. Forward from the chest is up, and down from it is forward.
const FOUR = { lh: [0, -0.995, 0.012], rh: [0, -0.995, 0.012], lf: [0, 0, 0, 0, 0], rf: [0, 0, 0, 0, 0] };
/** A great talent, wasted on grass. */
const cow: Way = (b) => {
  const c = fr(b / 16) * 16, s = sin(PI * b), h = sin(PI * b * 0.5), lash = 0.45 + 0.3 * sin(PI * b * 0.5), up: Move = { at: [0, 0, 0.45], hip: [0, 0.03 + 0.05 * dip(b * 0.5), 0], turn: [-1.38, 0, 0], head: [1.15, 0, 0] };
  if (c < 4) return { ...up, turn: [-1.38, 0, 0.12 * h], chest: [0, 0, -0.2 * h], head: [1.1, 0.35 * h, 0.22 * h], lh: [0.12, -0.3, 0.88], rh: [0.12, -0.3, 0.88], lf: [-0.08, 0, 0.03, 1.05, 0.9], rf: [-0.08, 0, 0.0, 1.05, 0.9], face: [0.1, 0, lash, 0.12, 0.4 * h, 0.4] };
  if (c < 8) { const k = step(4, 5, c) * step(8, 7.4, c); return { ...up, spin: [0, 0.75 * k, 0], turn: [-1.38 + 0.62 * k, 0, 0], hip: [0, 0.06, 0], chest: [-0.25 * k, 0, 0], head: [1.15 - 0.55 * k, -0.4 * k, 0.05 * s], lh: [0.3 * (1 - k) + 0.1, -0.35 + 0.2 * k, 0.88], rh: [0.35 + 0.6 * k, -0.35 - 0.05 * k, 0.8 - 0.55 * k], lf: [0, 0.78 * k, -0.62 * k, 1.05 + 0.9 * k, 0.3], rf: [-0.12 * k, 0, 0.02, 1.05, 0.7], face: [0, 0, lash, 0.08, 0, 0.5] }; }
  if (c < 13.6) { const k = step(8, 8.7, c); return { ...up, spin: [0, (c - 8) * PI * 1.02 * k, 0], hip: [0, 0.075, 0], turn: [-1.42, 0, 0.03 * s], head: [1.2, 0, 0], lh: [-0.12, -0.72, 0.42], rh: [-0.12, -0.72, 0.42], lf: [-0.1, 0, 0, 1.1, 0.5], rf: [-0.02, 0.44, 0.12, 1.2, 1.1], face: [0.2, 0, 0.7, 0.15, 0, 0] }; }
  const u = clamp((c - 13.6) / 2.2), j = sin(PI * u);
  return { ...up, at: [0, 0.55 * j, 0.45], spin: [0, 0.9, 0], turn: [-1.25, 0, 0], head: [0.95, -0.7, 0], lh: [0.75, -0.55, 0.62], rh: [0.75, -0.55, 0.62], lf: [0.05, 0.5 * j, 0.72 * j, 1.0, 0.2], rf: [0.05, 0.5 * j, -0.72 * j, 1.5, 0.2], face: [1, 0, 0, 0.5, 0, 0.3] };
};
/** One, two, three, kick. */
const sheep: Way = (b, t) => {
  const n = fl(b) % 4, u = fr(b), side = every(b, 4) % 2, k = sin(PI * step(0, 0.92, u)), knee = n === 0 ? k : 0, kick = n === 2 ? k : 0, L: number[] = [0.02, 0.5 * knee + 1.02 * kick, 0.3 * knee + 0.82 * kick, 0.9 - 1.1 * kick, 0.1], R: number[] = [0.02, 0, 0, 0.7, 0.1];
  return { at: [0, 0.1 * Math.abs(sin(PI * b)), 0.45], hip: [0, 0.02, 0], turn: [-1.38 - 0.14 * kick, (side ? -0.2 : 0.2) * knee, 0.05 * sin(PI * b)], chest: [0, 0, 0], head: [1.2 + 0.1 * kick, 0.25 * sin(PI * b * 0.5), 0.12 * sin(PI * b)], lh: [0.93, -0.28, 0.12], rh: [0.93, -0.28, 0.12], lf: side ? L : R, rf: side ? R : L, face: [0.8, 0, 0, 0.35 + 0.5 * kick, 0.6 * sin(t * 2), 0] };
};
/** Down on his heels, kicking: his grandfather was the best in the regiment. */
const cook: Way = (b, t) => {
  const part = every(b, 8) % 3, c = fr(b / 8) * 8, s = sin(PI * b), n = fl(b * 2) % 2, u = fr(b * 2), out = sin(PI * step(0, 0.9, u)), left = n ? out : 0, right = n ? 0 : out, proud: Move = { face: [0.7, 0.35, 0, 0.5 + 0.3 * sin(PI * b * 2), 0.3 * s, 0.2] };
  if (part < 2) { const low = part === 1 && c > 6 ? step(8, 6.6, c) : 1; return { ...proud, hip: [0, (-0.43 + 0.07 * out) * low, -0.05], turn: [0.05, 0, 0], chest: [-0.05, 0.12 * s, 0], head: [-0.08, 0.25 * s, 0.1 * s], lf: [0.08, 0.10 * left, -0.02 + 0.72 * left, 0.9 * left - 0.2 * (1 - left), 0.35 * (1 - left)], rf: [0.08, 0.10 * right, -0.02 + 0.72 * right, 0.9 * right - 0.2 * (1 - right), 0.35 * (1 - right)], lh: [0.24, -0.4, 0.12], lw: [-0.9, 0, 0], rh: part ? [0.3, 0.5 + 0.12 * abs(s), 0.3] : [-0.12, -0.24, 0.5 + 0.06 * s], rw: part ? [0.3, 0, 0.8 * s] : [-0.6, 0, 0], l: 'fist', r: 'hold' }; }
  // Then round and round, with the pan in the air.
  return { ...proud, spin: [0, (c / 8) * PI * 4, 0], hip: [0.05 * s, -0.07 + 0.05 * dip(b), 0], chest: [0.02, 0, 0.1 * s], head: [0, 0, 0.12 * s], lf: [0.08 + 0.08 * Math.max(0, s), 0.16 * Math.max(0, s), 0.05, 0.4 * Math.max(0, s), 0.3], rf: [0.08 + 0.08 * Math.max(0, -s), 0.16 * Math.max(0, -s), 0.05, 0.4 * Math.max(0, -s), 0.3], lh: [0.62, 0.25 + 0.1 * s, 0.1], rh: [0.35, 0.78, 0.12], rw: [0.2, 6 * t, 0], l: 'open', r: 'hold' };
};
export const WAYS = { police, cook, grandma, thief, straw, statue, cow, sheep };
export type Who = keyof typeof WAYS;
const isBeast = (w: Who): boolean => w === 'cow' || w === 'sheep';

function lerp3(a: P3, b: P3, t: number): P3 { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

// ---- What they do when nobody shines at them ----
type Idle = (t: number, look: number, a: Actor) => ReturnType<Way>;
const breath = (t: number, k = 1): number => 0.012 * sin(t * 1.5) * k;
const IDLE: Record<Who, Idle> = {
  // It is late, and the pan is heavy.
  cook: (t) => { const nod = step(-0.4, 1, sin(t * 0.7)), up = step(0.985, 1, sin(t * 0.7)); return { hip: [0.02 * sin(t * 0.7), -0.012, 0.01], chest: [0.1 + 0.05 * nod + breath(t), 0, 0], head: [0.42 * nod - 0.35 * up, 0.1 * sin(t * 0.3), 0.12 * nod], lh: [0.16, -0.66, 0.1], rh: [0.13, -0.68, 0.12], rw: [-0.3, 0, 0], lf: [0.05, 0, 0.02, 0, 0.4], rf: [0.06, 0, -0.02, 0, 0.35], face: [0.1 - 0.3 * nod, 0, 0.75 * nod * (1 - up), 0.08, 0, -0.4], l: 'open', r: 'hold' }; },
  // On his heels and on his toes, hands behind him: all is quiet.
  police: (t, look) => { const r = step(-0.2, 1, sin(t * 1.1)); return { hip: [0, 0.02 * r, 0.03 * r], chest: [-0.08 + breath(t), 0, 0], head: [0.04, 0.5 * sin(t * 0.37) * (1 - look), 0], lh: [0.02, -0.72, -0.42], rh: [0.02, -0.7, -0.42], lf: [0.05, 0, 0, 0.35 * r, 0.4], rf: [0.05, 0, 0, 0.35 * r, 0.4], face: [0.1, 0.25, 0.12, 0, 0.6 * sin(t * 0.37), 0], l: 'fist', r: 'fist' }; },
  // Asleep on her feet, more or less.
  grandma: (t) => { const nod = step(0.2, 1, sin(t * 0.55)); return { hip: [-0.03, -0.03, 0], turn: [0.08, 0, 0], chest: [0.26 + 0.05 * nod + breath(t), 0, 0], head: [0.12 + 0.35 * nod, 0.1 * sin(t * 0.3), 0.08 * nod], rh: [0.12, -0.5, 0.52], rw: [0.45, 0, 0.1], lh: [-0.12, -0.42, 0.5], face: [0.1, 0, 0.55 + 0.45 * nod, 0.12 * nod, 0, -0.3], r: 'hold', l: 'open' }; },
  // Listening at the wall.
  thief: (t) => { const s = sin(t * 0.8); return { spin: [0, -0.6, 0], hip: [0.03 * s, -0.12, 0], turn: [0.25, 0, 0], chest: [0.2 + breath(t), 0.25 * s, 0], head: [-0.3, 0.7 * step(-0.3, 0.3, sin(t * 0.9)) - 0.2, 0], lh: [0.12, 0.1, -0.2], rh: [0.1, 0.02, 0.55], rw: [-0.9, 0, 0], lf: [0.04, 0, -0.12, 0.3, 0.1], rf: [0.02, 0, 0.16, 0.0, 0.1], face: [0.3, 0.2, 0, 0, sin(t * 1.7) > 0 ? 0.9 : -0.9, 0], l: 'fist', r: 'open' }; },
  straw: (t) => ({ hip: [0, 0, 0], chest: [0.04, 0, 0.03 * sin(t * 0.7)], head: [0.32, 0.05 * sin(t * 0.5), 0.16 + 0.05 * sin(t * 0.8)], lh: [0.97, 0.02, 0], rh: [0.97, 0.05, 0], lw: [0, 0, -0.7 + 0.1 * sin(t)], rw: [0, 0, -0.7 + 0.1 * sin(t + 1)], lf: [-0.02, 0.05, 0, 0.7, 0.2], rf: [-0.02, 0.05, 0, 0.7, 0.2], face: [0, 0, 0, 0, 0, 0], l: 'open', r: 'open' }),
  // Chewing it over.
  cow: (t) => { const c = t * 5.2; return { ...FOUR, head: [0.42 + 0.12 * sin(t * 0.4), 0.35 * sin(t * 0.27), 0.02 * sin(c)], chest: [breath(t, 0.6), 0, 0], hip: [0, 0, 0], face: [0, 0, 0.12, 0.14 + 0.12 * sin(c), 0.2 * sin(t * 0.3), 0] }; },
  sheep: (t) => { const c = t * 7.3; return { ...FOUR, head: [0.5 + 0.2 * sin(t * 0.33), 0.5 * sin(t * 0.21), 0.02 * sin(c)], chest: [breath(t, 0.6), 0, 0], face: [0, 0, 0.1, 0.1 + 0.12 * sin(c), 0.3 * sin(t * 0.4), 0] }; },
  // One hand on the coat, the other towards the future.
  statue: (_t, look) => ({ hip: [0, 0, 0], turn: [0, 0.1, 0], chest: [-0.08, 0, 0], head: [-0.12, 0.25, 0], lh: [0.62, 0.12, 0.72], rh: [-0.1, -0.24, 0.42], lf: [0.02, 0, 0.12, 0, 0.3], rf: [0.02, 0, -0.06, 0, 0.5], face: [0, 0.3, 0, 0, 0.8 * look, 0.3 * look], l: 'point', r: 'open' }),
};

/** Nobody saw that. */
const shame = (t: number, who: Who): ReturnType<Way> => {
  const look = t < 0.35 ? 0 : t < 1.1 ? 1 : t < 1.9 ? -1 : 0, blow = step(1.9, 2.2, t), r = blow * sin((t - 2) * 5);
  if (who === 'statue') return IDLE.statue(t, t < 2.6 ? look : 0, null as never);
  if (isBeast(who)) return { ...FOUR, head: [0.12, 0.85 * look, 0.05 * r], face: [1 - blow, 0, 0, t < 0.35 ? 0.6 : blow * (0.14 + 0.13 * sin(t * 6)), look, 0] };
  return { hip: [0, -0.03 + 0.03 * blow + 0.014 * r, 0], chest: [t < 0.35 ? 0.1 : 0.02, 0.2 * look, 0], head: [t < 0.35 ? 0.35 : -0.05 - 0.14 * blow, 0.85 * look + 0.2 * r * blow, 0.05 * r], lh: [0.02, -0.7, -0.42], rh: who === 'grandma' ? [0.12, -0.5, 0.52] : [0.02, -0.72, -0.42], rw: who === 'grandma' ? [0.45, 0, 0] : [0, 0, 0],
    lf: [0.02, 0, 0, 0.3 * Math.max(0, r), 0.3], rf: [0.02, 0, 0, 0.3 * Math.max(0, r), 0.3], face: [1 - 0.4 * blow, 0, t < 0.5 ? 0 : 0, t < 0.35 ? 0.6 : 0.16 * blow, look, 0.6 * blow], l: 'fist', r: who === 'grandma' ? 'hold' : 'fist' };
};
/** Up there, with nothing to stand on. */
const floating = (m: ReturnType<Way>, t: number, k: number): ReturnType<Way> => ({ ...m,
  lf: [0.12, 0.2 + 0.16 * sin(t * 5), 0.28 * sin(t * 5 + 1), 0.8, 0.3], rf: [0.12, 0.2 - 0.16 * sin(t * 5), -0.28 * sin(t * 5 + 1), 0.8, 0.3], hip: [0, 0.05, 0], turn: [0.35 * sin(t * 1.3 + k), 0.2 * sin(t * 2), 0.35 * sin(t * 1.7 + k)], face: [1, 0, 0, 0.85, sin(t * 3), 0.4] });
const flat = (k: number, t: number): ReturnType<Way> => ({ lh: [0.12, -0.72, 0.12 + 0.1 * sin(t * 13)], rh: [0.12, -0.72, 0.12 - 0.1 * sin(t * 13)], lf: [0.06, 0.2, 0.05 + 0.08 * sin(t * 12 + 1), 0.4, 0], rf: [0.06, 0.2, 0.05 - 0.08 * sin(t * 12 + 1), 0.4, 0], head: [0.2, 0.4 * k, 0.3], face: [1, 0, t < 0.6 ? 1 : 0.2, 0.7, sin(t * 7), 0] });
const heap = (k: number, t: number): ReturnType<Way> => ({ hip: [0, 0, 0], turn: [0, 0.3 * k, 0], chest: [0.35, 0, 0.2 * k], head: [0.3, 0.3 * k, 0.3], lh: [0.85, 0.1, -0.1], rh: [0.7, 0.55, 0], lf: [0.22, 0.26 * Math.exp(-t * 3), 0.1, 0.5, 0.8], rf: [0.3, 0.18, 0.05, 0.2, 0.7], face: [0.6, 0, t < 0.7 ? 1 : 0.4, 0.5, 0, 0], l: 'open', r: 'open' });

export type Post = { at: P3; yaw?: number; /** Where it goes to dance. */ floor?: P3; /** Its place on the square, at the end. */ party?: P3; part: Part };

/** One of the townspeople. */
export class Townsman implements Dancer {
  readonly part: Part; readonly root: THREE.Object3D; readonly spot = new THREE.Vector3();
  soaked = 0; hooked = false; on = 0;
  private state: 'idle' | 'dance' | 'air' | 'fall' | 'heap' | 'shame' = 'idle';
  private since = 0; private high = 0; private speed = 0; private went = 0; private own: Record<string, number> = {};
  private readonly tutu = { x: 0, v: 0 }; private blink = 1 + Math.random() * 3; private readonly seed = Math.random() * 9; private begin = 0; private gone = 0; private readonly bag = [new THREE.Vector3(), new THREE.Vector3()];
  constructor(readonly name: Who, readonly actor: Actor, private readonly post: Post) {
    this.root = actor.rig.root; this.part = post.part; this.spot.set(...post.at);
    actor.person.muscles.jump({ ...IDLE[name](this.seed, 0, actor), at: post.at, spin: [0, post.yaw ?? 0, 0] });
  }
  private enter(s: Townsman['state']): void { this.state = s; this.since = 0; }

  update(dt: number, s: Scene): void {
    const p = this.actor.person, here = this.root.position, floor = this.post.floor;
    this.since += dt;
    // At the end they all come to the square, one hop to a beat.
    const party = this.post.party, start = this.post.at; if (s.all > 0 && this.gone < 1 && party && this.state === 'dance') this.gone = Math.min(1, this.gone + dt / 6.2);
    const far = step(0, 1, this.gone), home: P3 = party ? lerp3(start, party, far) : start, hop = party ? clamp(this.gone * (1 - this.gone) * 14) : 0;
    const lit = [home, floor ?? home, [here.x, 0, here.z]].some((c) => Math.hypot(s.pool.x - c[0]!, (s.pool.z - c[2]!) * 0.85) < s.radius + 0.25);
    const must = lit || this.hooked || s.all > 0;
    if (lit && this.state !== 'heap' && this.state !== 'fall') { this.soaked += dt; if (this.soaked > SOAK && !this.hooked) { this.hooked = true; s.say('ding', here, { vol: 0.5 }); } }
    switch (this.state) {
      case 'idle': case 'shame': if (must) { if (this.state === 'idle' || this.since > 0.4) { this.enter('dance'); this.begin = Math.ceil(s.beat); s.say('gasp', here, { vol: 0.5, rate: this.voice }); } } break;
      case 'dance': if (lit && s.hold > 0.35) { this.enter('air'); s.say('whoa', here, { vol: 0.6, rate: this.voice }); } else if (!must && this.since > 0.5) { this.enter('shame'); s.say('oops', here, { vol: 0.5, rate: this.voice, delay: 0.35 }); } break;
      case 'air': if (!(lit && s.hold > 0.35)) { this.enter('fall'); this.speed = 0; } break;
      case 'fall': break;
      case 'heap': if (this.since > 1.35) this.enter(must ? 'dance' : 'shame'); break;
    }
    if (this.state === 'shame' && this.since > 4.2) this.enter('idle');
    // Going up is slow, coming down is not.
    if (this.state === 'air') { this.high += (1.75 + 0.25 * sin(s.t * 1.9 + this.seed) - this.high) * (1 - Math.exp(-dt * 1.9)); p.muscles.firm = 0.5; }
    else if (this.high > 0) { this.speed -= 13 * dt; this.high += this.speed * dt; if (this.high <= 0) { this.high = 0; if (this.state === 'fall') { this.enter('heap'); s.say('thud', here, { vol: 0.8 }); s.puff(here, 14); } } }
    else if (this.state === 'fall') this.enter('heap');
    const going = this.state === 'dance' ? 1 : 0;
    this.on += (going - this.on) * (1 - Math.exp(-dt * 7)); if (this.state === 'air') this.on = Math.max(this.on, 0.8);
    // The statue has to come down first.
    if (floor) { const to = this.state === 'dance' || this.high > 0 || this.state === 'heap' ? 1 : this.state === 'shame' && this.since < 0.9 ? 1 : 0; const was = this.went; this.went = clamp(this.went + (to - this.went > 0 ? dt : to < this.went ? -dt : 0) * 1.6); if (was < 0.97 && this.went >= 0.97) { s.say('clank', here, { vol: 0.9 }); s.puff(here, 10); } if (was > 0.03 && this.went <= 0.03) s.say('clank', here, { vol: 0.6 }); }
    const b = s.beat - this.begin, face = this.look(s, here);
    let m: ReturnType<Way>;
    if (this.state === 'idle') m = IDLE[this.name](s.t + this.seed, face.near, this.actor);
    else if (this.state === 'shame') m = shame(this.since, this.name);
    else if (this.state === 'heap') m = (isBeast(this.name) ? flat : heap)(this.seed > 4.5 ? 1 : -1, this.since);
    else { m = WAYS[this.name](Math.max(0, b), s.t, this.actor, this.own); if (this.state !== 'dance') m = isBeast(this.name) ? { ...m, turn: [-0.9 + 0.5 * sin(s.t * 1.3 + this.seed), 0, 0.5 * sin(s.t * 1.1)], lf: [0.05, 0.25 + 0.2 * sin(s.t * 6), 0.2 * sin(s.t * 6 + 1), 0.8, 0], rf: [0.05, 0.25 - 0.2 * sin(s.t * 6), -0.2 * sin(s.t * 6 + 1), 0.8, 0], face: [1, 0, 0, 0.8, sin(s.t * 3), 0] } : floating(m, s.t, this.seed); }
    this.actor.hands(m.l ?? 'open', m.r ?? 'open');
    // Eyes go to the light when it is close, and blink.
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.2 + Math.random() * 3.6;
    const f = [...(m.face ?? [0, 0, 0, 0, 0, 0])]; if (this.blink < 0) f[2] = 1;
    if (this.state === 'idle' && face.near > 0 && this.name !== 'grandma' && this.name !== 'straw') { if (isBeast(this.name)) m.head = [lerp(m.head![0]!, -0.15, face.near), lerp(m.head![1]!, face.x * 0.5, face.near), 0]; f[4] = lerp(f[4]!, face.x, face.near); f[5] = lerp(f[5]!, 0.7, face.near); f[0] = lerp(f[0]!, 0.9, face.near); }
    m.face = f;
    // Into the world.
    const dance = this.state === 'dance' || this.state === 'air', a = m.at ?? [0, 0, 0], sp = m.spin ?? [0, 0, 0], g = floor ? this.went : 0, size = this.root.scale.y;
    let x = home[0], y = home[1], z = home[2];
    if (floor) { const e = step(0, 1, g); x = lerp(x, floor[0], e); z = lerp(z, floor[2], e); y = lerp(y, floor[1], g * g) + 0.62 * sin(PI * clamp(g)); }
    const turn = (dance || this.state === 'shame' || this.state === 'heap' ? 0 : (this.post.yaw ?? 0));
    if (this.state === 'heap' && isBeast(this.name)) { const up = step(0.95, 1.35, this.since); m.at = [x, y + 1.3 * size * (1 - up), z + 0.2]; m.spin = [0, 0.5 * (1 - up), (this.seed > 4.5 ? 1 : -1) * 3.0 * (1 - up)]; }
    else if (this.state === 'heap') { const up = step(0.85, 1.3, this.since); m.at = [x, y + 0.15 * (1 - up), z - 0.35 * (1 - up)]; m.spin = [-1.42 * (1 - up), sp[1]! * 0, 0]; }
    else if (hop > 0) { const toward = Math.sign(party![0] - start[0]) * hop; m = { ...m, at: [x + a[0]! * (1 - hop), y + a[1]! * size * (1 - hop) + 0.26 * hop * abs(sin(PI * b)), z + a[2]!], spin: [sp[0]! * (1 - hop), sp[1]! * (1 - hop) + toward * 0.95, 0] }; }
    else m.at = [x + a[0]! * (dance ? 1 : 0) * (floor ? step(0.9, 1, g) : 1), y + a[1]! * size + this.high, z + a[2]!], m.spin = [sp[0]! * (this.high > 0.05 && this.name === 'grandma' ? 0.6 : 1), sp[1]! + turn, sp[2]!];
    if (this.name === 'straw' && this.state !== 'air') p.muscles.firm += ((this.state === 'dance' ? 0.42 : 1) - p.muscles.firm) * Math.min(1, dt * 4);
    else if (this.state !== 'air') p.muscles.firm += ((this.state === 'fall' || this.state === 'heap' ? 0.4 : 1) - p.muscles.firm) * Math.min(1, dt * 6);
    // Falling and jumping are not up to the muscles.
    p.pose(dt, m);
    if (this.high > 0 || (floor && g > 0 && g < 1)) this.root.position.y = m.at![1]!;
    const tutu = this.actor.extra.tutu; if (tutu) { const w = this.tutu; w.v += ((this.state === 'idle' || this.state === 'shame' ? 0 : 1) - w.x) * 160 * dt - w.v * 9 * dt; w.x += w.v * dt; tutu.scale.setScalar(Math.max(0.001, w.x)); tutu.visible = w.x > 0.03; }
    // What he stole hangs, and swings.
    const sack = this.actor.extra.sack; if (sack) {
      const hand = sack.parent!, q = hand.getWorldQuaternion(new THREE.Quaternion()), top = sack.getWorldPosition(new THREE.Vector3()), [now, was] = this.bag as [THREE.Vector3, THREE.Vector3]; if (now.distanceTo(top) > 1.5) { now.copy(top).y -= 0.3; was.copy(now); }
      const next = now.clone().multiplyScalar(2).sub(was).lerp(now, Math.min(1, dt * 2.6)); next.y -= 9.8 * dt * dt; was.copy(now); now.copy(next).sub(top).setLength(0.3).add(top);
      sack.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), now.clone().sub(top).normalize()).premultiply(q.invert());
    }
    this.spot.copy(here);
  }
  private get voice(): number { return { police: 0.82, cook: 0.95, grandma: 1.35, thief: 1.05, straw: 1.18, statue: 0.62, cow: 0.5, sheep: 1.5 }[this.name]; }
  private look(s: Scene, here: THREE.Vector3): { near: number; x: number } { const dx = s.pool.x - here.x, d = Math.hypot(dx, s.pool.z - here.z); return { near: step(5.5, 2.6, d), x: clamp(dx * 0.5, -1, 1) }; }
}
